/**
 * Bulk-purchase labels via Batch. Creates shipments, adds them to a batch,
 * buys the batch, waits for state changes, then generates a combined label.
 *
 * In production, listen for batch.* webhooks instead of polling.
 *
 * Run with:
 *   EASYPOST_API_KEY=test_... node scripts/batch-buy.mjs
 */

import EasyPostClient from '@easypost/api';

const client = new EasyPostClient(process.env.EASYPOST_API_KEY);

const FROM = {
  name: 'Warehouse',
  street1: '417 Montgomery Street',
  city: 'San Francisco',
  state: 'CA',
  zip: '94104',
  country: 'US',
  phone: '415-555-0100',
};

const DESTINATIONS = [
  { name: 'Customer A', street1: '179 N Harbor Dr', city: 'Redondo Beach', state: 'CA', zip: '90277', country: 'US', phone: '310-555-0001' },
  { name: 'Customer B', street1: '1 Market St', city: 'San Francisco', state: 'CA', zip: '94105', country: 'US', phone: '415-555-0002' },
  { name: 'Customer C', street1: '500 Broadway', city: 'New York', state: 'NY', zip: '10012', country: 'US', phone: '212-555-0003' },
];

async function main() {
  // 1. Create shipments individually
  const shipmentIds = [];
  for (const to of DESTINATIONS) {
    const sh = await client.Shipment.create({
      from_address: FROM,
      to_address: to,
      parcel: { length: 10, width: 8, height: 4, weight: 15 },
    });
    shipmentIds.push(sh.id);
    console.log('Created', sh.id);
  }

  // 2. Create a batch referencing them
  const batch = await client.Batch.create({
    shipments: shipmentIds.map((id) => ({ id })),
    reference: `demo-${Date.now()}`,
  });
  console.log('Batch:', batch.id, 'state=', batch.state);

  // 3. Trigger the async buy
  await client.Batch.buy(batch.id);

  // 4. Poll until purchased (in production: use batch.purchased webhook)
  let current = batch;
  while (current.state !== 'purchased' && current.state !== 'purchase_failed') {
    await new Promise((r) => setTimeout(r, 3000));
    current = await client.Batch.retrieve(batch.id);
    console.log('state=', current.state);
  }

  if (current.state !== 'purchased') {
    console.error('Batch failed. Shipment-level errors:');
    for (const sh of current.shipments ?? []) {
      if (sh.batch_status?.includes('failed')) {
        console.error(`  ${sh.id}: ${sh.batch_message ?? 'unknown'}`);
      }
    }
    return;
  }

  // 5. Generate a combined label — second arg is the format string
  await client.Batch.generateLabel(batch.id, 'PDF');

  while (!current.label_url) {
    await new Promise((r) => setTimeout(r, 2000));
    current = await client.Batch.retrieve(batch.id);
    console.log('state=', current.state);
  }

  console.log('Combined label URL:', current.label_url);

  // 6. Optional: scan form for end-of-day manifesting
  await client.Batch.createScanForm(batch.id);
  while (!current.scan_form) {
    await new Promise((r) => setTimeout(r, 2000));
    current = await client.Batch.retrieve(batch.id);
  }
  console.log('Scan form URL:', current.scan_form.form_url);
}

main().catch((err) => {
  console.error('Error:', err.message);
  if (err.errors) for (const e of err.errors) console.error(`  ${e.field}: ${e.message}`);
  process.exit(1);
});
