# Webhooks & events

Webhooks are how EasyPost tells your system that something changed — a tracker moved to `delivered`, a batch finished purchasing, a claim was approved. Use them instead of polling.

## Create a webhook

```js
const webhook = await client.Webhook.create({
  url: 'https://api.yourapp.com/webhooks/easypost',
  webhook_secret: process.env.EASYPOST_WEBHOOK_SECRET,  // for HMAC signing
  custom_headers: [                                      // optional: extra headers
    { key: 'X-App-Env', value: 'production' },
  ],
});
```

**`webhook_secret`** — if set, EasyPost will sign every delivery with `X-Hmac-Signature`. **Always set this.** Anyone can POST to your URL otherwise.

**`custom_headers`** is an array of `{ key, value }` objects, not a flat object.

Alternative: include credentials in the URL (`https://user:pass@api.yourapp.com/...`). Less clean but supported.

## Event types

You receive one POST per event. The body is an Event object:

```json
{
  "id": "evt_...",
  "object": "Event",
  "mode": "production",
  "description": "tracker.updated",
  "previous_attributes": { "status": "in_transit" },
  "user_id": "user_...",
  "status": "pending_url",
  "pending_urls": ["https://api.yourapp.com/webhooks/easypost"],
  "completed_urls": [],
  "result": { /* the full object that changed */ }
}
```

`description` is one of (non-exhaustive):

- `tracker.created`
- `tracker.updated`
- `batch.created`
- `batch.updated`
- `batch.purchased`
- `batch.labels_generated`
- `batch.scan_form_generated`
- `scan_form.created`
- `scan_form.updated`
- `payment.created`
- `payment.completed`
- `payment.failed`
- `refund.successful`
- `refund.rejected`
- `insurance.updated`
- `claim.created`
- `claim.updated`
- `report.available`
- `report.failed`
- `shipment.purchased`
- `shipment.delivered`

Full, current list: https://docs.easypost.com/docs/webhooks

## Verifying the HMAC signature — use the SDK helper

EasyPost sends `X-Hmac-Signature` on every signed webhook. The SDK ships a `validateWebhook` helper that handles HMAC-SHA256 verification with timing-safe comparison:

```js
import express from 'express';
import EasyPostClient from '@easypost/api';

const client = new EasyPostClient(process.env.EASYPOST_API_KEY);
const app = express();

app.post(
  '/webhooks/easypost',
  // CRITICAL: raw body — do NOT use express.json() first
  express.raw({ type: 'application/json' }),
  (req, res) => {
    try {
      const event = client.Utils.validateWebhook(
        req.body,                       // Buffer of raw bytes
        req.headers,                    // all request headers
        process.env.EASYPOST_WEBHOOK_SECRET
      );

      // Event is parsed and verified — safe to use
      res.status(200).end();
      setImmediate(() => handleEvent(event).catch(console.error));
    } catch (err) {
      // SignatureVerificationError
      console.warn('Webhook rejected:', err.message);
      res.status(401).end('bad signature');
    }
  }
);
```

`client.Utils.validateWebhook` returns the parsed event body on success and throws `SignatureVerificationError` on mismatch.

## Manual verification (if you need portability)

What the SDK's `validateWebhook` actually does, for reimplementing in another language or auditing. Verified against `src/utils/util.js` in SDK v8.8:

1. Read the `X-Hmac-Signature` header — it **is** prefixed with `hmac-sha256-hex=`.
2. Normalize the webhook secret with Unicode NFKD, UTF-8 encode.
3. **Apply a JSON weight-fixup to the body before hashing:** replace `"weight": <integer>` with `"weight": <integer>.0`. This is because EasyPost's server-side body represents integral weights as floats (`5.0` not `5`), but some HTTP clients normalize them back to integers. Without this fix, the HMAC won't match. From the SDK source:

   ```js
   const correctedBody = Buffer.from(eventBody)
     .toString('utf8')
     .replace(/("weight":\s*)(\d+)(\s*)(?=,|\})/g, '$1$2.0');
   ```

4. HMAC-SHA256 the corrected body with the normalized secret → hex digest.
5. Prepend `hmac-sha256-hex=` to form the candidate string.
6. Timing-safe-compare candidate vs. the received header (both as UTF-8 buffers).

