# Setup & client configuration

## Install

```bash
npm install --save @easypost/api
```

Requires Node.js 16+. Works in CommonJS and ESM.

## Instantiate

```js
// ESM (recommended for new code)
import EasyPostClient from '@easypost/api';

const client = new EasyPostClient(process.env.EASYPOST_API_KEY);
```

```js
// CommonJS
const EasyPostClient = require('@easypost/api').default;
const client = new EasyPostClient(process.env.EASYPOST_API_KEY);
```

The `.default` on CommonJS is mandatory as of v8.x — easy to miss. If you see `TypeError: EasyPostClient is not a constructor`, that's the reason.

## Constructor signature

```
new EasyPostClient(apiKey, options?)
```

`options` (all optional):

| Option | Default | Purpose |
|---|---|---|
| `timeout` | `60000` | Request timeout in ms |
| `baseUrl` | `https://api.easypost.com/v2/` | Override for staging/proxy |
| `useProxy` | `false` | Disable SDK auth (for reverse-proxying auth) |
| `superagentMiddleware` | `undefined` | Function wrapping the superagent client |
| `requestMiddleware` | `undefined` | Function wrapping each request |

Example with custom timeout:

```js
const client = new EasyPostClient(process.env.EASYPOST_API_KEY, {
  timeout: 30_000,
});
```

## TypeScript

Types are bundled. Import entity types and parameter types directly:

```ts
import EasyPostClient from '@easypost/api';
import type {
  IShipment,
  IShipmentCreateParameters,
  IAddress,
  IAddressCreateParameters,
  IParcel,
  IRate,
  ITracker,
  IEasyPostOptions,
} from '@easypost/api';

const client = new EasyPostClient(process.env.EASYPOST_API_KEY!);

const params: IShipmentCreateParameters = {
  to_address: { /* ... */ },
  from_address: { /* ... */ },
  parcel: { length: 10, width: 8, height: 6, weight: 16 },
};

const shipment: IShipment = await client.Shipment.create(params);
```

Error types live under `@easypost/api`'s errors namespace:

```ts
import EasyPostClient from '@easypost/api';

try {
  await client.Shipment.create(/* ... */);
} catch (err) {
  if (err instanceof EasyPostClient.errors.ApiError) {
    console.error(err.code, err.message, err.errors);
  }
}
```

## Test vs. production keys

EasyPost issues two API keys per account:

- **Test key** — free, returns rates and tracking data but does not charge for labels. Labels are watermarked "Test."
- **Production key** — live, every label purchased costs real money.

Both keys are visible in your EasyPost dashboard under API Keys. The keys' mode is exposed as `'test'` or `'production'` on the `ApiKey` object; the API-returned shipment/rate/tracker objects also carry a `mode` field so you can verify at runtime that you're talking to the right environment:

```js
const shipment = await client.Shipment.create({ /* ... */ });
console.assert(shipment.mode === (process.env.NODE_ENV === 'production' ? 'production' : 'test'));
```

Key prefixes have historically been used (`test_` / `EZTK…` / `EZAK…`) but these are not documented contract — don't rely on them for gating logic. Verify mode via a live API response, or from the `ApiKey` list itself (call `client.ApiKey.all()` with a production key to see all keys and their modes).

Set both keys in your env and swap based on `NODE_ENV`:

```js
const apiKey = process.env.NODE_ENV === 'production'
  ? process.env.EASYPOST_API_KEY_PROD
  : process.env.EASYPOST_API_KEY_TEST;

const client = new EasyPostClient(apiKey);
```

**Caveats with test mode:**

- Some carriers don't return real rates in test mode (notably DHL eCommerce and ePost Global — they return a placeholder `$0.01` regardless of mode).
- Negotiated/contract rates only show up in production.
- You cannot create carrier accounts, manage billing, or charge payment methods with a test key.

See `references/testing.md` for test tracking codes and sandbox behavior.

## Request/response hooks (debugging)

Attach hooks for logging. Hooks cannot mutate the request.

```js
client.addRequestHook((req) => {
  console.log(`[EP] → ${req.method} ${req.path}`);
});

client.addResponseHook((res) => {
  console.log(`[EP] ← ${res.status} (${res.id})`);
});
```

Remove with `removeRequestHook(fn)` / `removeResponseHook(fn)`, or clear all with `clearRequestHooks()` / `clearResponseHooks()`.

## Generic API call (escape hatch)

For endpoints not wrapped by a service:

```js
const result = await client.makeApiCall('POST', '/some_endpoint', {
  body: { foo: 'bar' },
});
```

This is the cleanest way to call beta endpoints or brand-new features that haven't been wrapped yet.

## Services available on `client`

All services use async methods. Full list:

Shipping: `Address`, `Parcel`, `Shipment`, `Order`, `Pickup`, `ScanForm`, `Batch`, `EndShipper`.

Tracking & events: `Tracker`, `Event`, `Webhook`.

International: `CustomsInfo`, `CustomsItem`.

Financial: `Insurance`, `Claim`, `Refund`, `Report`, `Billing`.

Carriers: `CarrierAccount`, `CarrierType`, `CarrierMetadata`, `FedExRegistration`.

Users & keys: `User`, `ApiKey`, `ReferralCustomer`.

Advanced/beta: `SmartRate`, `Luma`, `CustomerPortal`, `Embeddable`, `BetaRate`, `BetaReferralCustomer`.

To discover the service list programmatically: `Object.keys(client)` at runtime. The definitive list lives in `src/easypost.js` (`SERVICES` constant) in the SDK source.

Utilities: `client.Utils` — see `references/utils.md` for helpers like `validateWebhook`, `getLowestRate`, `getLowestSmartRate`.

## See also

- `references/utils.md` — SDK helper methods (very useful)
- `references/errors-and-retries.md` — error classes and retry strategy
- `references/pagination.md` — `all()` + `getNextPage()` pattern
- `references/testing.md` — test mode caveats and tracking codes
