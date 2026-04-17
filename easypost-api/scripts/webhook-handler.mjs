/**
 * Express webhook endpoint for EasyPost events, using client.Utils.validateWebhook
 * for HMAC signature verification.
 *
 * Requires:
 *   - EASYPOST_API_KEY in env
 *   - EASYPOST_WEBHOOK_SECRET set to the same secret passed to Webhook.create
 *   - The raw body (don't JSON.parse before verifying!)
 *
 * Run with:
 *   npm install express @easypost/api
 *   EASYPOST_API_KEY=... EASYPOST_WEBHOOK_SECRET=... node scripts/webhook-handler.mjs
 */

import express from 'express';
import EasyPostClient from '@easypost/api';

const client = new EasyPostClient(process.env.EASYPOST_API_KEY);
const SECRET = process.env.EASYPOST_WEBHOOK_SECRET;
if (!SECRET) throw new Error('EASYPOST_WEBHOOK_SECRET is required');

const app = express();

// Simple in-memory dedupe so we don't process the same event twice
// (in production: put this in a database — see references/patterns.md)
const processedEventIds = new Set();

app.post(
  '/webhooks/easypost',
  // Raw body is REQUIRED for HMAC to match. Don't use express.json() here.
  express.raw({ type: 'application/json', limit: '1mb' }),
  (req, res) => {
    let event;
    try {
      // SDK helper: verifies HMAC with timing-safe compare, returns parsed event
      event = client.Utils.validateWebhook(req.body, req.headers, SECRET);
    } catch (err) {
      console.warn('Webhook rejected:', err.message);
      return res.status(401).end('bad signature');
    }

    // Dedupe — EasyPost may retry
    if (processedEventIds.has(event.id)) {
      return res.status(200).end('duplicate');
    }
    processedEventIds.add(event.id);

    // ACK immediately, process async
    res.status(200).end('ok');
    setImmediate(() => handleEvent(event).catch(console.error));
  }
);

async function handleEvent(event) {
  const { id, description, result } = event;
  console.log(`[${id}] ${description}`);

  switch (description) {
    case 'tracker.updated':
    case 'tracker.created':
      await onTrackerEvent(result);
      break;
    case 'batch.purchased':
      console.log(`Batch ${result.id} fully purchased`);
      break;
    case 'batch.labels_generated':
      console.log(`Batch ${result.id} combined label: ${result.label_url}`);
      break;
    case 'refund.successful':
      console.log(`Refund for ${result.tracking_code} succeeded`);
      break;
    case 'claim.updated':
      console.log(`Claim ${result.id} status: ${result.status}`);
      break;
    case 'report.available':
      console.log(`Report ${result.id} ready: ${result.url}`);
      break;
    default:
      console.log('(unhandled event)');
  }
}

async function onTrackerEvent(tracker) {
  console.log(`  tracking_code: ${tracker.tracking_code}`);
  console.log(`  status: ${tracker.status}`);
  // In a real app: update DB, trigger notifications, etc. Make it idempotent.
}

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => {
  console.log(`EasyPost webhook listener on :${PORT}/webhooks/easypost`);
});