Minimal Node reimplementation (equivalent to what `client.Utils.validateWebhook` does):

```js
import crypto from 'node:crypto';

function verifyWebhook(rawBody, headers, secret) {
  const received = headers['x-hmac-signature'] ?? headers['X-Hmac-Signature'];
  if (!received) throw new Error('missing signature header');

  const encodedSecret = Buffer.from(secret.normalize('NFKD'), 'utf8');
  const corrected = Buffer.from(rawBody)
    .toString('utf8')
    .replace(/("weight":\s*)(\d+)(\s*)(?=,|\})/g, '$1$2.0');

  const digest = `hmac-sha256-hex=${crypto
    .createHmac('sha256', encodedSecret)
    .update(corrected, 'utf8')
    .digest('hex')}`;

  const a = Buffer.from(received, 'utf8');
  const b = Buffer.from(digest, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error('signature mismatch');
  }
  return JSON.parse(corrected);
}
```

**Why the raw body:** any re-serialization (whitespace, key order) breaks the HMAC.

**Why the weight fixup:** integer → float round-trip mismatch between client libs and EasyPost's server. If you skip this, webhooks with integer `weight` values will fail verification for reasons that look like a bad secret.

**Why `timingSafeEqual`:** naive `===` is vulnerable to timing attacks.

## Always 200 quickly, do work async

Webhook handlers must return within ~5s or EasyPost considers the delivery failed and retries (with backoff). Do the minimum synchronously:

1. Verify signature.
2. Enqueue the event (database row, SQS, BullMQ, whatever).
3. Return 200.

A worker processes the queue.

## Idempotency

EasyPost may retry failed deliveries. You'll see the same `event.id` multiple times. Make handlers idempotent:

```js
async function handle(event) {
  const upsert = await db.events.upsert({
    where: { id: event.id },
    create: { id: event.id, type: event.description, status: 'pending' },
    update: {},  // no-op if already present
  });
  if (upsert.status === 'completed') return;   // already processed

  await processEvent(event);
  await db.events.update({
    where: { id: event.id },
    data: { status: 'completed' },
  });
}
```

## Retries and payloads

Each webhook delivery attempt is a **Payload**. EasyPost records the attempt — status, headers, body, timing — and retries up to ~10 times with exponential backoff over several hours.

View payloads for an event:

```js
const payloads = await client.makeApiCall(
  'GET',
  `/events/${eventId}/payloads`
);
```

If your endpoint is broken for a day, you can fix it, then replay (currently a manual dashboard action; no API). Design for at-least-once delivery.

## Testing webhooks locally

Options:

- **ngrok / cloudflared** to tunnel to your localhost
- EasyPost's dashboard → Webhooks → "Send Test" button
- Manually construct a signed POST using your secret (for unit tests)

Synthetic test event:

```js
import crypto from 'node:crypto';

const body = JSON.stringify({
  id: 'evt_test_1',
  description: 'tracker.updated',
  mode: 'test',
  result: { /* ... */ },
});
// Build the header value EasyPost would send — note the `hmac-sha256-hex=` prefix
const sig = 'hmac-sha256-hex=' + crypto
  .createHmac('sha256', process.env.EASYPOST_WEBHOOK_SECRET.normalize('NFKD'))
  .update(body)
  .digest('hex');

await fetch('http://localhost:3000/webhooks/easypost', {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-hmac-signature': sig,
  },
  body,
});
```

## Events API

You can also fetch events directly instead of receiving webhooks (useful as a catch-up mechanism after downtime):

```js
const page = await client.Event.all({ page_size: 50 });
const event = await client.Event.retrieve(eventId);
```

Events persist for a limited time — use webhooks as the primary transport.

## Update and delete webhooks

```js
await client.Webhook.update(webhookId, {
  webhook_secret: 'rotated-secret',
  custom_headers: [{ key: 'X-App-Env', value: 'staging' }],
});

await client.Webhook.delete(webhookId);
```

## See also

- `references/utils.md` — `validateWebhook` helper
- `references/tracking.md` — tracker events in particular
- `references/errors-and-retries.md` — at-least-once patterns on your side
- `scripts/webhook-handler.mjs` — runnable Express example
