# Addresses

An **Address** is any origin, destination, return address, buyer address, or account address on a shipment or pickup.

## Fields

| Field | Required? | Notes |
|---|---|---|
| `street1` | yes | Primary line |
| `street2` | no | Apt/suite |
| `city` | yes* | Not strictly required if ZIP is provided, but include it |
| `state` | yes | Two-letter state/province code |
| `zip` | yes | Postal code |
| `country` | no | ISO 3166-1 alpha-2. Defaults to `US` |
| `name` | yes* | At least one of `name` or `company` is required |
| `company` | yes* | Same as above |
| `phone` | no | **Strongly recommended** for FedEx and UPS to avoid address-correction surcharges |
| `email` | no | Used by some carriers for delivery notifications |
| `residential` | no | Set `true` for residences (affects some carrier rates) |
| `federal_tax_id` / `state_tax_id` | no | Certain carriers |

## Create inline vs. create separately

For a single shipment, inline the address in the Shipment create call. For addresses you'll reuse, create once and pass by ID:

```js
const warehouse = await client.Address.create({
  name: 'Main Warehouse',
  company: 'Acme Corp',
  street1: '417 Montgomery Street',
  city: 'San Francisco',
  state: 'CA',
  zip: '94104',
  country: 'US',
  phone: '415-555-0100',
});

// Later:
await client.Shipment.create({
  from_address: warehouse.id,   // pass the ID string
  to_address: { /* inline */ },
  parcel: { /* inline */ },
});
```

See `references/patterns.md` for an address-deduplication pattern worth adopting if you create many orders.

## Verification

EasyPost can verify an address against USPS's database (for US) or international postal data (for non-US).

```js
// Create + verify in one call (strict — fails if invalid)
const verified = await client.Address.createAndVerify({
  street1: '417 Montgomery Street',
  city: 'San Francisco',
  state: 'CA',
  zip: '94104',
  country: 'US',
});
```

Or set `verify` / `verify_strict` on create:

```js
const addr = await client.Address.create({
  /* fields */
  verify: ['delivery'],        // soft — returns verification info, doesn't throw
  // verify_strict: ['delivery'], // strict — throws if unverifiable
});
```

Or verify an existing address:

```js
const verified = await client.Address.verifyAddress(addr.id);
```

(The SDK method is `verifyAddress`, not `verify` — verified against `src/services/address_service.js` in SDK v8.8.)

## Verification result

The response has a `verifications` object:

```js
{
  verifications: {
    zip4: {
      success: true,
      errors: [],
      details: null
    },
    delivery: {
      success: true,
      errors: [],
      details: {
        carrier_route: 'C004',
        latitude: 37.7938,
        longitude: -122.4028,
        time_zone: 'America/Los_Angeles'
      }
    }
  }
}
```

If `success: false`, inspect `errors[].field`, `errors[].message`, and (for address verification) the `suggestion` and machine-readable `code` — e.g. `E.STREET.NOT_FOUND`, `E.ZIP.INVALID`.

```js
for (const err of verified.verifications.delivery.errors ?? []) {
  console.warn(`${err.code ?? ''} ${err.field}: ${err.message}`);
  if (err.suggestion) console.warn(`  suggestion: ${err.suggestion}`);
}
```

## International addresses

- Always set `country` to the ISO 2-letter code.
- For EU destinations, consider an EORI/VAT via `tax_identifiers` on the shipment, not on the address.
- Some countries don't use `state`; leave it empty or omit.
- Phone and email are more important internationally — carriers may SMS/email the recipient for customs clearance.

## Puerto Rico gotcha

UPS treats Puerto Rico (`US`, state `PR`) as **international** and requires full customs info. USPS treats it as **domestic**. When routing is "cheapest overall," rate your shipment both ways — once with customs info included and once without — and see which carrier accepts what.

## Tagging addresses for reuse

Pass `reference` to tag addresses with your own identifier:

```js
await client.Address.create({
  reference: 'warehouse-sf-main',
  /* ... */
});
```

You can then search the dashboard or retrieve by this reference.

## See also

- `references/international.md` — customs, tax identifiers
- `references/shipments.md` — how addresses plug into shipments
- `references/patterns.md` — address deduplication
