# UPS Digital Access Program (DAP)

UPS DAP is a specific program for e-commerce platforms and marketplaces to offer UPS shipping at negotiated rates to their end merchants. It has rules that aren't obvious from just "UPS" guides — read this before building a DAP integration.

## What DAP is

A UPS reseller program EasyPost can enroll platforms in. The platform (you) gets negotiated UPS rates for all merchants on the platform. Merchants ship under the platform's umbrella account; the platform (via EasyPost) pays UPS and bills the merchants.

Enabled via EasyPost partnership — contact EasyPost to be provisioned. You'll get specific `CarrierAccount` objects for DAP, distinct from a normal UPS BYOCA.

## Key rules

1. **EndShipper is required.** Every label must declare the shipping party. See `references/orders-endshippers.md`.

2. **Pharmaceutical products are prohibited.** Including prescription medications. Use a separate non-DAP UPS account for pharma.

3. **UPS audits and reweighs packages.** Surcharges can be assessed for discrepancies. Measure accurately.

4. **Some features are not available on DAP:**
   - HazMat shipping is typically not permitted
   - Freight services are separate
   - Some specialty contract services require a non-DAP account

5. **Return labels** may have different billing — confirm with your EasyPost partner rep.

## Workflow

Same as regular UPS except:

1. Use the DAP `carrier_accounts` ID in `Shipment.create`.
2. Create and pass an `EndShipper` at buy time.
3. No OAuth complication — managed at the partner level.

```js
const shipment = await client.Shipment.create({
  to_address: buyerAddress,
  from_address: merchantAddress,
  parcel: { length: 10, width: 8, height: 4, weight: 16 },
  carrier_accounts: [process.env.UPS_DAP_CARRIER_ACCOUNT_ID],
});

const endShipper = await client.EndShipper.create({
  name: merchant.name,
  company: merchant.companyName,
  street1: merchant.street1,
  city: merchant.city,
  state: merchant.state,
  zip: merchant.zip,
  country: merchant.country,
  phone: merchant.phone,
  email: merchant.email,
});

const bought = await client.Shipment.buy(
  shipment.id,
  shipment.lowestRate(['UPS']),
  null,
  endShipper.id,
);
```

Reuse `EndShipper` across shipments for the same merchant.

## Puerto Rico, Canada, Mexico

- **Puerto Rico is international.** Full customs required.
- **Canada / Mexico** — `UPSStandard` or `UPSSaver`.
- **DDP vs. DAP incoterms** — DDP simpler for marketplace UX.

## Rate shopping within DAP

Rates are your negotiated platform rates. Cheaper than standard for most lanes:

```js
const rate = shipment.lowestRate(['UPS']);
```

For mixed-carrier platforms, combine DAP UPS + Wallet USPS in `carrier_accounts`.

## Paperless Invoice / ETD

UPS DAP supports Paperless Invoice (EDI). Default is electronic; `options.suppress_etd: true` for paper.

## Reweigh surcharges — minimize them

UPS measures every package at certain hubs. Declared vs. actual discrepancies = surcharges AND reweigh fees:

1. Calibrate your warehouse scale.
2. Use max box dimensions, not supplier-listed.
3. Be honest about box dims when dim-packing.

Surcharges show on `shipment_invoice` reports — catch in monthly reconciliation.

## Audits

UPS audits DAP accounts. They may ask for:

- Per-shipment endshipper records
- Shipping volume reports
- Evidence of proper customs info

Keep `reference` fields populated with your internal merchant/order IDs — audit pulls become easier.

## Top gotchas

1. **EndShipper is mandatory.** Skipping = buy-time failure.
2. **No pharma.** Gate in onboarding.
3. **Reweigh surcharges eat margin.** Calibrate scales.
4. **HazMat typically prohibited.** Separate account.
5. **Puerto Rico still requires customs** on DAP.
6. **Contact EasyPost for provisioning** — not self-serve.

## See also

- `references/carriers/ups.md` — general UPS rules
- `references/orders-endshippers.md` — EndShipper lifecycle
- `references/international.md` — customs
- `references/reports.md` — catching reweigh surcharges
