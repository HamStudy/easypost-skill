# Pickups

A **Pickup** is a request to the carrier to come pick up packages from an address, rather than you dropping them off. Separate from a scan form — a scan form is a manifest, a pickup is a scheduled visit.

## Lifecycle

```
create pickup (returns pickup_rates)
    ↓
buy pickup (with chosen carrier + service)
    ↓ status: scheduled
    ↓
(carrier visits on pickup date)
    ↓
optionally: cancel (status: canceled) before the visit
```

## Create a pickup

You must have already **purchased** the shipment(s) — pickups reference existing shipments.

```js
const pickup = await client.Pickup.create({
  address: {
    // Where the carrier should come. Often your warehouse.
    name: 'Warehouse Main',
    street1: '417 Montgomery Street',
    city: 'San Francisco',
    state: 'CA',
    zip: '94104',
    country: 'US',
    phone: '415-555-0100',
  },
  shipment: { id: shipment.id },    // required — one shipment
  min_datetime: '2026-04-17T10:00:00Z',
  max_datetime: '2026-04-17T17:00:00Z',
  instructions: 'Package is on the loading dock. Buzz #2.',
  reference: 'pickup-2026-04-17-main',  // your ID for idempotency
});
```

| Field | Purpose |
|---|---|
| `address` | Where the carrier picks up. Can be an address object or `{ id: 'adr_...' }` |
| `shipment` | `{ id: 'shp_...' }` — one shipment (required) |
| `min_datetime` / `max_datetime` | Window for the pickup (carriers interpret loosely) |
| `instructions` | Up to ~255 chars. Driver reads these |
| `is_account_address` | `true` if `address` matches your EasyPost account address |
| `reference` | Your internal ID — use for idempotency |
| `carrier_accounts` | Optional scoping |

**Note:** The Pickup API is **per-shipment**, not per-batch. If you have multiple shipments to pick up together, each needs its own Pickup (or you can tell the driver "take the pile" and schedule a single pickup referencing one shipment on the pile).

### What you get back

```js
{
  id: 'pickup_...',
  status: 'unknown',       // will become 'scheduled' after buy, or 'canceled'
  pickup_rates: [
    {
      id: 'pickuprate_...',
      carrier: 'UPS',
      service: 'Same Day',
      rate: '5.00',
      currency: 'USD',
      carrier_account_id: 'ca_...',
    },
    // more rates from different carriers
  ],
  confirmation: null,
  messages: [],
  // plus your inputs echoed back
}
```

Inspect `pickup.pickup_rates` to see options. Different carriers offer different pickup service levels and prices.

## Buy the pickup — positional args!

**The `Pickup.buy` signature uses positional arguments, not an object:**

```
client.Pickup.buy(pickupId, carrier, service)
```

```js
await client.Pickup.buy(pickup.id, 'USPS', 'Express');
```

This is different from `Shipment.buy` which takes a Rate object. Easy to typo — be careful.

Pick a `pickup_rate` from the returned array and pass its `carrier` and `service` strings:

```js
const chosen = pickup.pickup_rates[0];
await client.Pickup.buy(pickup.id, chosen.carrier, chosen.service);
```

After buy, `pickup.status === 'scheduled'` and `pickup.confirmation` is populated with the carrier's confirmation number.

## Cancel a pickup

Before the visit, you can cancel:

```js
await client.Pickup.cancel(pickup.id);
// status becomes 'canceled'
```

Some carriers charge a cancellation fee after a cutoff. Check the carrier's policy.

## Carrier specifics

| Carrier | Pickups | Notes |
|---|---|---|
| USPS | ✅ Free | Must request by 2:00 AM CT for same-day pickup |
| UPS | ✅ Paid | Request before 12 PM local same-day; tends to be $5-$10 |
| FedEx | ✅ Paid | Request before 4 PM local same-day; fees vary |
| DHL Express | ✅ Paid | Available in most countries; request via API |
| DHL eCommerce | ❌ | Arrange directly with DHL |
| ePost Global | ❌ | Arrange directly |
| Regional carriers | varies | Check `pickup_rates` — if empty, not supported |

## Recurring pickups

EasyPost's Pickup API creates a single scheduled pickup. For recurring pickups (e.g., "come every Monday"), arrange with the carrier directly. Some carriers (USPS) offer free recurring pickups as part of an account feature — you just need to schedule individual ones through the API or use the carrier's dashboard.

## Pickup vs. scan form

- **Pickup** — the driver comes to you.
- **Scan form** — paperwork you hand to the driver (or Post Office) when they do come.

You often use both: schedule a pickup AND hand the driver a scan form. Saves time at the door and gives you a tendering receipt.

## Retrieve and list

```js
const p = await client.Pickup.retrieve(pickupId);

let page = await client.Pickup.all({ page_size: 50 });
while (page.has_more) page = await client.Pickup.getNextPage(page);
```

## Gotchas

- **`Pickup.buy` takes positional args, not an object.** `client.Pickup.buy(id, carrier, service)`. Using `{ carrier, service }` will fail.
- **Shipments must be purchased first.** Pickup create fails if `shipment.id` references an unbought shipment.
- **`is_account_address` matters for USPS.** Using your account address may bypass some validation checks.
- **Time zones.** `min_datetime` / `max_datetime` are timestamps — send UTC with `Z` suffix or a proper offset. If you send a naive local string, carriers may interpret it differently than you expect.
- **Per-shipment model.** There's no `batch: { id: ... }` parameter; pickups reference one shipment.

## See also

- `references/batches.md` — group shipments (though pickups can only reference one shipment)
- `references/scan-forms.md` — manifest to hand the driver
- `references/carriers/*.md` — per-carrier pickup notes
