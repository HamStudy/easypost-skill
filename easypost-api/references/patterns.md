# Production patterns

A grab-bag of battle-tested patterns extracted from real EasyPost integrations (WooCommerce/Solidus/Spree plugins, marketplace fulfillment apps, bulk-labeling tools). Apply these when building something beyond the minimal "create → buy" flow.

## Rate caching (don't re-rate every page load)

E-commerce checkouts call the shipping-method endpoint on every cart change. Rating every time is slow and burns rate limits.

Cache rates keyed by a hash of the inputs (from zip, to zip, total weight, parcel count, carrier accounts enabled):

```js
function rateCacheKey({ fromZip, toZip, totalWeightOz, parcelCount, carrierAccountIds }) {
  const parts = [fromZip, toZip, totalWeightOz, parcelCount, ...carrierAccountIds.sort()];
  return `rates:${parts.join(':')}`;
}

async function getRates(input) {
  const key = rateCacheKey(input);
  const cached = await cache.get(key);
  if (cached) return cached;

  const shipment = await client.Shipment.create(/* ... */);
  await cache.set(key, shipment.rates, { ttl: 900 });  // 15 min
  return shipment.rates;
}
```

**TTL guidance:** 5–15 minutes. Longer = stale rates bite you when carriers raise prices. Shorter = defeats the purpose.

**When NOT to cache:** the final rate used at purchase — re-rate right before `Shipment.buy` to catch any carrier changes. A stale rate_id may fail at purchase.

## Multi-parcel carts (aggregating weight and dims)

Customers buy multiple items in one cart. You need one shipment per box. Two patterns:

**A. Single-parcel aggregate** — one box, total weight, max dimensions:

```js
function aggregateCart(items) {
  const totalWeightOz = items.reduce((sum, i) => sum + i.weightOz * i.qty, 0);
  const maxLength = Math.max(...items.map((i) => i.length));
  const maxWidth = Math.max(...items.map((i) => i.width));
  const totalHeight = items.reduce((sum, i) => sum + i.height * i.qty, 0);  // stacked
  return { length: maxLength, width: maxWidth, height: totalHeight, weight: totalWeightOz };
}
```

Good for small items. Inaccurate for long items.

**B. Bin-packing into standard boxes** — better but complex:

```js
// For each cart, decide how many boxes and their contents.
// Use a 3D bin-packing heuristic (first-fit decreasing) against your SKU box catalog.
// Create one Shipment per box, rate/buy each.
```

Libraries: `3d-bin-packing`, `boxr`, or a hand-rolled heuristic. None of the open-source EasyPost integrations do real bin-packing — most aggregate naively, which is fine for 90% of e-commerce.

**Always guard against zero-weight carts.** A `MIN_WEIGHT` constant (e.g., 0.2 oz) prevents rating errors:

```js
const MIN_WEIGHT_OZ = 0.2;
parcel.weight = Math.max(parcel.weight, MIN_WEIGHT_OZ);
```

## Builder pattern for addresses/parcels

If you're building a domain model (orders → shipments), abstract the translation from your schema to EasyPost's:

```js
class AddressBuilder {
  static fromUserRecord(user) {
    return {
      name: `${user.first} ${user.last}`,
      company: user.company || undefined,
      street1: user.address.line1,
      street2: user.address.line2 || undefined,
      city: user.address.city,
      state: user.address.state,
      zip: user.address.zip,
      country: user.address.country ?? 'US',
      phone: user.phone || undefined,
      email: user.email,
    };
  }
}

class ParcelBuilder {
  static fromCartItems(items) {
    return aggregateCart(items);
  }
}

// usage
await client.Shipment.create({
  to_address: AddressBuilder.fromUserRecord(order.customer),
  from_address: AddressBuilder.fromUserRecord(order.warehouse),
  parcel: ParcelBuilder.fromCartItems(order.items),
});
```

Keeps EasyPost field names out of your business logic and makes unit testing trivial.

## Carrier/service filtering heuristics

"Lowest rate" is rarely the full answer. Real-world rules:

```js
function preferredRate(rates) {
  // 1. Drop carriers this customer has opted out of (e.g., "no USPS")
  const allowed = rates.filter((r) => !customer.blockedCarriers.includes(r.carrier));

  // 2. Prefer specific carrier/service, fall back to cheap
  const preferred = allowed.find(
    (r) => r.carrier === 'USPS' && r.service === 'GroundAdvantage'
  );
  if (preferred) return preferred;

  // 3. Minimum service quality — no 7+ day services
  const fastEnough = allowed.filter((r) => (r.delivery_days ?? Infinity) <= 5);

  // 4. Cheapest of what remains
  return fastEnough.sort((a, b) => parseFloat(a.rate) - parseFloat(b.rate))[0];
}
```

Exposing this as configurable rules is the Luma value prop — if your rules are changing monthly, move them into Luma rulesets on the dashboard.

## Cost-adjustment tiers (markup, handling fees)

Most e-commerce shows a rate to the customer that's higher than the EasyPost rate (handling/margin):

```js
function displayRate(epRate, { percent = 0, flatFee = 0, currencyConversion = 1 }) {
  const base = parseFloat(epRate) * currencyConversion;
  return (base * (1 + percent / 100) + flatFee).toFixed(2);
}
```

