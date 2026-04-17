# Parcels

A **Parcel** is the physical package being shipped: its dimensions and weight, or the name of a predefined carrier package.

## Fields

| Field | Required? | Notes |
|---|---|---|
| `weight` | yes | **Ounces.** This is the units EasyPost uses everywhere. |
| `length` | recommended | Inches |
| `width` | recommended | Inches |
| `height` | recommended | Inches |
| `predefined_package` | alt | Use instead of dims for carrier-provided boxes (see below) |

You must supply either (L × W × H + weight) or (predefined_package + weight).

```js
const parcel = {
  length: 10,
  width: 8,
  height: 4,
  weight: 15, // ounces (≈ 425g)
};
```

## Weight conversions

EasyPost weight is always in **ounces**, not pounds. Common conversions:

- 1 lb = 16 oz
- 1 kg = 35.274 oz
- 1 g = 0.0353 oz

For precision, do the math in grams/pounds in your app and only convert at the edge. Rounding to 0.1 oz is usually fine; rounding to 1 oz can push a shipment into a higher rate tier.

**Always guard against zero or near-zero weights.** Many real-world integrations use a `MIN_WEIGHT` floor (0.2 oz is a common choice):

```js
const MIN_WEIGHT_OZ = 0.2;
parcel.weight = Math.max(parcel.weight, MIN_WEIGHT_OZ);
```

Otherwise USPS and some others return rating errors for "empty" parcels.

## Predefined packages

Carriers provide boxes with fixed dimensions. When you ship in a carrier-provided box, use `predefined_package` and omit L/W/H. **The name must match the carrier** — `FlatRateEnvelope` is USPS; `UPSLetter` is UPS.

Partial list (authoritative list: https://docs.easypost.com/docs/parcels#predefined-packages or `CarrierMetadata.retrieve(['usps'], ['predefined_packages'])`):

**USPS:**

- `Card` (4.5 × 6 × 0.016)
- `Letter` (11.5 × 6.125 × 0.25)
- `Flat` (15 × 12 × 0.75) — envelope
- `FlatRateEnvelope`
- `FlatRateLegalEnvelope`
- `FlatRatePaddedEnvelope`
- `SmallFlatRateBox` (8.625 × 5.375 × 1.625)
- `MediumFlatRateBox` (11.25 × 8.75 × 6)
- `LargeFlatRateBox` (12.25 × 12.25 × 6)
- `LargeFlatRateBoxAPOFPO`
- `RegionalRateBoxA` / `B` / `C`
- `Parcel` — your own box, must provide dims

**UPS:**

- `UPSLetter`
- `UPSExpressBox`
- `SmallExpressBox`, `MediumExpressBox`, `LargeExpressBox`
- `UPS25kgBox`, `UPS10kgBox`
- `Tube`
- `Pak`

**FedEx:**

- `FedExEnvelope`
- `FedExBox` (generic)
- `FedExSmallBox` / `FedExMediumBox` / `FedExLargeBox` / `FedExExtraLargeBox`
- `FedExExtraSmallBox`
- `FedExPak`
- `FedExTube`

**DHL Express:**

- `JumboDocument`, `JumboParcel`
- `Document`
- `DHLFlyer`
- `DHLExpressEnvelope`
- `JumboBox`, `JumboJuniorDocument`, `JuniorJumboBox`, `JumboJuniorParcel`
- `OtherDHLPackaging`
- `YourPackaging` / `Parcel` — your own box

Use `CarrierMetadata.retrieve` to list exactly what's supported for a given carrier account.

## Dimensional weight

Carriers charge by the greater of actual weight or **dimensional weight**:

```
dim_weight = (length × width × height) / dim_factor
```

UPS and FedEx domestic dim factor is typically 139 (in³ per lb); international is 139 or 166 depending on service; DHL is 139. USPS applies dim weight only for some zones and services.

If you omit dimensions, carriers may assume worst-case or return an error. Always include them.

## Multi-item carts

For carts with multiple items, you generally need either:

- One parcel that aggregates weight and estimates dimensions (simple, often accurate enough)
- Or true 3D bin-packing against your box catalog

See `references/patterns.md` for aggregation patterns and gotchas.

## Parcel reuse

Unlike addresses, parcels are usually one-shot — a new shipment = a new package. But if you sell a SKU that ships in a fixed box, pre-create the parcel once and reference by ID.

## See also

- `references/shipments.md` — how parcels plug into shipments
- `references/patterns.md` — cart aggregation, min-weight guard
- `references/carriers/usps.md` — USPS flat rate rules
- `references/carriers/ups.md` — UPS weight limits
- `references/carriers/fedex.md` — FedEx Express One Rate
