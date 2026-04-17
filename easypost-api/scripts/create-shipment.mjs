/**
 * Minimal end-to-end: create a shipment, buy the lowest rate, save the label.
 *
 * Run with:
 *   EASYPOST_API_KEY=test_... node scripts/create-shipment.mjs
 */

import EasyPostClient from '@easypost/api';
import { writeFile, mkdir } from 'node:fs/promises';

const client = new EasyPostClient(process.env.EASYPOST_API_KEY);

async function main() {
  // 1. Create the shipment (rates are returned automatically)
  const shipment = await client.Shipment.create({
    from_address: {
      name: 'Warehouse',
      company: 'Acme Corp',
      street1: '417 Montgomery Street',
      city: 'San Francisco',
      state: 'CA',
      zip: '94104',
      country: 'US',
      phone: '415-555-0100',
    },
    to_address: {
      name: 'Dr. Steve Brule',
      street1: '179 N Harbor Dr',
      city: 'Redondo Beach',
      state: 'CA',
      zip: '90277',
      country: 'US',
      phone: '310-808-5243',
    },
    parcel: {
      length: 10,
      width: 8,
      height: 4,
      weight: 15, // ounces
    },
    options: {
      label_format: 'PDF',
    },
  });

  // 2. Surface any carrier rating failures — the #1 debugging signal
  if (shipment.messages?.length) {
    console.warn('Some carriers failed to rate:');
    for (const m of shipment.messages) {
      console.warn(`  [${m.carrier}] ${m.type}: ${m.message}`);
    }
  }

  // 3. Pick the cheapest rate across all returned carriers
  const cheapest = shipment.lowestRate();
  console.log(`Cheapest: ${cheapest.carrier} ${cheapest.service} @ $${cheapest.rate}`);

  // 4. Buy it. Pass the Rate object directly (or a rate ID string).
  //    Third arg is optional insurance (USD string); fourth is end_shipper_id.
  const bought = await client.Shipment.buy(shipment.id, cheapest);

  console.log('Purchased:');
  console.log('  tracking_code:', bought.tracking_code);
  console.log('  label_url:', bought.postage_label.label_url);

  // 5. Download the label immediately — URL is short-lived
  await mkdir('labels', { recursive: true });
  const res = await fetch(bought.postage_label.label_url);
  await writeFile(`labels/${bought.tracking_code}.pdf`, Buffer.from(await res.arrayBuffer()));
  console.log(`Label saved to labels/${bought.tracking_code}.pdf`);
}

main().catch((err) => {
  console.error('Error:', err.message);
  if (err.errors) for (const e of err.errors) console.error(`  ${e.field}: ${e.message}`);
  process.exit(1);
});
