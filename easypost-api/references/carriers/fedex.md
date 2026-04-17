# FedEx

FedEx service strings use `SCREAMING_SNAKE_CASE` — different from USPS/UPS. Easy to typo. As of March 2026, all new BYOCA FedEx accounts must use the MFA (Multi-Factor Authentication) REST flow.

## Account

- **Wallet**: Enable in EasyPost dashboard. Base rates.
- **BYOCA**: Register a FedEx account (free), provide account number via the MFA REST flow.

```js
const reg = await client.FedExRegistration.create({
  /* MFA registration params — see EasyPost MFA support article */
});
```

Legacy FedEx SOAP accounts no longer work — migrate.

## Service levels (exact `service` strings)

Domestic US:

- `FIRST_OVERNIGHT` — 8:00 AM next business day
- `PRIORITY_OVERNIGHT` — 10:30 AM next business day
- `STANDARD_OVERNIGHT` — 3:00 PM next business day
- `FEDEX_2_DAY_AM`
- `FEDEX_2_DAY`
- `FEDEX_EXPRESS_SAVER` — 3 business days
- `FEDEX_GROUND` — 1–5 business days B2B
- `GROUND_HOME_DELIVERY` — residential ground
- `SMART_POST` — hybrid with USPS last mile

International:

- `INTERNATIONAL_FIRST`
- `FEDEX_INTERNATIONAL_PRIORITY`
- `INTERNATIONAL_ECONOMY`
- `FEDEX_INTERNATIONAL_CONNECT_PLUS`

## Predefined packages

- `FedExEnvelope`
- `FedExPak`
- `FedExBox` — generic
- `FedExSmallBox`
- `FedExMediumBox`
- `FedExLargeBox`
- `FedExExtraLargeBox`
- `FedExExtraSmallBox`
- `FedExTube`

International flat-rate weight limits apply.

## Required fields

- **Phone** on both addresses
- **Company name** recommended for commercial
- **`residential` flag** on `to_address` — wrong value = wrong rate

## SmartPost (hybrid USPS last-mile)

Cheaper than Ground for lightweight residential. Requires:

- `service: 'SMART_POST'`
- `options.smartpost_hub` — FedEx hub code (ask your rep)
- `options.smartpost_manifest` — identifier
- Constraints: max 70 lb, 130 in combined length + girth

Returns not supported via SmartPost.

## Express One Rate

Flat-rate domestic boxes. Use FedEx Express predefined packages with an Express service and set `options.special_rates_eligibility: 'FEDEX_ONE_RATE'`.

## Options specific to FedEx

| Option | Purpose |
|---|---|
| `saturday_delivery` | Weekend delivery surcharge |
| `hazmat` | HazMat declaration |
| `smartpost_hub` | Required for `SMART_POST` |
| `smartpost_manifest` | SmartPost manifest identifier |
| `special_rates_eligibility` | `FEDEX_ONE_RATE` etc. |
| `delivery_confirmation` | `SIGNATURE`, `ADULT_SIGNATURE`, `DIRECT_SIGNATURE`, `INDIRECT_SIGNATURE` |
| `declared_value` | Additional liability |
| `incoterm` | International duties handling |
| `bill_receiver_account` / `bill_third_party_account` | Bill a different account |
| `dropoff_type` | `REGULAR_PICKUP`, `REQUEST_COURIER`, `DROP_BOX`, `BUSINESS_SERVICE_CENTER`, `STATION` |

## Lithium batteries (HazMat codes)

FedEx supports lithium with specific PI codes:

- `LITHIUM` (generic)
- `PI967-II` (lithium-ion with equipment)
- `PI970-II` (lithium metal with equipment)
- Others — consult FedEx HazMat matrix

Missing or wrong code = shipment rejection at pickup.

## International

- **ETD by default.** `options.suppress_etd: true` to force paper.
- **HS codes required** for most destinations.
- **EEI / ITN** for > $2,500 single commodity.
- **Incoterms** via `options.incoterm`.
- Strict country rules. China, Hong Kong, Russia have special rules.

## Refunds

Within **90 days**. Unused labels only.

## Pickups

Paid, varies by service. Same-day before 4 PM local.

## Top gotchas

1. **Service names are SCREAMING_SNAKE_CASE.** `FedExGround` is wrong; `FEDEX_GROUND` is right.
2. **March 2026 MFA requirement.** Migrate legacy accounts.
3. **SmartPost requires `smartpost_hub`.** Silent failure otherwise.
4. **Phone and residential flag are fiddly.** Wrong = wrong rate.
5. **Lithium batteries need specific PI codes.** Avoid generic `LITHIUM` if a specific code applies.
6. **Large-package surcharges**: length > 96 in OR (length + girth) > 130 in.
7. **`GROUND_HOME_DELIVERY` vs. `FEDEX_GROUND`** — residential vs. commercial. Use the right one.

## See also

- `references/international.md`
- `references/carriers/ups.md`
- `references/pickups.md`
