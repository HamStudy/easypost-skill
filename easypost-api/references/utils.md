# SDK Utilities (`client.Utils`)

The `@easypost/api` SDK ships with utility helpers under `client.Utils`. Prefer these over rolling your own — they're tested, handle edge cases, and keep your code concise.

## `client.Utils.getLowestRate(rates, carriers?, services?)`

Returns the cheapest Rate from a rates array, optionally filtered by carrier and/or service whitelists.

```js
const rate = client.Utils.getLowestRate(
  shipment.rates,
  ['USPS', 'UPS'],            // optional — whitelist carriers
  ['Priority', 'Ground'],      // optional — whitelist services
);
```

Filter arrays are case-insensitive. Omit a filter to accept all.

Equivalent to `shipment.lowestRate([...carriers], [...services])` on the Shipment object — use whichever reads better.

## `client.Utils.getLowestSmartRate(smartRates, deliveryDays, deliveryAccuracy)`

Returns the cheapest SmartRate meeting both a day threshold and percentile confidence:

```js
const smartRates = await client.Shipment.getSmartRates(shipment.id);

const rate = client.Utils.getLowestSmartRate(
  smartRates,
  3,                  // must deliver in ≤ 3 days
  'percentile_85',    // at the 85th percentile
);
```

Valid `deliveryAccuracy` values (string, exact):

- `percentile_50`
- `percentile_75`
- `percentile_85`
- `percentile_90`
- `percentile_95`
- `percentile_97`
- `percentile_99`

For most B2C use, `percentile_85` is a reasonable default. Use `percentile_95` or higher for time-critical or regulated shipments.

The SDK also provides a shortcut: `client.Shipment.lowestSmartRate(shipmentId, days, accuracy)` which fetches and filters in one call.

## `client.Utils.validateWebhook(eventBody, headers, webhookSecret)`

Verifies an EasyPost webhook signature. This is the safest way to validate incoming webhooks — let the SDK handle HMAC, encoding, and timing-safe comparison.

```js
import express from 'express';

app.post(
  '/webhooks/easypost',
  express.raw({ type: 'application/json' }),
  (req, res) => {
    try {
      const event = client.Utils.validateWebhook(
        req.body,                         // Buffer of raw bytes
        req.headers,                      // express headers object
        process.env.EASYPOST_WEBHOOK_SECRET
      );

      // event is the parsed Event object, verified
      res.status(200).end();
      setImmediate(() => handleEvent(event).catch(console.error));
    } catch (err) {
      // SignatureVerificationError
      res.status(401).end('bad signature');
    }
  }
);
```

Do **not** call `express.json()` before this handler — the HMAC is computed over the raw bytes.

See `references/webhooks.md` for the full webhook setup story.

## Combining utils with the SDK

These helpers shine in end-to-end flows:

```js
// Create a shipment, pick the smartest cheap rate, buy it — in 5 lines
const shipment = await client.Shipment.create({ /* ... */ });
const smartRates = await client.Shipment.getSmartRates(shipment.id);
const rate = client.Utils.getLowestSmartRate(smartRates, 5, 'percentile_85');
const bought = await client.Shipment.buy(shipment.id, rate);
console.log(bought.postage_label.label_url);
```

## See also

- `references/rates-and-smartrate.md` — rate selection strategy
- `references/webhooks.md` — complete webhook flow
- `references/shipments.md` — `Shipment.buy` details
