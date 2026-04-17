# International shipping & customs

International shipping is where bugs become customs holds, and customs holds become phone calls to carriers. Get this right up front.

## What "international" means here

Any shipment where `from_address.country !== to_address.country`. Also:

- US → Puerto Rico is **international for UPS**, **domestic for USPS**.
- EU → EU is domestic for EU carriers but may still require VAT/IOSS handling.
- US → APO/FPO (military) uses USPS and doesn't require customs info.

## The three pieces

1. **CustomsItem** — one per physical item in the box (per SKU usually).
2. **CustomsInfo** — one per shipment, wraps the CustomsItems and declares who signs.
3. **Tax identifiers** — VAT/EORI/IOSS/etc. passed as `tax_identifiers` on the Shipment.

## CustomsItem — per-SKU, not aggregate

**Common mistake:** one customs item for the whole order with description "Merchandise." Customs holds this. Always itemize.

```js
const item = await client.CustomsItem.create({
  description: 'Bluetooth speaker, plastic housing',  // specific, not "electronics"
  quantity: 2,
  value: 49.95,                  // per-unit price
  weight: 4.5,                   // per-unit weight, ounces
  hs_tariff_number: '851822',    // Harmonized System code
  origin_country: 'CN',          // where manufactured (ISO 2-letter)
  currency: 'USD',
  code: 'SKU-BT-001',            // your internal code
});
```

| Field | Notes |
|---|---|
| `description` | **Don't use vague terms** like "gift" or "electronics." Use "Bluetooth speaker, 5W, plastic housing" not "speaker." |
| `quantity` | Number of units, `> 0` |
| `value` | Per-unit price in `currency` |
| `weight` | Per-unit, ounces |
| `hs_tariff_number` | 6 to 10-digit HS code. Required by many carriers; always good practice |
| `origin_country` | Where the item was manufactured, not where it's shipped from |
| `currency` | Defaults to USD |
| `code` | Optional SKU/part number |

**Finding HS codes:** US Census HTS tool, USA Customs Clearance, or your supplier. Shipping "clothing" without a code may clear; shipping electronics or restricted goods without one often won't.

**Description length:** Many carriers truncate or reject descriptions over ~45 characters. Keep descriptions concise and specific.

## CustomsInfo

```js
const customs = await client.CustomsInfo.create({
  eel_pfc: 'NOEEI 30.37(a)',     // see EEI section
  contents_type: 'merchandise',   // documents, gift, merchandise, returned_goods, sample, other
  contents_explanation: '',       // required iff contents_type === 'other'
  customs_certify: true,          // MUST be true — electronic signature
  customs_signer: 'Alex Smith',   // signatory name
  non_delivery_option: 'return',  // 'return' or 'abandon'
  restriction_type: 'none',       // 'none', 'other', etc.
  restriction_comments: '',       // required iff restriction_type === 'other'
  customs_items: [item.id],       // array of CustomsItem IDs or inlined objects
});
```

Typical values:

- `contents_type: 'merchandise'` — almost always for e-commerce
- `customs_certify: true` + `customs_signer: '<your name>'` — legally equivalent to signing
- `non_delivery_option: 'return'` — carrier returns to sender if undeliverable

## Attaching customs to a shipment

Inline is easiest:

```js
await client.Shipment.create({
  from_address: { /* ... */ country: 'US' },
  to_address: { /* ... */ country: 'CA' },
  parcel: { length: 10, width: 8, height: 4, weight: 24 },
  customs_info: {
    eel_pfc: 'NOEEI 30.37(a)',
    contents_type: 'merchandise',
    customs_certify: true,
    customs_signer: 'Alex Smith',
    non_delivery_option: 'return',
    restriction_type: 'none',
    customs_items: [
      {
        description: 'Bluetooth speaker, 5W',
        quantity: 1,
        value: 49.95,
        weight: 4.5,
        hs_tariff_number: '851822',
        origin_country: 'CN',
      },
    ],
  },
  options: {
    incoterm: 'DDP',
  },
});
```

## EEI filings (US exports)

The US requires Electronic Export Information (EEI) filings in certain cases. The `eel_pfc` field declares either an exemption code or your AES ITN.

**When EEI filing is required:**

- Any single commodity exceeding **USD 2,500**
- Any shipment requiring an export license
- Shipments to embargoed countries

If EEI is required, provide your ITN:

```js
{
  eel_pfc: 'AES X20240101000001',
  // OR at the options level:
  options: { aes_itn: 'AES X20240101000001' },
}
```

