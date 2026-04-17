# Returns and refunds

Two separate concepts that get conflated:

- **Return label** — create a new shipment with `is_return: true` so the recipient can ship it back.
- **Refund** — cancel an already-purchased label and get your money back.

## Return labels

Flip `is_return: true` on a shipment. The SDK handles carrier specifics.

```js
const ret = await client.Shipment.create({
  to_address: warehouseAddress,      // your warehouse
  from_address: customerAddress,     // the customer
  parcel: { length: 10, width: 8, height: 4, weight: 15 },
  is_return: true,
});
const bought = await client.Shipment.buy(ret.id, ret.lowestRate());
```

Notice the addresses are **flipped**: `from_address` is where the package is starting (the customer), `to_address` is where it's going (you).

### Carrier differences

- **USPS** — Same label format, reversed addresses. Works like any other label.
- **UPS** — Uses the same account to pay for forward and return shipments unless you have a separate reverse-logistics contract.
- **FedEx** — Same as UPS.
- **DHL Express** — Supported.
- **DHL eCommerce** — Returns not supported via API; contact DHL.
- **ePost Global** — Returns not supported.

### Return QR codes (label-less returns)

Some carriers support "give me a QR code, I'll scan it at the UPS Store":

```js
await client.Shipment.generateForm(shipment.id, 'rma_qr_code', {});
```

Supported carriers: UPS, FedEx (limited). Check `options` documentation for current support.

## Refunds (postage refunds)

Request a refund to cancel a label and recover the cost. Carriers accept refunds only within a window:

| Carrier | Refund window |
|---|---|
| USPS | 30 days from purchase |
| UPS | 90 days |
| FedEx | 90 days |
| DHL Express | ~30 days |
| DHL eCommerce | **Not supported** |
| ePost Global | **Not supported** |

Refund path one — from the shipment:

```js
const refunded = await client.Shipment.refund(shipmentId);
```

Refund path two — batch refund by tracking code:

```js
const refund = await client.Refund.create({
  carrier: 'USPS',
  tracking_codes: ['9400...A', '9400...B'],
});
```

The `Refund.create` signature takes an object with `carrier` and `tracking_codes` (array). It does **not** accept a `shipment_id` field directly — pass the tracking codes.

## Refund statuses

`refund.status` progresses through:

- `submitted` — request is in, carrier hasn't responded yet
- `refunded` — accepted, money back
- `rejected` — carrier denied (most commonly because the label was used)

USPS refunds take longer than UPS/FedEx. USPS may take 2–3 weeks to reach `refunded`.

## Why refunds get rejected

- **Label was scanned/used** — carriers don't refund used postage.
- **Outside the refund window.**
- **Duplicate refund** (already requested).
- **Carrier-specific** — some services (e.g., FedEx SmartPost) don't support refunds via API.

Always check `refund.messages` if it's rejected.

## Refund listing

```js
let page = await client.Refund.all({ page_size: 50 });
while (page.has_more) page = await client.Refund.getNextPage(page);
```

Filters: `status`, `start_datetime`, `end_datetime`.

## Deleting vs. refunding a shipment

There is no "delete" for a purchased shipment — you refund it. You can delete an **unpurchased** shipment via the dashboard (no API for it) but it doesn't matter for billing since it wasn't charged.

## See also

- `references/shipments.md` — basic shipment flow
- `references/reports.md` — reconciling refunds with accounting
- `references/errors-and-retries.md` — handling refund failures
