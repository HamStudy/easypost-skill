# DHL Express

International-only carrier from the US. Ideal for expedited international shipments. Service-level names differ from other carriers.

## Account

- **Wallet**: Available in some regions via dashboard.
- **BYOCA**: Recommended. Requires a DHL Express account number. Contact DHL for setup; they'll often provide a rate card to upload.

```js
await client.CarrierAccount.create({
  type: 'DhlExpressAccount',
  credentials: { account_number: 'YOUR_DHL_ACCOUNT_NUMBER' },
});
```

When BYOCA, DHL bills directly — EasyPost wallet not charged.

## Service levels

Service names vary by origin/destination. Common:

- `ExpressWorldwide` — default international express
- `ExpressEasy` — economy international
- `Express9:00`, `Express10:30`, `Express12:00`, `Express18:00` — morning delivery tiers
- `DomesticExpress` — domestic where DHL has it
- `EconomySelect` — slower, cheaper

Query metadata for your account/lane:

```js
const meta = await client.CarrierMetadata.retrieve(['DhlExpress'], ['service_levels']);
console.log(meta.carriers[0]?.service_levels);
```

## Predefined packages

- `JumboDocument`, `JumboParcel`
- `Document`, `ExpressDocument`
- `DHLFlyer`
- `DHLExpressEnvelope`
- `JumboBox`, `JuniorJumboBox`
- `JumboJuniorDocument`, `JumboJuniorParcel`
- `OtherDHLPackaging`
- `Parcel`, `YourPackaging`

**Document vs. non-document classification is critical.** Different rates and rules.

## Weight & dimensions

- **Max weight**: 300 kg per shipment (some services less)
- **Max per piece**: 70 kg
- **Dimensions must be declared.** Missing L/W/H = rate error. **This is the most common bug.**

## Required fields

- Parcel dimensions (mandatory)
- Phone and email on both addresses
- Dutiable value for non-document parcels
- Document vs. non-document classification

## Options specific to DHL Express

| Option | Purpose |
|---|---|
| `dhl_duty_payment_account` | Who pays duties |
| `dhl_dutiable_reason` | Why the package is dutiable |
| `incoterm` | `DDP`, `DAP`, `DDU` (deprecated) |
| `hazmat` | Lithium battery codes |
| `payment_option` | `P` (shipper), `R` (receiver), `T` (third party) |
| `importer_address` | Separate from `to_address` for IOR scenarios |

## HazMat (lithium batteries)

Specific codes:

- `LITHIUM`
- `PI965-II` (lithium-ion packed with equipment)
- `PI966-II`, `PI967-II`
- `PI969-II`, `PI970-II` (lithium metal)

Other HazMat is limited — contact DHL.

## International (the primary use case)

- **ETD by default.** `options.suppress_etd: true` to include paper invoice.
- **Prohibited destinations**: OFAC list (Iran, Syria, North Korea, Cuba), etc.
- **Incoterms**: `DDP` simpler for B2C, `DAP` common for B2B.
- **EORI and VAT** required for EU — pass via `tax_identifiers`.

## Refunds

Usually within **30 days**.

## Pickups

Supported in most countries. Schedule via Pickup API. Timing varies.

## Rate tables (BYOCA)

Negotiated rate cards must be uploaded to EasyPost via support before they appear. Otherwise you see base rates.

## Top gotchas

1. **No US domestic service.**
2. **Dimensions mandatory** — missing L/W/H fails rating.
3. **Document vs. non-document** — wrong choice = wrong rate by a lot.
4. **Service name case different** from FedEx/UPS. Check metadata.
5. **Morning services (9/10:30/12) carry big surcharges.** `ExpressWorldwide` usually what you want.
6. **IOSS / VAT** for EU — include `tax_identifiers`.
7. **Currency mismatch** = conversion fees.

## See also

- `references/carriers/dhl-ecommerce.md` — different product entirely
- `references/international.md`
- `references/carrier-accounts.md`
