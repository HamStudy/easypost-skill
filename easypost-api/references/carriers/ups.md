# UPS

UPS uses OAuth as of the REST migration. Most serious users are on BYOCA with negotiated rates; EasyPost Wallet is available for getting started.

## Account

- **Wallet**: Enable via dashboard. EasyPost-negotiated rates; no UPS account needed.
- **BYOCA**: Sign up with UPS, EasyPost stores OAuth credentials. `type: 'UpsAccount'`.

UPS transitioned to OAuth 2.0. EasyPost handles the flow via a redirect in the dashboard UI; API-side, configure via the dashboard rather than from code.

```js
const ups = (await client.CarrierType.all()).find((t) => t.type === 'UpsAccount');
console.log(ups.fields); // credential field schema
```

## Service levels (exact `service` strings)

Domestic:

- `Ground` — 1–5 business days, standard
- `3DaySelect`
- `2ndDayAir`
- `2ndDayAirAM`
- `NextDayAir`
- `NextDayAirSaver`
- `NextDayAirEarlyAM` — 8:30 AM delivery, premium

International:

- `UPSStandard` — ground to Canada/Mexico
- `UPSSaver` — expedited international
- `Express`
- `ExpressPlus`
- `Expedited`

Mail Innovations (USPS last mile): `UPSMailInnovationsFirstClass`, etc. — check `CarrierMetadata`.

Full list: https://docs.easypost.com/carriers/ups-guide

## Predefined packages

- `UPSLetter` — overnight letter envelope
- `UPSExpressBox` — generic
- `SmallExpressBox`, `MediumExpressBox`, `LargeExpressBox`
- `Tube`, `Pak`
- `UPS10kgBox`, `UPS25kgBox` — international

Omit `predefined_package` and supply L/W/H for your own boxes.

## Weight & dimensional limits

- **Max weight**: 150 lb
- **Max length**: 108 in
- **Length + girth max**: 165 in
- **Dimensional weight**: applied when L × W × H / 139 > actual weight (lb)

## Required fields

- **Phone number** on both addresses — UPS rejects or surcharges without it
- **Company name** on business addresses reduces address correction fees
- **`residential` flag** on `to_address` — affects rate

## Options specific to UPS

| Option | Purpose |
|---|---|
| `saturday_delivery` | Weekend delivery surcharge |
| `hazmat` | HazMat declaration (limited on UPS) |
| `incoterm` | `DDP`, `DAP`, etc. |
| `smartpost_hub` | Hub code for SurePost (required) |
| `smartpost_manifest` | Manifest identifier for SurePost |
| `delivery_confirmation` | `SIGNATURE`, `ADULT_SIGNATURE`, etc. |
| `declared_value` | Additional liability |
| `bill_receiver_account` / `bill_third_party_account` | Bill a different UPS account |
| `bill_receiver_postal_code` / `bill_third_party_postal_code` | Required when billing another account |
| `cod_amount` | Collect on delivery |

## HazMat

UPS has a limited set of HazMat classes and typically requires a contract. Most HazMat is restricted to Ground. Pharmaceuticals are generally **not** permitted on UPS DAP (see `ups-dap.md`).

## International

- **Puerto Rico is international** for UPS. Requires customs info.
- **Incoterms** via `options.incoterm`.
- **ETD** supported by default; `options.suppress_etd: true` to force paper.
- **EEI / ITN** for > $2,500 single commodity via `options.aes_itn`.

## Refunds

Within **90 days** of purchase. Labels must not have been used.

## Pickups

Paid, ~$5–$10. Same-day requires request by ~12 PM local.

## SmartPost (UPS SurePost)

Hybrid — UPS → USPS last-mile. Cheaper than Ground. Requires:

- `options.smartpost_hub` — your assigned hub code (contact UPS)
- `options.smartpost_manifest` — identifier

## Top gotchas

1. **Phone is effectively mandatory.**
2. **OAuth migration is now-mandatory.** Legacy UPS credentials no longer work.
3. **Negotiated rates only in BYOCA.**
4. **Puerto Rico = international.**
5. **DAP accounts have stricter rules.** See `ups-dap.md`.
6. **SmartPost's `hub_id`** is required and often forgotten.

## See also

- `references/carriers/ups-dap.md` — Digital Access Program specifics
- `references/international.md`
- `references/carrier-accounts.md`
