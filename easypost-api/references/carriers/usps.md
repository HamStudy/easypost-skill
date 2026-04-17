# USPS

USPS is the most common carrier for US domestic parcels and the default for many EasyPost users. It's the only carrier where the "Wallet" option is truly no-credentials-needed — enable it in the dashboard and go.

## Account

- **Wallet**: Enable in the EasyPost dashboard. No credentials. NSA (Negotiated Service Agreement) rates available only with production keys.
- **BYOCA**: Register with USPS directly. `type: 'UspsAccount'`.

```js
await client.CarrierAccount.create({ type: 'UspsAccount' });
```

## Service levels (exact `service` strings)

Domestic:

| Service | Use for |
|---|---|
| `First` | Cards and letters, **max 13 oz** |
| `Priority` | 1–3 day parcels, up to 70 lb |
| `Express` | 1–2 day parcels (Priority Mail Express) |
| `GroundAdvantage` | 2–5 day parcels, **max 70 oz (4.375 lb)** |
| `LibraryMail` | Qualifying media items, slow |
| `MediaMail` | Books, CDs, etc., slow |

International:

| Service | Notes |
|---|---|
| `FirstClassMailInternational` | Letter-style only, **max 15.994 oz**, must be rectangular |
| `FirstClassPackageInternationalService` | Small parcels, **max 64 oz (4 lb)** |
| `PriorityMailInternational` | Up to 70 lb |
| `ExpressMailInternational` | Up to 70 lb |

**`GroundAdvantage` weight limit is a huge gotcha.** It looks like the default "ground" but caps at 70 oz. For 5 lb packages, use `Priority`.

## Predefined packages

Flat-rate boxes:

- `SmallFlatRateBox` — 8⅝ × 5⅜ × 1⅝
- `MediumFlatRateBox` — 11¼ × 8¾ × 6
- `LargeFlatRateBox` — 12¼ × 12¼ × 6
- `LargeFlatRateBoxAPOFPO` — APO/FPO military (free)
- `RegionalRateBoxA` / `B` / `C`

Flat-rate envelopes:

- `FlatRateEnvelope`
- `FlatRateLegalEnvelope`
- `FlatRatePaddedEnvelope`
- `FlatRateWindowEnvelope`
- `FlatRateCardboardEnvelope`
- `SmallFlatRateEnvelope`

Letter/card (for `First`):

- `Card`, `Letter`, `Flat`

Generic:

- `Parcel` — your own box, must include L/W/H
- `SoftPack` — soft mailer

## Required fields

Standard shipment fields. Return address is part of the label — set `return_address` if different from `from_address`.

## HazMat

USPS has extensive HazMat support. Set `options.hazmat`:

- `AIR_ELIGIBLE_ETHANOL`
- `CLASS_3_FLAMMABLE_LIQUID`
- `CLASS_7_RADIOACTIVE`
- `CLASS_8_CORROSIVE`
- `CLASS_9_DRY_ICE`
- `CLASS_9_LITHIUM_METAL_UN3090_PI968`
- `CLASS_9_LITHIUM_METAL_UN3091_PI969_PI970`
- `CLASS_9_LITHIUM_ION_UN3480_PI965`
- `CLASS_9_LITHIUM_ION_UN3481_PI966_PI967`
- `CLASS_9_MAGNETIZED_MATERIALS`
- `DIVISION_4_1`, `DIVISION_5_1`, `DIVISION_5_2`, `DIVISION_6_1`, `DIVISION_6_2`
- `EXCEPTED_QUANTITY_PROVISION`, `GROUND_ONLY`, `ID8000`, `LIGHTERS`, `LIMITED_QUANTITY`, `SMALL_QUANTITY_PROVISION`

Most HazMat is `GROUND_ONLY`. Confirm at https://docs.easypost.com/carriers/usps-guide.

## International quirks

- **CN22 / CN23 forms** are auto-generated — you rarely need separate commercial invoices.
- **Prohibited country lists** vary by service.
- **ITN / EEI exceptions**: `eel_pfc: 'NOEEI 30.37(a)'` for ≤ $2,500. See `references/international.md`.

## Options specific to USPS

| Option | Purpose |
|---|---|
| `hazmat` | HazMat class |
| `special_rates_eligibility` | `USPS.MEDIAMAIL`, `USPS.LIBRARYMAIL`, etc. |
| `delivery_confirmation` | `NO_SIGNATURE`, `SIGNATURE`, `ADULT_SIGNATURE` |
| `cod_amount` | Collect on Delivery |
| `registered_mail` | `true` for registered mail |
| `certified_mail` | `true` for certified |
| `endorsement` | `RETURN_SERVICE`, etc. |

## Refunds

- Within **30 days** of purchase.
- Unused labels only.
- Processing takes 2–3 weeks (`refund.status` stays `submitted` that long).

## Pickups

Free for qualifying services (Priority, Express, GroundAdvantage, returns, international). Schedule via Pickup API. See `references/pickups.md`.

## Scan forms

Critical for USPS — the scan form is the SCAN (Shipment Confirmation Acceptance Notice). Hand to clerk for same-day-scan credit. See `references/scan-forms.md`.

## Top gotchas

1. **`GroundAdvantage` max 70 oz.** Use `Priority` for heavier.
2. **`First` is for cards/letters only** (max 13 oz).
3. **Test rates don't include NSA discounts.**
4. **Puerto Rico is domestic for USPS** (but international for UPS).
5. **International requires accurate HS codes** — CN22 simpler than other carriers' invoices but still checked.

## See also

- `references/international.md` — customs info
- `references/carriers/ups.md` — compare
- `references/pickups.md` and `references/scan-forms.md`
