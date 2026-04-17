# Discovery — finding current truth at runtime

EasyPost adds carriers, service levels, predefined packages, options, and even new SDK services over time. Hardcoding these values into your app is a source of drift. Prefer querying the API or the SDK itself at build time (or runtime for admin UIs).

This file is the answer to "where do I find the current list of …?"

## Carrier metadata — the single most useful endpoint

`client.CarrierMetadata.retrieve(carriers, types)` returns everything EasyPost knows about the carriers you care about: service levels, predefined packages, shipment options, and supported features.

Positional arguments (verified against `src/services/carrier_metadata_service.js` in SDK v8.8):

```
client.CarrierMetadata.retrieve(carriers = null, types = null)
```

- `carriers` — array of carrier slugs (e.g., `['usps', 'ups']`). `null` means all.
- `types` — array of metadata type names. `null` means all. Valid values: `service_levels`, `predefined_packages`, `supported_features`, `shipment_options`.

Carrier slug casing: the docs and SDK accept lowercase slugs (`'usps'`, `'ups'`, `'fedex'`, `'dhlexpress'`, `'dhlecommerce'`, `'epostglobal'`). If you're uncertain, you can also pass `null` for all carriers and filter the response.

### What you get

```js
const meta = await client.CarrierMetadata.retrieve(
  ['usps', 'ups', 'fedex'],
  ['service_levels', 'predefined_packages']
);

for (const carrier of meta.carriers) {
  console.log(`\n=== ${carrier.name} ===`);
  for (const svc of carrier.service_levels ?? []) {
    console.log(`  service: ${svc.carrier_specific_name ?? svc.name}`);
  }
  for (const pkg of carrier.predefined_packages ?? []) {
    console.log(`  package: ${pkg.carrier_specific_name ?? pkg.name}`);
  }
}
```

### Use cases

- Build an admin UI that lets operators pick a service level without hardcoding.
- Validate that a carrier you're thinking of adding still exists and supports the service you need.
- Refresh a local cache of valid options weekly/monthly.
- Show package-size dropdowns filtered to carriers you have accounts with.

Don't hit this on every request — cache it for hours to days. Carriers and their metadata change slowly.

## Carrier type definitions (credentials required to add an account)

`client.CarrierType.all()` returns every carrier type you can add as a BYOCA, along with the credential field schema:

```js
const types = await client.CarrierType.all();

for (const t of types) {
  console.log(t.type, '-', t.readable);
  for (const [field, spec] of Object.entries(t.fields?.credentials ?? {})) {
    console.log(`  ${field}: ${spec.visibility} (${spec.label ?? ''})`);
  }
}
```

- `t.type` — the value to pass as `type` to `CarrierAccount.create` (e.g., `UspsAccount`, `UpsAccount`).
- `t.fields.credentials` — map of credential field names to `{ visibility, label }` metadata.
- `visibility` values: `visible` (normal input), `password` (secret), `readonly` (echoed back, not user-set), `invisible` (internal).
- `t.auto_link` — `true` means the carrier can be enabled without credentials (e.g., USPS Wallet).
- `t.custom_workflow` — `true` means OAuth or external registration is required (e.g., UPS).

Use this before building an "Add Carrier Account" UI — the credential fields vary per carrier and may change.

## Shipment options (the big enum grab-bag)

`options` on a shipment is a flat object containing dozens of carrier-specific fields. The **authoritative list** is at https://docs.easypost.com/docs/shipments/options — consult it before setting obscure options.

For runtime discovery:

```js
const meta = await client.CarrierMetadata.retrieve(['usps', 'ups'], ['shipment_options']);
for (const carrier of meta.carriers) {
  for (const opt of carrier.shipment_options ?? []) {
    console.log(`${carrier.name}: ${opt.name} - ${opt.description}`);
  }
}
```

## SDK service list

`Object.keys(client)` after instantiation lists all service properties and `Utils`:

```js
const client = new EasyPostClient(process.env.EASYPOST_API_KEY);
console.log(Object.keys(client));
// → ['key', 'timeout', 'baseUrl', 'agent', 'requestMiddleware',
//    'requestHooks', 'responseHooks', 'Utils', 'Address', 'ApiKey',
//    'Batch', 'BetaRate', 'BetaReferralCustomer', 'Billing', 'CarrierAccount',
//    'CarrierMetadata', 'CarrierType', 'Claim', 'CustomerPortal', 'CustomsInfo',
//    'CustomsItem', 'Embeddable', 'EndShipper', 'Event', 'FedExRegistration',
//    'Insurance', 'Luma', 'Order', 'Parcel', 'Pickup', 'Rate', 'Refund',
//    'ReferralCustomer', 'Report', 'ScanForm', 'Shipment', 'SmartRate',
//    'Tracker', 'User', 'Webhook']
```

