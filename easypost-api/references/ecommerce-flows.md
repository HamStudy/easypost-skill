# Ecommerce integration flows

The rest of the skill is organized by EasyPost concept. This file is organized by the ecommerce lifecycle — cart → checkout → fulfillment → delivery → returns — with pointers to the per-concept references for detail.

Use this file when you're thinking "how does this fit into my app?" rather than "how does this API work?"

## 1. Cart rate preview

**Goal:** show shipping options to the customer before they commit.

**Trigger:** cart contents settle (debounced) and destination address is known.

**What to call:** `Shipment.create` with `from_address` (warehouse), `to_address` (customer), `parcel` (aggregated cart).

**What to show:** a filtered subset of `shipment.rates` — usually after applying your business rules (preferred carriers, blocked carriers, max transit days).

**What NOT to do:** buy anything. A rate quote is free; a label costs money.

```js
async function ratesForCart({ items, toAddress, fromAddress }) {
  const parcel = aggregateCart(items);   // see references/parcels.md, patterns.md
  const key = rateCacheKey({ /* stable inputs */ });
  const cached = await cache.get(key);
  if (cached) return cached;

  const shipment = await client.Shipment.create({
    from_address: fromAddress,
    to_address: toAddress,
    parcel,
  });

  if (shipment.messages?.length) {
    log.warn('partial rates', { messages: shipment.messages });
  }

  const filtered = applyBusinessRules(shipment.rates);
  await cache.set(key, { shipmentId: shipment.id, rates: filtered }, { ttl: 900 });
  return { shipmentId: shipment.id, rates: filtered };
}
```

**Store `shipment.id` alongside the rates** — you'll need it to buy. Rate IDs eventually expire; storing the shipment ID lets you re-rate if needed.

**References:** `shipments.md`, `rates-and-smartrate.md`, `patterns.md` (caching), `parcels.md` (aggregation).

## 2. Checkout finalization

**Goal:** lock in a shipping method and rate for the order without buying the label yet.

**What you do:** the customer picks a rate. Store in your DB: `{ order_id, easypost_shipment_id, easypost_rate_id, carrier, service, rate_amount, expires_at }`.

**Do NOT buy the label at checkout.** Reasons:

- Customer may cancel before fulfillment.
- Order may fail inventory check and be unfulfillable.
- Payment may fall through (chargeback, failed auth).
- You'd be out the postage if any of the above.

**Exception:** merchant-specific flows (e.g., pre-paid return labels sent to the customer as part of the order) may want to buy at checkout. Weigh the refund window against your cancellation rate.

## 3. Duties and taxes at checkout (EasyPost is not the answer here)

**Goal for international DDP:** show the customer "duties + taxes: $X" on the checkout page.

**EasyPost does not compute this.** You need a separate vendor:

| Need | Vendors |
|---|---|
| Landed-cost duty + tax calculation at checkout | Zonos, Passport, Avalara Cross-Border, FlavorCloud |
| US sales tax | TaxJar, Avalara, Stripe Tax |
| EU VAT / IOSS | Avalara, Stripe Tax, Taxamo |

Integration pattern: call the duty/tax vendor in parallel with EasyPost during cart preview, combine their output for display. Pass the duty portion to EasyPost via `options.incoterm = 'DDP'` — this tells the carrier you're paying, but they won't collect more from the buyer.

## 4. Address autocomplete & verification (split of responsibility)

**Goal:** capture a valid address with minimum typing.

**Split of responsibility:**

| Layer | Vendor | Role |
|---|---|---|
| Autocomplete | Google Places, Loqate, Smarty, USPS Address Management | Suggest as they type |
| Verification | EasyPost `Address.create` with `verify` / `verify_strict` | Ensure deliverability; add ZIP+4, lat/long |

Flow: user starts typing → autocomplete vendor gives suggestions → user picks → pass full address to `client.Address.create({ ...fields, verify: ['delivery'] })` → inspect `verifications.delivery.success` and errors. If it fails, let the user fix and retry.

You can skip autocomplete and use only EasyPost verification. But autocomplete dramatically reduces typos and abandoned carts.

**References:** `addresses.md`.

## 5. Fulfillment (warehouse)

**Goal:** buy the label when the order is picked, not before.

**Trigger:** warehouse operator scans/clicks "ship" on an order.

**What happens:**

1. Look up stored `shipment_id` and `rate_id` for the order.
2. (Optional) check rate hasn't expired; if yes, re-rate and reselect the equivalent service.
3. Call `client.Shipment.buy(shipmentId, rate)` — pass the Rate object or rate ID string (not `{id: ...}`).
4. Store the returned `tracking_code`, `postage_label.label_url`, `selected_rate`.
5. Download and persist the label bytes immediately — `label_url` is signed and expires.
6. Send the label to a thermal printer (PrintNode, Zebra Browser Print, etc.) if using ZPL, or open a PDF for desktop print.
7. Mark the order as `SHIPPED` in your system; enqueue an email to the customer.

