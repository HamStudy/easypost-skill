# ePost Global

**Hybrid carrier**: USPS handles the first mile, ePost handles the international leg via partner postal services. Priced competitively for B2C international from the US.

## Account

- **Type**: `EpostGlobalAccount`
- **Always BYOCA.** Contact ePost Global directly to set up.
- **Rate card installation required.** Until installed, placeholder rates.

```js
await client.CarrierAccount.create({
  type: 'EpostGlobalAccount',
  credentials: { /* creds from ePost — check CarrierType.fields */ },
});
```

## Service levels

Verify current offerings via metadata. Common:

- `CourierServiceDDP` — Courier with duties paid by shipper
- `CourierServiceDDU` — Courier with duties unpaid (recipient pays)
- `DomesticEconomyParcel`
- `DomesticStandardParcel`

```js
const meta = await client.CarrierMetadata.retrieve(['EpostGlobal'], ['service_levels']);
console.log(meta.carriers[0]?.service_levels);
```

## Predefined packages

None. Supply dimensions and weight explicitly.

## Weight & dimension limits

Vary by destination. Typically 4–30 kg depending on service.

## Required fields

- Weight
- Dimensions
- Full customs info
- HS codes recommended
- Contact info on both addresses

## Critical characteristics

**1. Placeholder rates.** EasyPost returns `$0.01`. Actual billed directly by ePost.

**2. Billing direct with ePost, not through EasyPost wallet.**

**3. Labels cannot be voided. No refund support.**

**4. Pickups not scheduled via API.** Direct with ePost or USPS.

**5. Manifest automatic.** No scan form.

**6. Label sizes:** 4×6 in and 8.5×11 in.

## Options and incoterms

- `options.incoterm: 'DDP'` or `'DAP'`. Match to service name.
- `options.duty_paid` where applicable.

## HazMat

**Prohibited.** Packages returned to sender with charges.

Other restrictions: alcohol, tobacco, meds.

## Tracking

Works via `client.Tracker`. Updates may be less frequent than Express.

## When to use ePost Global

Good fit:

- B2C international from US, low-to-medium value
- Non-urgent (1–4 weeks transit OK)
- Cheaper than DHL Express or FedEx International
- Your rate card is competitive

Bad fit:

- Time-critical
- HazMat
- Pre-delivery cancellation
- B2B high-value

## Top gotchas

1. **Placeholder rates not real.** Don't use for cart pricing.
2. **No refunds.**
3. **Rate card required** before real pricing.
4. **Slow tracking updates.** Manage expectations.
5. **Pickups aren't API-driven.**
6. **Full customs info required** — vague descriptions cause hold.

## See also

- `references/carriers/dhl-ecommerce.md` — similar billing pattern
- `references/international.md`
- `references/carrier-accounts.md`
