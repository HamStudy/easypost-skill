# Testing & test mode

EasyPost provides a test environment free of charge — you can create shipments, generate labels (watermarked "TEST"), and exercise the full API without paying. Always develop and run CI against test mode.

## Test vs. production keys

- **Test key** — no charges. Watermarked labels.
- **Production key** — real money. Real labels.

Both are visible in your dashboard; each one's mode is explicit in the `ApiKey` object (`mode: 'test' | 'production'`). Key-string prefixes have historically been used but aren't a documented contract — verify mode via API response rather than prefix-matching.

Swap based on environment. **Gate on env, not user toggle** — a UI toggle for test mode will end up left on accidentally:

```js
const isProd = process.env.NODE_ENV === 'production';
const apiKey = isProd
  ? process.env.EASYPOST_API_KEY_PROD
  : process.env.EASYPOST_API_KEY_TEST;

if (!apiKey) throw new Error('EasyPost API key missing for NODE_ENV=' + process.env.NODE_ENV);

const client = new EasyPostClient(apiKey);

// Optional: at startup, verify the key's mode matches the environment
const probe = await client.makeApiCall('GET', '/api_keys').catch(() => null);
// probe.keys[0].mode === 'production' iff you're using a production key
```

## What's different in test mode

Identical:

- Address verification
- Rate retrieval for most US carriers
- Tracker creation and status (with test codes)
- Webhook delivery
- Batch and scan form workflows
- Insurance and claim creation

Different:

- **Labels are watermarked "TEST"** and can't ship actual packages.
- **Negotiated rates are absent.** Only base/retail rates appear.
- **DHL eCommerce and ePost Global return placeholder rates** (`$0.01`) in both modes.
- **Carrier account management** requires a production key.
- **Billing** is production-only.

## Test tracking codes

Create a Tracker with these codes to simulate status:

| Code | Simulated status |
|---|---|
| `EZ1000000001` | `pre_transit` |
| `EZ2000000002` | `in_transit` |
| `EZ3000000003` | `out_for_delivery` |
| `EZ4000000004` | `delivered` |
| `EZ5000000005` | `return_to_sender` |
| `EZ6000000006` | `failure` |
| `EZ7000000007` | `unknown` |

```js
const tracker = await client.Tracker.create({
  tracking_code: 'EZ4000000004',
  carrier: 'USPS',
});
// tracker.status === 'delivered'
```

Webhook firings follow — use these in CI to verify handlers.

## Test addresses

Real addresses work. For failure cases:

- Nonexistent street number in a valid city+zip → delivery verification failure, zip4 succeeds.
- Nonsense zip (`99999`) → ZIP4 verification failure.

## Test credit cards

Stripe's standard test cards work for billing flows.

## Typical CI setup

```js
// setup.test.js
import EasyPostClient from '@easypost/api';

export const client = new EasyPostClient(process.env.EASYPOST_API_KEY_TEST);

if (!process.env.EASYPOST_API_KEY_TEST) {
  throw new Error('EASYPOST_API_KEY_TEST not set');
}

export const warehouseAddress = {
  name: 'Test Warehouse',
  street1: '417 Montgomery Street',
  city: 'San Francisco',
  state: 'CA',
  zip: '94104',
  country: 'US',
  phone: '415-555-0100',
};
```

```js
import { test, expect } from 'vitest';
import { client, warehouseAddress } from './setup.test.js';

test('creates USPS priority shipment with at least one rate', async () => {
  const shipment = await client.Shipment.create({
    from_address: warehouseAddress,
    to_address: { ...warehouseAddress, zip: '90277', city: 'Redondo Beach' },
    parcel: { length: 10, width: 8, height: 4, weight: 15 },
  });
  expect(shipment.rates.length).toBeGreaterThan(0);
  expect(shipment.messages ?? []).toHaveLength(0);
});
```

## Mocking EasyPost for unit tests

```js
import { vi } from 'vitest';

vi.mock('@easypost/api', () => ({
  default: vi.fn().mockImplementation(() => ({
    Shipment: {
      create: vi.fn().mockResolvedValue({
        id: 'shp_test',
        rates: [{ id: 'rate_test', carrier: 'USPS', service: 'Priority', rate: '5.00' }],
        lowestRate: () => ({ id: 'rate_test', carrier: 'USPS', service: 'Priority', rate: '5.00' }),
      }),
      buy: vi.fn().mockResolvedValue({ /* ... */ }),
    },
  })),
}));
```

Keep integration tests (hitting test mode) separate from unit tests (mocked).

## Recording fixtures with Polly.js

The EasyPost team uses Polly.js in their SDK tests. Useful for CI without hitting rate limits:

```bash
npm install --save-dev @pollyjs/adapter-node-http @pollyjs/core @pollyjs/persister-fs
```

See https://netflix.github.io/pollyjs/ for setup.

## Gotchas

- **Test and production don't mix.** Test-mode shipments don't show in production reports.
- **Child accounts have their own keys.** Use the right one.
- **Test-mode labels expire.** Signed URL; don't cache past an hour.

## See also

- `references/setup-and-client.md` — client config
- `references/webhooks.md` — synthetic webhook events
- `references/tracking.md` — test tracking codes in context