**Order of operations matters.** Apply percent markup BEFORE the flat fee (so a $5 handling fee doesn't get marked up). Apply currency conversion BEFORE either.

## Rate-to-selection handoff (store shipment_id + rate_id)

When you rate-shop for a cart, the customer picks one. When they check out, you need to be able to buy that specific rate. Store BOTH the shipment_id and rate_id:

```sql
-- In your domain schema:
CREATE TABLE shipping_selections (
  id UUID PRIMARY KEY,
  cart_id UUID REFERENCES carts(id),
  easypost_shipment_id TEXT NOT NULL,
  easypost_rate_id TEXT NOT NULL,
  carrier TEXT NOT NULL,
  service TEXT NOT NULL,
  rate_amount NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL  -- rate IDs can go stale
);
```

At checkout:

```js
// Before buying, sanity-check the rate isn't stale
if (selection.expires_at < new Date()) {
  // Re-rate the shipment and re-display
  const refreshed = await client.Shipment.regenerateRates(selection.easypost_shipment_id);
  throw new Error('RATE_EXPIRED');
}

const bought = await client.Shipment.buy(
  selection.easypost_shipment_id,
  selection.easypost_rate_id
);
```

## Webhook idempotency with DB mapping

The cleanest pattern for safe, retry-proof webhook processing:

```sql
CREATE TABLE easypost_events (
  id TEXT PRIMARY KEY,                -- evt_... from EasyPost
  type TEXT NOT NULL,
  shipment_id TEXT,
  status TEXT NOT NULL DEFAULT 'received',  -- received | processing | done | failed
  received_at TIMESTAMPTZ DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  payload JSONB
);
```

Handler:

```js
async function onWebhook(event) {
  // Upsert with ON CONFLICT DO NOTHING — if already received, skip
  const isNew = await db.query(
    `INSERT INTO easypost_events (id, type, shipment_id, payload)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO NOTHING
     RETURNING id`,
    [event.id, event.description, event.result?.shipment_id, event]
  );
  if (!isNew.rows.length) return;  // duplicate

  await processEvent(event);
  await db.query(
    `UPDATE easypost_events SET status = 'done', processed_at = NOW() WHERE id = $1`,
    [event.id]
  );
}
```

This is stronger than in-memory dedupe — survives restarts, scales across instances.

## Test/production mode gating (env-based, not user toggle)

**Don't put a "test mode" toggle in your admin UI.** Humans will leave it on and real orders won't ship. Gate on environment:

```js
// config.js
const isProd = process.env.NODE_ENV === 'production';
const apiKey = isProd ? process.env.EASYPOST_KEY_PROD : process.env.EASYPOST_KEY_TEST;

if (!apiKey) throw new Error('EasyPost API key missing for NODE_ENV=' + process.env.NODE_ENV);
```

At startup, verify your key's `mode` actually matches the environment — this uses live data rather than guessing from the key string (which is not documented contract):

```js
const client = new EasyPostClient(apiKey);
const probe = await client.makeApiCall('GET', '/api_keys');
const hasProd = probe.keys?.some((k) => k.mode === 'production');
if (isProd !== hasProd) {
  throw new Error(`Environment mismatch: NODE_ENV=${process.env.NODE_ENV}, key mode mismatch`);
}
```

## Address de-duplication

Several integrations create a new Address on every order — wasteful, bloats the dashboard, and doesn't help the customer.

```js
async function getOrCreateAddress(userId, addressInput) {
  const existing = await db.addresses.findOne({ userId, hash: hashAddress(addressInput) });
  if (existing) return existing.easypostId;

  const addr = await client.Address.create(addressInput);
  await db.addresses.insert({ userId, hash: hashAddress(addressInput), easypostId: addr.id });
  return addr.id;
}
```

The `hashAddress` function is just a normalized-string digest of the key fields. Cache indefinitely — address IDs don't expire.

## International: per-item HS codes, not blanket descriptions

Bad, common pattern:

```js
customs_items: [
  {
    description: 'Merchandise',  // vague
    quantity: 1,
    value: order.total,           // aggregated
    weight: order.totalWeight,
    hs_tariff_number: '',         // empty
  },
],
```

This causes customs holds. Always one customs_item per SKU, with accurate HS code:

```js
customs_items: order.items.map((i) => ({
  description: i.customsDescription,  // "Bluetooth speaker, 5W, plastic" not "electronics"
  quantity: i.qty,
  value: i.unitValue,
  weight: i.weightOz * i.qty,
  hs_tariff_number: i.hsCode,
  origin_country: i.originCountry ?? 'CN',
})),
```

If you haven't set up HS codes per SKU in your catalog yet, **add a placeholder field and backfill** before you ship internationally.

## Logging and observability

Integrations that work at scale have good logging. At minimum:

- Log `shipment.id` and `shipment.reference` on every rate/buy call.
- Log the full `shipment.messages` array when rates are short.
- Log request/response IDs from EasyPost (in `X-Request-Id` header) for support tickets.
- Emit metrics: shipments created per minute, rate errors per carrier, label purchases, webhook lag.

```js
client.addRequestHook((req) => {
  req.startedAt = Date.now();
});
client.addResponseHook((res) => {
  metrics.histogram('easypost.latency_ms', Date.now() - res.request.startedAt, {
    path: res.request.path,
    status: res.status,
  });
});
```

## Multi-tenant scoping

If you're building a platform where multiple merchants share your EasyPost account:

- Scope rate queries with `carrier_accounts: [ca_forThisMerchant]`.
- Use `reference` field as your merchant_id + order_id: `"merch-42:order-123"`.
- Use `EndShipper` for UPS DAP or other programs that require the actual shipping party declared.
- Consider a `ReferralCustomer` sub-account per merchant (see `references/api-keys-users.md`) for hard separation.

## See also

- `references/rates-and-smartrate.md` — rate selection internals
- `references/webhooks.md` — webhook HMAC validation
- `references/international.md` — customs details
- `references/orders-endshippers.md` — multi-tenant/DAP patterns
- `references/testing.md` — safe test-mode handling