```js
async function shipOrder(orderId) {
  const order = await db.orders.findById(orderId);
  const selection = await db.shippingSelections.findById(order.shipping_selection_id);

  // Idempotency: if we already bought, return the existing shipment
  const existing = await client.Shipment.retrieve(selection.easypost_shipment_id);
  if (existing.postage_label?.label_url) return existing;

  const bought = await client.Shipment.buy(
    existing.id,
    selection.easypost_rate_id    // string ID is fine
  );

  const pdfBytes = Buffer.from(
    await (await fetch(bought.postage_label.label_url)).arrayBuffer()
  );
  await storage.upload(`labels/${bought.id}.pdf`, pdfBytes);
  await db.orders.update(orderId, {
    status: 'SHIPPED',
    tracking_code: bought.tracking_code,
    easypost_shipment_id: bought.id,
    label_storage_key: `labels/${bought.id}.pdf`,
  });

  return bought;
}
```

**References:** `shipments.md`, `errors-and-retries.md` (idempotency), `patterns.md`.

## 6. Partial / split fulfillment

**Goal:** an order with 5 items ships in 2 shipments today and 1 tomorrow (backorder).

**Model:** in your DB, one order has many shipments. Each shipment has its own parcel, its own `easypost_shipment_id`, its own `tracking_code`. EasyPost's `Order` resource is **not** the right abstraction here (it requires shared addresses and is purchased as a single transaction); your domain "order" is richer than EasyPost's.

**Shipping selections at checkout:** show rates for the first-available-shipment parcel, and optionally a shipping estimate for the backordered item. Many retailers under-promise — ship when available, customer sees individual notifications per shipment.

**References:** `orders-endshippers.md` for when Order is right; `patterns.md` for multi-shipment per order.

## 7. Multi-warehouse / 3PL / dropship origin

**Goal:** different orders ship from different locations.

**Model options:**

- **Per-warehouse `from_address`**. Simplest. Each warehouse has an Address ID; the fulfillment code picks the right one.
- **Per-warehouse `CarrierAccount`** (BYOCA) when warehouses have separate carrier contracts. Scope rates with `carrier_accounts: [ca_...]` per order.
- **Dropship**: `from_address` is the supplier; optionally `return_address` is your warehouse so returns come back to you. Configure supplier's address in your DB, pass at shipment-create time.

For marketplaces with many merchants (each a separate business), use `ReferralCustomer` sub-accounts plus `EndShipper` on buy (`references/orders-endshippers.md`).

## 8. Pickups and cutoff times

**Goal:** "order by 2 PM for same-day ship."

**EasyPost doesn't track carrier cutoff times.** Maintain them yourself per warehouse and carrier:

```js
const CUTOFFS = {
  'warehouse-sf': {
    USPS: '14:00 America/Los_Angeles',
    UPS:  '16:00 America/Los_Angeles',
    FedEx:'16:00 America/Los_Angeles',
  },
  // ...
};
```

At checkout, compare current time to cutoff to show an accurate delivery promise.

**Scheduling a pickup:** see `references/pickups.md`. Do this once per day after packing, not per order.

## 9. Tracking and customer notifications

**Goal:** customer gets email/SMS on meaningful status changes.

**Trigger:** EasyPost webhook → your handler → your notification queue.

Events to notify on (typical):

| Webhook event | Customer notification |
|---|---|
| `shipment.purchased` (equivalent: fetch tracker immediately after `Shipment.buy`) | "Your order has shipped! Track here." |
| `tracker.updated` → status `in_transit` | (often silent, or weekly summary) |
| `tracker.updated` → status `out_for_delivery` | "Your order is out for delivery today." |
| `tracker.updated` → status `delivered` | "Your order was delivered." Optionally trigger review request. |
| `tracker.updated` → status `return_to_sender` / `failure` | Operational alert; contact customer |

Architecture: webhook → enqueue into a queue (Postmark, SendGrid-triggered via your own worker, SQS+Lambda, BullMQ) → worker sends email with template. Never send from the webhook handler directly — must return 200 fast.

Include `tracker.public_url` in emails — gives the customer a branded tracking page without building one.

**References:** `webhooks.md`, `tracking.md`, `patterns.md` (idempotent handlers).

## 10. Returns (customer-initiated)

**Goal:** customer opens a self-serve return portal, prints a label, ships it back.

**Flow:**

1. Customer logs in, picks items, selects reason.
2. Your system generates an RMA number.
3. Create a return Shipment with `is_return: true`, addresses flipped (`from_address` = customer, `to_address` = warehouse).
4. Buy a cheap service (USPS GroundAdvantage is common for US).
5. Email the customer the label URL, or generate an `rma_qr_code` form for paperless return at UPS Store / FedEx.
6. On `tracker.delivered` webhook (for the return), trigger refund in your payment system.

