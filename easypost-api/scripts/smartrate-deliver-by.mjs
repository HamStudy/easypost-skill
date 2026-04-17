/**
 * Pick the cheapest rate that will deliver by a target day threshold at the 85th percentile.
 * Demonstrates SmartRate usage and the Utils helper.
 *
 * Run with:
 *   EASYPOST_API_KEY=test_... node scripts/smartrate-deliver-by.mjs
 */

import EasyPostClient from '@easypost/api';

const client = new EasyPostClient(process.env.EASYPOST_API_KEY);

async function main() {
  const shipment = await client.Shipment.create({
    from_address: {
      name: 'Warehouse',
      street1: '417 Montgomery Street',
      city: 'San Francisco',
      state: 'CA',
      zip: '94104',
      country: 'US',
      phone: '415-555-0100',
    },
    to_address: {
      name: 'Customer',
      street1: '1 Market St',
      city: 'New York',
      state: 'NY',
      zip: '10001',
      country: 'US',
      phone: '212-555-0001',
    },
    parcel: { length: 10, width: 8, height: 4, weight: 15 },
  });

  // Option 1: SDK helper on Shipment — cheapest meeting day threshold at p85
  const maxTransitDays = 3;
  const chosen = await client.Shipment.lowestSmartRate(
    shipment.id,
    maxTransitDays,
    'percentile_85'
  );
  console.log(`Chosen: ${chosen.carrier} ${chosen.service} @ $${chosen.rate}`);

  // Option 2: fetch all SmartRates and use Utils helper
  const allSmartRates = await client.Shipment.getSmartRates(shipment.id);
  console.log('\nAll SmartRates:');
  for (const r of allSmartRates) {
    const p = r.time_in_transit;
    console.log(
      `  ${r.carrier} ${r.service.padEnd(20)} $${String(r.rate).padStart(6)}   ` +
        `p50=${p.percentile_50}d  p85=${p.percentile_85}d  p95=${p.percentile_95}d`
    );
  }

  const viaUtils = client.Utils.getLowestSmartRate(allSmartRates, maxTransitDays, 'percentile_85');
  console.log(`\nVia Utils.getLowestSmartRate: ${viaUtils.carrier} ${viaUtils.service}`);

  // Buy the chosen rate
  const bought = await client.Shipment.buy(shipment.id, chosen);
  console.log('\nPurchased. Tracking:', bought.tracking_code);
}

main().catch((err) => {
  console.error('Error:', err.message);
  if (err.errors) for (const e of err.errors) console.error(`  ${e.field}: ${e.message}`);
  process.exit(1);
});
