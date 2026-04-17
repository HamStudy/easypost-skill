# Orders and EndShippers

Two smaller but occasionally critical resources:

- **Order** — multi-parcel shipments bundled with shared addresses.
- **EndShipper** — the actual business-of-record for postage on reseller platforms.

## Orders (multi-parcel)

An Order groups shipments sharing the same `to_address` and `from_address`. Useful when a single customer order ships in multiple boxes and you want unified rating.

```js
const order = await client.Order.create({
  to_address: buyerAddress,
  from_address: warehouseAddress,
  shipments: [
    { parcel: { length: 10, width: 8, height: 4, weight: 15 } },
    { parcel: { length: 12, width: 10, height: 6, weight: 30 } },
    { parcel: { length: 4, width: 4, height: 4, weight: 5 }, customs_info: { /* ... */ } },
  ],
});

for (const rate of order.rates) {
  console.log(rate.carrier, rate.service, rate.rate);
}
```

Max **100 shipments per order**. Each inner shipment can have its own `parcel`, `options`, `customs_info`.

### Buy all shipments in an order

`Order.buy` uses positional args, not an object:

```
client.Order.buy(orderId, carrier, service)
```

```js
await client.Order.buy(order.id, 'UPS', 'Ground');
```

If a shipment can't be rated for that service, it fails — inspect `order.messages`.

**SDK signature inconsistency warning.** The three "buy" methods in the SDK have different shapes — easy to typo:

| Method | Signature |
|---|---|
| `Shipment.buy` | `(id, rate, insuranceAmount?, endShipperId?)` — rate is a Rate object or ID string |
| `Pickup.buy` | `(id, carrier, service)` — positional strings |
| `Order.buy` | `(id, carrier, service)` — positional strings |

Verified against `src/services/shipment_service.js`, `pickup_service.js`, `order_service.js` in SDK v8.8.

### Retrieve

```js
const o = await client.Order.retrieve(orderId);
console.log(o.shipments.length);
```

### When to use Order vs. Batch vs. loop

| Use case | Choose |
|---|---|
| Same customer, same addresses, multiple boxes, aggregated rates | **Order** |
| Many unrelated shipments, bulk buy, combined label | **Batch** |
| Few shipments, per-shipment control | **Loop** |

## EndShippers (reseller tooling)

On BYOCA and partner accounts, some carriers require the "end shipper" — the actual business whose postage is being used. Common on **UPS DAP** and reseller-managed accounts.

### Create

```js
const es = await client.EndShipper.create({
  name: 'Shop Owner Inc',
  company: 'Shop Owner Inc',
  street1: '123 Main St',
  city: 'Austin',
  state: 'TX',
  zip: '78701',
  country: 'US',
  phone: '512-555-0100',
  email: 'ops@shopowner.example',
});
// es.id → 'es_...'
```

### Pass to buy

`Shipment.buy` accepts `end_shipper_id` as the 4th positional arg:

```js
await client.Shipment.buy(
  shipment.id,
  rate,           // Rate object or ID string
  null,           // insurance (null for none)
  es.id,          // end_shipper_id
);
```

Or via Luma create-and-buy:

```js
await client.Shipment.createAndBuyLuma({
  /* ... */
  end_shipper_id: es.id,
});
```

### When is EndShipper required?

- **UPS DAP accounts** always require it.
- **Some reseller-partner accounts** require it.
- **Standard Wallet / BYOCA** typically don't.

If `Shipment.buy` fails with an error mentioning "end_shipper" or "end shipper," create one and retry.

### Update / list / delete

```js
await client.EndShipper.update(es.id, { phone: '512-555-9999' });

const es = await client.EndShipper.retrieve(endShipperId);

let page = await client.EndShipper.all({ page_size: 50 });
while (page.has_more) page = await client.EndShipper.getNextPage(page);

await client.EndShipper.delete(endShipperId);
```

## Multi-tenant pattern (SaaS with many merchants)

For each merchant:

1. Create a `ReferralCustomer` (their EasyPost sub-account).
2. Create a `CarrierAccount` scoped to their carriers.
3. Create an `EndShipper` with their business info.

When the merchant creates a shipment:

- Use their API key (or your parent with `carrier_accounts: [ca_theirs]`).
- Pass their `end_shipper_id` on buy.

## See also

- `references/api-keys-users.md` — ReferralCustomer, child users
- `references/carriers/ups-dap.md` — where EndShipper is required
- `references/carrier-accounts.md` — scoping rates
- `references/patterns.md` — multi-tenant patterns