```js
async function createReturnLabel(order, item) {
  const returnShipment = await client.Shipment.create({
    is_return: true,
    from_address: order.customerAddress,
    to_address: WAREHOUSE_ADDRESS,
    parcel: parcelForItem(item),
    reference: `rma-${order.id}-${item.id}`,
  });
  const rate = returnShipment.lowestRate(['USPS'], ['GroundAdvantage', 'Priority']);
  const bought = await client.Shipment.buy(returnShipment.id, rate);
  return {
    tracking_code: bought.tracking_code,
    label_url: bought.postage_label.label_url,
  };
}
```

**Not all carriers support returns via API.** DHL eCommerce and ePost Global do not. See `references/returns-refunds.md` per-carrier table.

## 11. Cancellation race conditions

**Goal:** customer cancels an order; the label was just bought.

**Flow:**

1. Check if `postage_label.label_url` is populated on the shipment.
2. If yes, call `client.Shipment.refund(shipmentId)`.
3. If the label hasn't been scanned, the refund will eventually succeed (status goes `submitted` → `refunded` over days).
4. If the label has been scanned, refund fails — the package is already on its way. Either intercept it (carrier-dependent, costs extra) or accept the loss.

**Design your order-cancellation UX around this:** "Cancelling this order may not be possible if we've already handed it to the carrier." Show the actual state to the operator.

**Reference:** `returns-refunds.md`.

## 12. Operational dashboard (what "ops" needs to see)

Not a flow, but a persistent UI surface.

| Widget | Source |
|---|---|
| Today's shipments ready to print | Orders with status `READY_TO_SHIP` |
| Error queue: failed purchases | Orders with `SHIP_ERROR` status; show `shipment.messages` |
| Stuck in transit | Shipments with `in_transit` status > N days |
| Scan form for today | `client.ScanForm.create(...)` and a print button |
| Pickup schedule | Today's scheduled pickups |
| Wallet balance | `client.makeApiCall('GET', '/payment_methods')` + `/beta/balance` or dashboard |

Build this in the admin UI of your app; EasyPost's dashboard exists but context-switching hurts flow.

## 13. Currency handling

**EasyPost rates are returned in the carrier's currency** (usually USD for US origins). For multi-currency stores:

- Convert the EasyPost `rate` (which is a string) with your FX provider at display time.
- Store the customer-facing price *and* the EasyPost rate; they diverge as FX moves.
- At fulfillment, rebinds don't affect price — customer paid the checkout-time converted price.

## 14. Free shipping thresholds and shipping rules

EasyPost doesn't implement "free shipping over $50" — that's your business logic. Typical shape:

```js
function displayShipping(rates, cartTotal, rules) {
  if (cartTotal >= rules.freeShippingThreshold) {
    return [{ carrier: 'HOUSE', service: 'Standard', rate: '0.00', display: 'Free shipping' }];
  }
  return rates.map((r) => ({
    ...r,
    rate: applyMarkup(r.rate, rules.markup),
  }));
}
```

You'd still buy a real rate at fulfillment, and absorb the difference yourself.

## 15. Box selection / packaging rules

EasyPost doesn't suggest boxes. Two approaches:

- **Fixed box per order** — pick one standard box based on item count or SKU config.
- **Real bin-packing** — libraries like `3d-bin-packing` (npm), `boxr`, or custom heuristic. Returns which items go in which boxes of which sizes. You then create one Shipment per box.

Bin-packing is overkill for most stores. Fixed-box-per-SKU-category handles 90% of cases.

**References:** `parcels.md`, `patterns.md`.

## 16. Reconciliation / accounting

At month-end, reconcile:

- **EasyPost payment log** — what you paid EasyPost (`client.Report.create({ type: 'payment_log' })`).
- **EasyPost shipment invoice** — carrier-imposed adjustments (dim weight corrections, reweighs).
- **Your orders table** — what you charged customers for shipping.
- **Your carrier invoices** — if you have BYOCA.

The difference between "what customers paid" and "what EasyPost + carriers charged you" is your shipping margin (or loss). Rate-card configuration and cart aggregation directly affect this.

**References:** `reports.md`.

## 17. Wallet management

For Wallet-type carrier accounts (EasyPost pays the carriers from your EasyPost balance), low balance = failed labels.

- Set a `recharge_threshold` on your user so balance auto-tops-up.
- Monitor balance via periodic `/payment_methods` or dashboard.
- On `payment.failed` webhooks, alert operations — imminent label failures.

**References:** `api-keys-users.md` (billing).

## Mapping to per-concept references

| Concept in this file | Deeper reference |
|---|---|
| Cart rate preview | `shipments.md`, `rates-and-smartrate.md`, `parcels.md` |
| Fulfillment label buy | `shipments.md`, `errors-and-retries.md` |
| Multi-tenant / merchants | `orders-endshippers.md`, `api-keys-users.md` |
| Returns | `returns-refunds.md` |
| Webhooks / notifications | `webhooks.md`, `tracking.md` |
| Operations monitoring | `reports.md`, `discovery.md` |
| Cost aggregation patterns | `patterns.md` |
| Carrier-specific gotchas | `carriers/*.md` |
