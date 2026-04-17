# Shipments

A **Shipment** bundles a `from_address`, `to_address`, and `parcel` (plus optional `customs_info`, `options`, `carrier_accounts`). Creating a shipment returns a list of `rates` from every enabled carrier. Buying a shipment purchases the chosen rate and produces a label.

## The canonical workflow

```
create addresses
    ↓
create parcel
    ↓ (international only)
create customs_info with customs_items
    ↓
create shipment → rates come back
    ↓
inspect messages for rate errors
    ↓
choose a rate
    ↓
buy the shipment → label URL
    ↓
store label, tracking_code, shipment.id
```

You rarely need to pre-create Address / Parcel / CustomsInfo — you can inline them on the shipment create call. Pre-create only when you'll reuse them.

## Minimal create

```js
const shipment = await client.Shipment.create({
  from_address: {
    name: 'Warehouse',
    street1: '417 Montgomery Street',
    city: 'San Francisco',
    state: 'CA',
    zip: '94104',
    country: 'US',
    phone: '415-555-0100',
  },
  to_address: {
    name: 'Dr. Steve Brule',
    street1: '179 N Harbor Dr',
    city: 'Redondo Beach',
    state: 'CA',
    zip: '90277',
    country: 'US',
    phone: '310-808-5243',
  },
  parcel: {
    length: 10,
    width: 8,
    height: 4,
    weight: 15, // ounces
  },
});
```

## Buying a label

The `Shipment.buy` signature is:

```
client.Shipment.buy(shipmentId, rate, insuranceAmount?, endShipperId?)
```

**Important:** `rate` is either a full Rate object **or** a rate-ID string. Do NOT wrap it as `{ id: rateId }` — pass the object or the string directly.

```js
const cheapest = shipment.lowestRate();              // returns a Rate object

const bought = await client.Shipment.buy(
  shipment.id,
  cheapest,                // Rate object — OR just the rate ID string
  '100.00',                // optional: insurance amount in USD (string)
  'es_...'                 // optional: end_shipper_id for reseller/DAP accounts
);

console.log(bought.tracking_code);
console.log(bought.postage_label.label_url);  // PDF or PNG URL — expires!
```

`lowestRate()` is a helper on the Shipment object the SDK returns. It accepts optional filters:

```js
shipment.lowestRate(['USPS', 'UPS'], ['Priority', 'Ground']);
// first arg: carrier whitelist; second: service whitelist
```

Both filters are case-insensitive.

Prefer the SDK helper `client.Utils.getLowestRate(rates, carriers, services)` if you're working with a rates array directly:

```js
const rate = client.Utils.getLowestRate(shipment.rates, ['USPS'], ['Priority']);
await client.Shipment.buy(shipment.id, rate);
```

## Downloading and storing the label

`label_url` is a short-lived signed URL. Fetch and persist it immediately:

```js
import { writeFile } from 'node:fs/promises';

const res = await fetch(bought.postage_label.label_url);
const pdf = Buffer.from(await res.arrayBuffer());
await writeFile(`labels/${bought.tracking_code}.pdf`, pdf);
```

For PNG or ZPL, pass `options.label_format` at create or buy time:

```js
await client.Shipment.create({
  /* addresses, parcel */
  options: { label_format: 'ZPL' },
});
```

