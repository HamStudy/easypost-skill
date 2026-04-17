/**
 * Schedule a carrier pickup for a purchased shipment.
 *
 * Note: client.Pickup.buy uses positional args (id, carrier, service), NOT an object.
 *
 * Run with:
 *   EASYPOST_API_KEY=test_... node scripts/schedule-pickup.mjs shp_...
 */

import EasyPostClient from '@easypost/api';

const client = new EasyPostClient(process.env.EASYPOST_API_KEY);

const shipmentId = process.argv[2];
if (!shipmentId) {
  console.error('Usage: node scripts/schedule-pickup.mjs <shipment_id>');
  process.exit(1);
}

async function main() {
  // 1. Sanity-check the shipment is actually purchased
  const shipment = await client.Shipment.retrieve(shipmentId);
  if (!shipment.postage_label?.label_url) {
    throw new Error(`Shipment ${shipmentId} is not purchased yet`);
  }

  // 2. Create a pickup request — returns available pickup_rates
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const windowStart = new Date(tomorrow);
  windowStart.setHours(10, 0, 0, 0);
  const windowEnd = new Date(tomorrow);
  windowEnd.setHours(17, 0, 0, 0);

  const pickup = await client.Pickup.create({
    address: shipment.from_address,
    shipment: { id: shipment.id },
    min_datetime: windowStart.toISOString(),
    max_datetime: windowEnd.toISOString(),
    instructions: 'Package is ready at loading dock; ring buzzer #2',
    is_account_address: false,
    reference: `pickup-${shipment.id}`,
  });

  if (!pickup.pickup_rates?.length) {
    console.log('No pickup rates available for this shipment/address');
    console.log('(USPS pickups are free; other carriers may require account pickup privileges.)');
    return;
  }

  console.log('Available pickup options:');
  for (const r of pickup.pickup_rates) {
    console.log(`  ${r.carrier} ${r.service}: $${r.rate}`);
  }

  // 3. Buy the cheapest pickup rate
  const cheapest = [...pickup.pickup_rates].sort(
    (a, b) => parseFloat(a.rate) - parseFloat(b.rate)
  )[0];

  // IMPORTANT: Pickup.buy uses positional args (pickupId, carrier, service)
  const bought = await client.Pickup.buy(pickup.id, cheapest.carrier, cheapest.service);

  console.log('\nPickup scheduled:');
  console.log('  id:', bought.id);
  console.log('  status:', bought.status);
  console.log('  confirmation:', bought.confirmation);
  console.log('  between:', bought.min_datetime, '←→', bought.max_datetime);

  // To cancel later:
  //   await client.Pickup.cancel(bought.id);
}

main().catch((err) => {
  console.error('Error:', err.message);
  if (err.errors) for (const e of err.errors) console.error(`  ${e.field}: ${e.message}`);
  process.exit(1);
});
