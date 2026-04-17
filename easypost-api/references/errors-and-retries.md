# Errors, retries, and idempotency

EasyPost errors fall into three categories, and the right response depends on which category.

## Three kinds of errors

### 1. Validation errors (400, 422)

Malformed request or missing fields. **Do not retry** — fix the inputs.

Typical: missing `customs_info` on international, invalid `zip`, weight as string when number, unknown `predefined_package` for the carrier.

### 2. Carrier rate errors (message-level)

Request is fine but a specific carrier couldn't rate. These appear in `shipment.messages`, **not** as thrown exceptions. **Don't retry; fix the field and re-rate.**

### 3. Transient errors (429, 500, 502, 503, 504, network timeouts)

Temporary — rate limits, carrier timeouts, network blips. **Safe to retry with backoff.**

## Error properties (what to catch on)

The SDK's error classes are marked `@internal` in the source — they're not exported from `@easypost/api` for consumers to `instanceof`-check. Instead, **branch on properties** that are public contract:

```js
try {
  await client.Shipment.create(/* ... */);
} catch (err) {
  console.error(err.message);                // human-readable
  console.error(err.code);                   // machine-readable (e.g. 'ADDRESS.VERIFY.FAILURE')
  console.error(err.statusCode);             // HTTP status
  for (const sub of err.errors ?? []) {      // array of sub-errors
    console.error(`  ${sub.field}: ${sub.message}`);
    if (sub.suggestion) console.error(`    suggestion: ${sub.suggestion}`);
  }
}
```

These four properties — `message`, `code`, `statusCode`, `errors` — come from the SDK's internal `ApiError` class (see `src/errors/api/api_error.js`) and are documented stable contract on thrown errors.

### TypeScript

Import the public error type:

```ts
import type { IError, IFieldError } from '@easypost/api';
```

`IError` has `{ code, message, errors }`. There's no published runtime class to catch.

### Error class names (for logging / duck-typing)

If you want to branch on class *name* (not via `instanceof`), use `err.constructor.name`. The full list of internal class names, split by category:

| Category | Class names |
|---|---|
| HTTP (sub-classes of `ApiError`) | `BadRequestError` (400), `UnauthorizedError` (401), `PaymentError` (402), `ForbiddenError` (403), `NotFoundError` (404), `MethodNotAllowedError` (405), `TimeoutError`, `InvalidRequestError` (422), `RateLimitError` (429), `InternalServerError` (500), `ServiceUnavailableError` (503), `GatewayTimeoutError` (504), `RedirectError`, `ExternalApiError`, `UnknownApiError` |
| General SDK errors | `EndOfPaginationError`, `FilteringError`, `InvalidObjectError`, `InvalidParameterError`, `MissingParameterError`, `SignatureVerificationError` |

Source of truth: `src/errors/api/` and `src/errors/general/` in the SDK.

Branch on `statusCode` or `code` for logic; use class names for logging only.

## Error response shape (from the API)

```json
{
  "error": {
    "code": "ADDRESS.VERIFY.FAILURE",
    "message": "Unable to verify address.",
    "errors": [
      { "field": "zip", "message": "invalid", "suggestion": "90277" }
    ]
  }
}
```

The SDK unwraps this into `err.code`, `err.message`, `err.errors`. Canonical error-code list: https://docs.easypost.com/docs/errors

## HTTP status codes (what the SDK sees)

| Status | Meaning | Retry? |
|---|---|---|
| 400 | Bad request | No |
| 401 | Unauthorized | No, fix the key |
| 402 | Payment required (wallet empty) | After topping up |
| 403 | Forbidden | No |
| 404 | Not found | No |
| 405 | Method not allowed | No |
| 422 | Unprocessable entity | No |
| 429 | Rate limit | Yes, with backoff |
| 500-504 | Server error | Yes, with backoff |

## Retry strategy

Retry only 429 and 5xx with exponential backoff and jitter. Don't retry purchases without idempotency checks.

```js
async function withRetry(fn, { retries = 3, baseMs = 500 } = {}) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      const status = err.statusCode ?? 0;
      const retryable = status === 429 || (status >= 500 && status <= 599);
      if (!retryable || attempt >= retries) throw err;
      const delay = baseMs * 2 ** attempt + Math.random() * baseMs;
      await new Promise((r) => setTimeout(r, delay));
      attempt++;
    }
  }
}

const shipment = await withRetry(() =>
  client.Shipment.create({ /* ... */ })
);
```

## Idempotency — the purchase problem

EasyPost does **not** have an idempotency-key header. If your `Shipment.buy` call returns a network error, you need to check before retrying:

```js
async function safeBuy(shipmentId, rate) {
  const current = await client.Shipment.retrieve(shipmentId);
  if (current.postage_label?.label_url) {
    return current;   // already bought
  }
  return client.Shipment.buy(shipmentId, rate);
}
```

For batches, check `batch.state`:

```js
async function safeBatchBuy(batchId) {
  const b = await client.Batch.retrieve(batchId);
  if (b.state === 'purchased' || b.state === 'purchasing') return b;
  return client.Batch.buy(batchId);
}
```

## Idempotency via `reference`

Many EasyPost resources accept a `reference` field — your internal ID. Use it to dedupe:

```js
const existing = await db.shipments.findOne({ externalRef: 'order-12345' });
if (existing?.easypostId) {
  return client.Shipment.retrieve(existing.easypostId);
}

const shipment = await client.Shipment.create({
  /* ... */
  reference: 'order-12345',
});
await db.shipments.insert({
  externalRef: 'order-12345',
  easypostId: shipment.id,
});
```

`reference` is searchable in the dashboard — useful for support debugging.

## Idempotent webhook handlers

See `references/webhooks.md` and `references/patterns.md` for the DB-mapping pattern.

## Rate limits

Rate limits are not published as fixed numbers in the docs. Signs you're being throttled:

- 429 responses (possibly with a `Retry-After` header)
- Consistent 503s during spikes

For bulk processing, start conservatively (~10 req/s) and scale up based on observed 429 rate. Use `Batch` for bulk buys — more efficient than a loop.

If you're consistently rate-limited at scale, contact EasyPost support about elevated limits.

## Common error codes

Sample of codes surfaced in `err.code`. The canonical list lives at https://docs.easypost.com/docs/errors (check there — this is a snapshot).

| Code | Meaning | Fix |
|---|---|---|
| `ADDRESS.VERIFY.FAILURE` | Unverifiable address | Check inputs; may accept with `verify` (non-strict) |
| `SHIPMENT.RATE.CARRIER_UNKNOWN` | Carrier not enabled | Add carrier account |
| `SHIPMENT.CUSTOMS.REQUIRED` | International without customs | Add `customs_info` |
| `SHIPMENT.POSTAGE.PURCHASED` | Attempted re-buy | Check `postage_label` first |
| `PARAMETER.REQUIRED` | Missing field | Error `field` tells you which |
| `RATE.UNAVAILABLE` | Selected rate no longer valid | Re-rate the shipment |

## See also

- `references/pagination.md` — `EndOfPaginationError` behavior
- `references/webhooks.md` — idempotent webhook handling
- `references/shipments.md` — inspecting `shipment.messages`
- `references/patterns.md` — production-grade idempotency patterns