Supported `label_format`: `PDF`, `PNG`, `ZPL`, `EPL2`. Not every carrier supports every format; ZPL is common for thermal printers (4×6").

## Re-generating a label in a different format

If you already bought a PDF label and need ZPL:

```js
await client.Shipment.convertLabelFormat(shipment.id, 'ZPL');
```

## Regenerating rates

Rates go stale. To re-rate an existing shipment:

```js
const refreshed = await client.Shipment.regenerateRates(shipment.id);
```

Useful if the original call returned incomplete rates due to a carrier timeout.

## Inspecting rating errors — the #1 debugging tip

If you expect five carriers and get three rates, the other two failed. Their errors are in `shipment.messages`:

```js
if (shipment.messages?.length) {
  for (const m of shipment.messages) {
    console.warn(`[${m.carrier}] ${m.type}: ${m.message}`);
  }
}
```

Common causes:

- Missing dimensions for DHL Express (requires `length/width/height`)
- Missing customs info for an international destination
- Missing `phone` for FedEx
- Carrier account not enabled in the current mode (test vs. production)
- Predefined package mismatched to carrier (e.g., `FlatRateEnvelope` on UPS)

## Full create parameters

| Field | Type | Purpose |
|---|---|---|
| `to_address` | Address or ID | Destination (required) |
| `from_address` | Address or ID | Origin (required) |
| `parcel` | Parcel or ID | Dimensions/weight (required) |
| `return_address` | Address or ID | Where returns go (optional) |
| `buyer_address` | Address or ID | End-buyer when ship-to differs (e.g., dropshipping) |
| `customs_info` | CustomsInfo or ID | Required for international |
| `options` | object | Carrier-specific options (see below) |
| `carrier_accounts` | array of strings | `ca_...` IDs to scope rate queries |
| `is_return` | boolean | `true` creates a return label |
| `reference` | string | Your internal ID (searchable in dashboard) |
| `tax_identifiers` | array | Cross-border VAT/EORI/IOSS |
| `service` | string | Pre-filter rates to a specific service |

## Important `options` (the selection below covers the most common; full list at https://docs.easypost.com/docs/shipments/options)

| Option | Purpose |
|---|---|
| `label_format` | `PDF`, `PNG`, `ZPL`, `EPL2` |
| `label_size` | `4x6`, `6x4`, `7x4.75`, `8.5x11` |
| `label_date` | ISO date. Override ship date (useful for scan forms) |
| `delivery_confirmation` | `NO_SIGNATURE`, `SIGNATURE`, `ADULT_SIGNATURE`, `INDIRECT_SIGNATURE` |
| `saturday_delivery` | Boolean. UPS/FedEx surcharge |
| `special_rates_eligibility` | USPS discounted rates (`USPS.LIBRARYMAIL`, `USPS.MEDIAMAIL`, etc.) or `FEDEX_ONE_RATE` |
| `hazmat` | HazMat class. See `references/carriers/usps.md` and `fedex.md` |
| `incoterm` | `DDP`, `DAP`, `DDU`. See `references/international.md` |
| `aes_itn` | EEI filing number for shipments > $2500 |
| `suppress_etd` | `true` to include a paper commercial invoice in `forms` |
| `currency` | Rate currency |
| `bill_receiver_account` / `bill_third_party_account` | Bill a different UPS/FedEx account |
| `print_custom_1` / `_2` / `_3` | Reference text printed on label |

## Key Shipment object fields (after purchase)

- `id` — `shp_...`
- `tracking_code` — carrier's tracking number
- `selected_rate` — which rate was bought
- `postage_label.label_url` / `label_pdf_url` — signed URLs
- `tracker` — auto-created Tracker object with `id` and current `status`
- `fees` — array of `{ type, amount, charged, refunded }`
- `forms` — commercial invoices, return packing slips, etc.
- `refund_status` — set after refund flow
- `messages` — carrier rate errors
- `mode` — `test` or `production`

## Idempotent re-purchase (don't buy twice on retry)

```js
async function safeBuy(shipmentId, rate) {
  const current = await client.Shipment.retrieve(shipmentId);
  if (current.postage_label?.label_url) {
    // Already bought, return what we have
    return current;
  }
  return client.Shipment.buy(shipmentId, rate);
}
```

More detail in `references/errors-and-retries.md`.

## See also

- `references/addresses.md`, `references/parcels.md` — inputs
- `references/rates-and-smartrate.md` — picking rates intelligently
- `references/utils.md` — `getLowestRate` helper
- `references/international.md` — customs setup
- `references/returns-refunds.md` — return labels and refunds
- `references/tracking.md` — trackers
- `references/carriers/*` — per-carrier requirements