**Common exemption codes for `eel_pfc`:**

| Code | When to use |
|---|---|
| `NOEEI 30.37(a)` | Single commodity value ≤ USD 2,500 (most common) |
| `NOEEI 30.36` | Shipments to Canada not requiring a license |
| `NOEEI 30.37(h)` | Gift to individual ≤ USD 2,500 |

The exact wording matters (with or without parentheses). Copy from the `eel_pfc` docs page rather than typing from memory.

## Incoterms

Pass via `options.incoterm`:

| Term | Meaning | Shipper pays | Buyer pays |
|---|---|---|---|
| `DDP` | Delivered Duty Paid | All taxes/duties | Nothing |
| `DAP` | Delivered At Place (a.k.a. DDU) | Shipping only | Duties/taxes on delivery |
| `DDU` | Deprecated — treat as DAP | Shipping only | Duties/taxes on delivery |
| `EXW` | Ex Works | Nothing | Everything |
| `FCA` | Free Carrier | To first carrier | Onward |
| `CPT` | Carriage Paid To | Shipping only | Duties/taxes on delivery |

Most B2C e-commerce uses **DDP** (seller collects duties at checkout) or **DAP** (buyer pays on delivery). DAP is simpler operationally but causes delivery friction.

## Electronic vs. paper commercial invoices

Most carriers transmit the commercial invoice electronically (Electronic Trade Documents / ETD). For destinations where ETD isn't accepted, set:

```js
options: { suppress_etd: true }
```

EasyPost will then include a printable commercial invoice in the shipment's `forms` array. You (the shipper) must print it and physically attach copies to the package.

See `references/forms.md` for all form types.

## Tax identifiers (VAT, EORI, IOSS, etc.)

For cross-border commerce, carriers and customs may require tax IDs. Pass as `tax_identifiers` on the shipment:

```js
await client.Shipment.create({
  /* addresses, parcel, customs_info */
  tax_identifiers: [
    {
      tax_id: 'GB123456789',
      tax_id_type: 'GBVAT',
      issuing_country: 'GB',
    },
    {
      tax_id: 'IM1234567890',
      tax_id_type: 'IOSS',
      issuing_country: 'IE',
    },
  ],
});
```

**Common `tax_id_type` values:**

| Code | Use when |
|---|---|
| `EIN` | US Employer Identification Number (seller is US business) |
| `GBVAT` | UK VAT (any shipment into UK over £135) |
| `IOSS` | EU Import One Stop Shop (B2C into EU ≤ €150) |
| `VAT` | Generic VAT — specify `issuing_country` |
| `EORI` | EU/UK Economic Operators Registration and Identification |
| `OSC` | Overseas Seller Certification (various) |
| `PIVA` | Postponed VAT (UK) |
| `SVA` | Swedish VAT |

**Rule of thumb:** Shipping to the UK, include a GB VAT or EORI. Shipping B2C to the EU under €150, use IOSS. Shipping from US as a business, an EIN helps for US export paperwork.

## Restricted and prohibited items

Each carrier has its own restriction list. Common traps:

- **Lithium batteries** — require HazMat declaration; see `references/carriers/fedex.md` for PI codes.
- **Alcohol** — restricted nearly everywhere; FedEx and UPS have contract-only programs.
- **Food** — often restricted to/from certain countries.
- **Hazmat** — requires contract and `options.hazmat` set correctly.
- **Pharmaceuticals** — prohibited on UPS DAP accounts; use a separate UPS account.
- **Firearms, ammunition, tobacco** — heavily restricted or prohibited.

`options.hazmat` values include `PRIMARY_CONTAINED`, `PRIMARY_PACKED`, `SECONDARY_CONTAINED`, `LITHIUM`, `CLASS_3`, `CLASS_9_DRY_ICE`, carrier-specific codes like `PI967-II`.

## Per-carrier links

- USPS international — `references/carriers/usps.md`
- UPS (including DAP) — `references/carriers/ups.md` and `references/carriers/ups-dap.md`
- FedEx International — `references/carriers/fedex.md`
- DHL Express — `references/carriers/dhl-express.md`
- DHL eCommerce — `references/carriers/dhl-ecommerce.md`
- ePost Global — `references/carriers/epost-global.md`

## See also

- `references/shipments.md` — shipment basics
- `references/forms.md` — commercial invoice generation
- `references/patterns.md` — per-item customs pattern
- `references/carriers/*.md` — per-carrier rules