Filter to just the services:

```js
const services = Object.entries(client)
  .filter(([k, v]) => typeof v === 'function' || (v && v.prototype))
  .map(([k]) => k);
```

## Method list for a service

Services are classes with static methods:

```js
console.log(Object.getOwnPropertyNames(client.Shipment));
// → ['length', 'prototype', 'name', 'create', 'buy', 'convertLabelFormat',
//    'regenerateRates', 'getSmartRates', 'insure', 'generateForm', 'refund',
//    'lowestSmartRate', 'all', 'getNextPage', 'retrieve',
//    'retrieveEstimatedDeliveryDate', 'recommendShipDate',
//    'createAndBuyLuma', 'buyLuma']
```

Useful when the docs are ambiguous about what's available.

## Service level strings (`service` on a Rate or `service` on create)

Do not hardcode a list — rate the shipment and read the strings off returned rates. You can also pre-enumerate via `CarrierMetadata`.

```js
const shipment = await client.Shipment.create({ /* min-viable */ });
console.log(shipment.rates.map((r) => ({
  carrier: r.carrier,
  service: r.service,
  rate: r.rate,
})));
```

If `rates` comes back shorter than expected, inspect `shipment.messages` (see `references/shipments.md`).

### What the skill's per-carrier pages list

The carrier pages (`references/carriers/usps.md`, etc.) list service strings as of early 2026. Treat those as a **starting hint**; verify via `CarrierMetadata` before relying on specific strings in production logic.

## Predefined packages

Same pattern: `CarrierMetadata.retrieve(['carrier'], ['predefined_packages'])`.

Or the authoritative reference: https://docs.easypost.com/docs/parcels#predefined-packages.

## HazMat values

`options.hazmat` accepts carrier-specific codes (different for USPS vs. FedEx vs. DHL). Source of truth:

- USPS HazMat reference: https://docs.easypost.com/carriers/usps-guide (scroll to HazMat section)
- FedEx: https://docs.easypost.com/carriers/fedex-guide
- DHL Express: https://docs.easypost.com/carriers/dhl-express-guide

Or: `CarrierMetadata.retrieve(['carrier'], ['shipment_options'])` includes `hazmat` among returned options with its enumeration.

## Event / webhook description values

No programmatic list. Maintained at https://docs.easypost.com/docs/events and https://docs.easypost.com/docs/webhooks. Write your webhook handler as a `switch` with a `default` that logs unknown events; add handlers as you need them.

## Tracker statuses

Enumerated in the Tracker docs: https://docs.easypost.com/docs/trackers (look for the `status` field). As of early 2026 the set is: `unknown`, `pre_transit`, `in_transit`, `out_for_delivery`, `delivered`, `available_for_pickup`, `return_to_sender`, `failure`, `cancelled`, `error`.

If a new status is added, your code should default-case it to "unknown status — log for review" rather than crashing.

## Report types

From the Report docs (https://docs.easypost.com/docs/reports): `shipment`, `shipment_invoice`, `tracker`, `payment_log`, `cash_flow`, `refund`, `insurance`.

Call `client.Report.create({ type: '…' })` — if the type is invalid, you'll get a 422 with an explanatory message. This is a reasonable way to probe for new types.

## Tax identifier types

From Tax Identifier docs: https://docs.easypost.com/docs/shipments/tax-identifiers. Examples: `EIN`, `VAT`, `GBVAT`, `IOSS`, `EORI`, `OSC`, `PIVA`, `SVA`. New types are added occasionally — check the docs rather than hardcoding.

## Incoterm values

From the Options doc and Incoterm support article (https://support.easypost.com/hc/en-us/articles/360054753472-What-is-the-difference-between-DDP-DAP-and-DDU): `DDP`, `DAP`, `DDU` (deprecated — treat as DAP), `EXW`, `FCA`, `CPT`. Not all carriers accept all terms; the common set for B2C international is `DDP` and `DAP`.

## API error codes

Canonical list at https://docs.easypost.com/docs/errors. Codes are namespaced (`ADDRESS.VERIFY.FAILURE`, `SHIPMENT.POSTAGE.PURCHASED`, etc.) so prefix-matching gives you category information even for new codes.

## When to trust this skill's hardcoded lists

The skill lists specific values (USPS service levels, HazMat codes, etc.) because they're stable and useful as a starting point. Treat them as:

- **Hints for quickly writing code** — fine to copy-paste.
- **Not contracts** — if a code fails at runtime, check the source-of-truth links in this file.

When EasyPost adds a carrier or service you haven't seen before, the skill may be stale. Update from CarrierMetadata first.

## See also

- `references/carrier-accounts.md` — adding accounts, CarrierType schema
- `references/rates-and-smartrate.md` — rate introspection
- `references/shipments.md` — `messages` for diagnosing missing rates
