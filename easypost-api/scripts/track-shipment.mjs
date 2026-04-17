/**
 * Create a tracker for a carrier tracking code.
 * Use test tracking codes (EZ1000000001..EZ7000000007) in test mode to simulate statuses.
 *
 * Run with:
 *   EASYPOST_API_KEY=test_... node scripts/track-shipment.mjs EZ4000000004
 */

import EasyPostClient from '@easypost/api';

const client = new EasyPostClient(process.env.EASYPOST_API_KEY);

const trackingCode = process.argv[2] ?? 'EZ2000000002'; // default: in_transit
const carrier = process.argv[3] ?? 'USPS';

async function main() {
  const tracker = await client.Tracker.create({
    tracking_code: trackingCode,
    carrier,
  });

  console.log(`Status: ${tracker.status}`);
  console.log(`Carrier: ${tracker.carrier}`);
  console.log(`ETA: ${tracker.est_delivery_date ?? 'unknown'}`);
  console.log(`Public URL: ${tracker.public_url}`);

  console.log('\nHistory:');
  for (const d of tracker.tracking_details ?? []) {
    const loc = d.tracking_location
      ? `${d.tracking_location.city ?? ''}, ${d.tracking_location.state ?? ''}`.trim()
      : '';
    console.log(`  ${d.datetime}  ${d.status.padEnd(20)}  ${d.message}${loc ? ' — ' + loc : ''}`);
  }

  // To bulk-retrieve multiple existing trackers:
  //   const batch = await client.Tracker.retrieveBatch({
  //     tracking_codes: ['EZ...A', 'EZ...B'],
  //   });

  // In production: subscribe to tracker.updated webhooks, don't poll.
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
