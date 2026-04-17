# DHL eCommerce

DHL eCommerce is a **different product** from DHL Express. Lower-cost, slower, international-focused C2C/B2C shipping. Different account type, different rules, important restrictions.

## Account

- **Type**: `DhlEcommerceAccount`
- **Wallet**: Limited availability
- **BYOCA**: Primary path. Register with DHL eCommerce (separate from DHL Express).

Contact DHL eCommerce and EasyPost support together:

- DHL eCommerce account ID
- Negotiated rate card (installed by EasyPost support)

## Service levels

Depends on account and destination. Common:

- `Packet Plus` variants (tracked, untracked)
- `Packet Standard` (slower, cheaper)
- Regional services (Americas, Europe, APAC)

Query metadata:

```js
const meta = await client.CarrierMetadata.retrieve(['DhlEcommerce'], ['service_levels']);
console.log(meta.carriers[0]?.service_levels);
```

## Predefined packages

None. Supply weight and dimensions.

## Weight & dimension limits

- **Max weight**: typically 31.5 kg (~70 lb)
- **Longest side max**: ~100 cm
- **Girth max**: ~300 cm

Varies by service and lane.

## Required fields

- Dimensions (mandatory)
- Weight
- Customs info
- Dutiable value
- Content description with HS code

## Critical restrictions

**1. B2C or C2C only.** Business recipient shipments may be rejected. Use DHL Express for B2B international.

**2. No HazMat.**

**3. Placeholder rates.** EasyPost returns `$0.01`. Actual postage billed by DHL based on your rate card. **Don't use EasyPost rates for cart pricing.**

**4. Labels cannot be voided. No refund API support.**

**5. Pickups via API not supported.**

**6. Manifesting automatic.** No scan form endpoint.

## Incoterms

Supports `DDP` and `DAP`. DDU is deprecated. Set `options.incoterm`.

## Options specific to DHL eCommerce

| Option | Purpose |
|---|---|
| `duty_paid` | Pre-pay duties (DDP) flag |
| `incoterm` | `DDP` or `DAP` |
| `customs_info` | Required, standard fields |
| `dhl_ecommerce_distribution_center` | Drop-off distribution center if applicable |

## Surcharges

Appear in `rate.surcharges`. Accumulate on your DHL bill, not the EasyPost placeholder rate.

## When to choose DHL eCommerce vs. DHL Express

| Criterion | DHL Express | DHL eCommerce |
|---|---|---|
| Speed | 1–5 days | 5–15 days |
| Cost | Higher | Lower |
| B2B | ✅ | ❌ |
| B2C | ✅ | ✅ |
| HazMat | Limited | ❌ |
| Real-time rates from EasyPost | ✅ | ❌ (placeholder) |
| Label refunds | ~30 days | ❌ |

## Top gotchas

1. **Placeholder rates mislead.** `$0.01` is not real.
2. **No refunds.** Plan UI accordingly.
3. **Business addresses rejected.** Gate at checkout.
4. **No HazMat.**
5. **Pickups via API don't work.**
6. **Rate card must be installed.**

## See also

- `references/carriers/dhl-express.md`
- `references/carriers/epost-global.md` — similar billing pattern
- `references/international.md`
