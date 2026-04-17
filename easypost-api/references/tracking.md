# Tracking

Every shipment purchased through EasyPost auto-creates a **Tracker**. You can also create trackers independently for shipments bought elsewhere.

## Two paths

### 1. Auto-created on purchase (preferred)

After `Shipment.buy`, the shipment object includes a `tracker`:

```js
const bought = await client.Shipment.buy(shipment.id, rate);
const trackerId = bought.tracker.id;
```

The tracker polls the carrier on your behalf and fires `tracker.updated` and `tracker.created` webhook events when status changes.

### 2. Create a tracker for an external shipment

When the shipment wasn't bought on EasyPost (e.g., a customer emailed you a tracking number):

```js
const tracker = await client.Tracker.create({
  tracking_code: '9400100000000000000000',
  carrier: 'USPS',
});
```

For many trackers, call `create` in a loop. The SDK does **not** have a `createList` method.

### Bulk retrieve (existing trackers)

If you have a list of tracking codes and want to fetch their current statuses in one call:

```js
const trackers = await client.Tracker.retrieveBatch({
  tracking_codes: ['9400...A', '1Z...B', 'EZ4...C'],
});
```

This retrieves already-registered trackers — it does not create new ones. (Available in SDK v8.3.0+.)

## Tracker status enum

`tracker.status` is one of:

| Status | Meaning |
|---|---|
| `unknown` | Tracking code unrecognized or not yet in carrier system |
| `pre_transit` | Label created, carrier hasn't received the package |
| `in_transit` | Package is moving |
| `out_for_delivery` | On the truck today |
| `delivered` | Done |
| `available_for_pickup` | At a pickup location (Post Office, etc.) |
| `return_to_sender` | Being returned |
| `failure` | Delivery failed (e.g., address refused) |
| `cancelled` | Carrier cancelled |
| `error` | EasyPost/carrier error |

## Key tracker fields

- `status` — see above
- `tracking_code` — the number
- `carrier` — resolved carrier name
- `est_delivery_date` — carrier's estimate (may be null)
- `signed_by` — if `delivered` and signature captured
- `public_url` — shareable tracking page (use this in order confirmation emails!)
- `shipment_id` — `shp_...` if bought via EasyPost, else null
- `tracking_details` — array of scan events

Each `tracking_details` entry has:

```js
{
  object: 'TrackingDetail',
  message: 'Arrived at USPS Regional Origin Facility',
  status: 'in_transit',
  datetime: '2026-04-16T10:23:00Z',
  source: 'USPS',
  tracking_location: {
    city: 'San Francisco',
    state: 'CA',
    country: 'US',
    zip: '94188',
  },
}
```

`carrier_detail` has additional metadata when available: service level, container type, `est_delivery_date_guaranteed`, declared weight/dimensions (carrier-reported).

## Retrieval and listing

```js
// Get one
const t = await client.Tracker.retrieve(trackerId);

// List (paginated)
let page = await client.Tracker.all({ page_size: 50 });
while (page.has_more) page = await client.Tracker.getNextPage(page);
```

Filters on `all()`: `tracking_code`, `carrier`, `before_id`, `after_id`, `start_datetime`, `end_datetime`, `page_size`.

## Stop tracking (delete)

```js
await client.Tracker.delete(trackerId);
```

Stops future webhook events. The tracker record itself remains retrievable for a period.

## Webhooks are the right way to stay updated

**Do not poll** every tracker every N minutes. EasyPost already polls the carrier. Subscribe to `tracker.updated` / `tracker.created` webhook events and update your DB from the event payload. See `references/webhooks.md`.

If you *must* poll (e.g., for a live-updating tracking page), debounce and use ETags/conditional logic. Polling more than every ~30s per tracker is wasteful and won't get you new data anyway.

## Building a customer-facing tracking page

Two options:

1. **Easiest:** Use `tracker.public_url`. EasyPost hosts a branded page (see `Brand` settings under users/billing).
2. **Custom:** Render `tracker.tracking_details` yourself. Group by day, show each scan's location and message.

```jsx
{tracker.tracking_details.map((d) => (
  <div key={d.datetime}>
    <time>{new Date(d.datetime).toLocaleString()}</time>
    <strong>{d.message}</strong>
    {d.tracking_location && (
      <span>{d.tracking_location.city}, {d.tracking_location.state}</span>
    )}
  </div>
))}
```

## Test tracking codes

In test mode, create a tracker with a specific code to simulate statuses:

| Code | Resulting status |
|---|---|
| `EZ1000000001` | `pre_transit` |
| `EZ2000000002` | `in_transit` |
| `EZ3000000003` | `out_for_delivery` |
| `EZ4000000004` | `delivered` |
| `EZ5000000005` | `return_to_sender` |
| `EZ6000000006` | `failure` |
| `EZ7000000007` | `unknown` |

Useful for verifying webhook handlers without waiting for a real package.

## See also

- `references/webhooks.md` — getting notified when status changes
- `references/shipments.md` — trackers created on buy
- `references/testing.md` — test mode details
