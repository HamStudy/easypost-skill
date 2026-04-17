# Rates, SmartRate, and Luma

Choosing a rate is the decision that determines cost and delivery experience. EasyPost provides three increasingly sophisticated tools:

1. **Raw rates** — returned on every shipment create, pick manually.
2. **SmartRate** — raw rates enriched with predicted transit percentiles.
3. **Luma** — rule-based auto-selection ("pick cheapest that delivers by Friday").

## 1. Raw rates — the default

Every `Shipment.create` returns a `rates` array. Each Rate has:

| Field | Meaning |
|---|---|
| `id` | `rate_...` — pass to `Shipment.buy` |
| `carrier` | `USPS`, `UPS`, `FedEx`, ... |
| `service` | `Priority`, `Ground`, `FEDEX_GROUND`, ... |
| `rate` | **Your** (possibly discounted) price, as a decimal string |
| `currency` | Usually `USD` |
| `retail_rate` | Public counter price |
| `list_rate` | Published list price |
| `delivery_days` | Estimate (not guaranteed unless `delivery_date_guaranteed`) |
| `delivery_date` | Estimate timestamp |
| `delivery_date_guaranteed` | `true` only for express services |
| `billing_type` | `carrier`, `smartpost`, `freight`, etc. |

### Picking the cheapest rate

The SDK provides helpers:

```js
// Via the Shipment object:
const cheapest = shipment.lowestRate();
const cheapestGround = shipment.lowestRate(['UPS', 'FedEx'], ['Ground', 'Home_Delivery']);

// Or via Utils:
const rate = client.Utils.getLowestRate(shipment.rates, ['USPS'], ['Priority']);
```

If you're writing portable code without the helpers:

```js
const cheapest = shipment.rates
  .filter((r) => ['USPS', 'UPS'].includes(r.carrier))
  .sort((a, b) => parseFloat(a.rate) - parseFloat(b.rate))[0];
```

**Caveats:**

- `rate` is a **string**, not a number. Parse it explicitly or you get string-sort bugs.
- `rates` may be empty or short. Always check `shipment.messages` for the reasons.
- "Cheapest" is a business decision — cheapest USPS may be 7 days while cheapest UPS is 3. Use SmartRate when transit matters.

### Real-world filtering heuristics

Production integrations almost never pick "just the cheapest." See `references/patterns.md` for common rules like:

- Preferred carrier with fallback
- Customer-blocked carriers (per-customer settings)
- Minimum service quality threshold (e.g., ≤ 5 days)
- Display markup (handling fee + percentage)

## 2. SmartRate — transit time percentiles

Carriers estimate "2 days" but actual transit varies. SmartRate enriches each rate with delivery-time percentiles (50th / 75th / 85th / 90th / 95th / 97th / 99th) based on EasyPost's historical data.

### Get SmartRates for an existing shipment

```js
const smartRates = await client.Shipment.getSmartRates(shipment.id);

for (const r of smartRates) {
  console.log(
    r.carrier,
    r.service,
    `$${r.rate}`,
    `p85=${r.time_in_transit.percentile_85}d`
  );
}
```

### Find the lowest rate that ships in ≤ N days

```js
// Cheapest rate that delivers in 3 days at the 85th percentile
const rate = await client.Shipment.lowestSmartRate(
  shipment.id,
  3,
  'percentile_85'
);
await client.Shipment.buy(shipment.id, rate);
```

Accepted percentiles (exact strings): `percentile_50`, `percentile_75`, `percentile_85`, `percentile_90`, `percentile_95`, `percentile_97`, `percentile_99`.

Or use the Utils helper on a smartRates array:

```js
const rate = client.Utils.getLowestSmartRate(smartRates, 3, 'percentile_85');
```

**Choosing the percentile:** Higher = more pessimistic. Use p85 for general e-commerce, p95 for time-sensitive. Don't use p50 — it's the coin-flip point.

### Deliver-by / deliver-on (without a shipment)

If you just have ZIPs and dates, call the SmartRate service directly. Note that `SmartRate` has only these two methods — it is not a general-purpose rate service:

```js
// Predicted delivery date given a ship date
const preview = await client.SmartRate.estimateDeliveryDate({
  from_zip: '94104',
  to_zip: '10001',
  planned_ship_date: '2026-04-20',
  carriers: ['USPS', 'UPS'],
});

// Recommended ship date to hit a target delivery
const recommend = await client.SmartRate.recommendShipDate({
  from_zip: '94104',
  to_zip: '10001',
  desired_delivery_date: '2026-04-23',
});
```

## 3. Luma — rule-based auto-selection

Luma evaluates shipments against **rulesets** you configure in the EasyPost dashboard (named rules like "Cheapest USPS or UPS that delivers by the promise date; fall back to FedEx 2-day").

### Evaluate rates without purchasing

```js
const promise = await client.Luma.getPromise({
  shipment: {
    to_address: { /* ... */ },
    from_address: { /* ... */ },
    parcel: { /* ... */ },
  },
  ruleset_name: 'standard-ecommerce',
  planned_ship_date: '2026-04-20',
  deliver_by_date: '2026-04-23',  // optional
});
```

### Create shipment + buy the Luma-selected rate in one call

```js
const bought = await client.Shipment.createAndBuyLuma({
  to_address: { /* ... */ },
  from_address: { /* ... */ },
  parcel: { /* ... */ },
  ruleset_name: 'standard-ecommerce',
  planned_ship_date: '2026-04-20',
});
```

### Evaluate an existing shipment against a ruleset

```js
const { rate_id } = await client.Shipment.buyLuma(shipment.id, {
  ruleset_name: 'standard-ecommerce',
  planned_ship_date: '2026-04-20',
});
await client.Shipment.buy(shipment.id, rate_id);
```

### When to use Luma

- You support many carriers and need consistent selection logic.
- Business rules change (e.g., "avoid UPS in December") and you want to tweak them without a code deploy.
- You have negotiated contracts per carrier and need preference ordering.

## Choosing the right tool

| Situation | Use |
|---|---|
| MVP, always ship USPS Priority | Raw rates, `lowestRate(['USPS'], ['Priority'])` |
| E-commerce cart shows ETA | SmartRate p85 |
| SLA-critical shipments | SmartRate p95 with guardrails on carrier |
| Operations has opinions that change weekly | Luma with dashboard-managed rulesets |
| Cross-border with duties | Raw rates + incoterm-based filtering |

## Rate caching

Don't re-rate on every page load. Cache rates by `(fromZip, toZip, weight, parcelCount, carrierAccounts)` key with a short TTL (5–15 min). See `references/patterns.md` for the full pattern.

## Carbon offset

As of SDK v7, **all EasyPost shipments are carbon-neutral by default** on supported carriers. The old `carbon_offset: true` flag is a no-op; the `carbon_offset` field on Rate is gone. Don't look for it in new code.

## See also

- `references/shipments.md` — creating shipments
- `references/utils.md` — `getLowestRate` / `getLowestSmartRate` helpers
- `references/patterns.md` — rate caching, carrier filtering heuristics
- `references/international.md` — rates for international
- `references/carriers/*.md` — carrier-specific service names
