/**
 * International shipment with customs info, tax identifier, and DDP incoterm.
 * US → UK example.
 *
 * Run with:
 *   EASYPOST_API_KEY=test_... node scripts/international-shipment.mjs
 */

import EasyPostClient from '@easypost/api';

const client = new EasyPostClient(process.env.EASYPOST_API_KEY);

async function main() {
  const shipment = await client.Shipment.create({
    from_address: {
      name: 'Acme Corp Fulfillment',
      company: 'Acme Corp',
      street1: '417 Montgomery Street',
      city: 'San Francisco',
      state: 'CA',
      zip: '94104',
      country: 'US',
      phone: '415-555-0100',
      email: 'fulfillment@acme.example',
    },
    to_address: {
      name: 'Priya Patel',
      street1: '10 Downing Street',
      city: 'London',
      zip: 'SW1A 2AA',
      country: 'GB',
      phone: '+442079460958',
      email: 'priya@example.co.uk',
    },
    parcel: {
      length: 10,
      width: 8,
      height: 4,
      weight: 24, // ounces
    },
    customs_info: {
      eel_pfc: 'NOEEI 30.37(a)',
      contents_type: 'merchandise',
      customs_certify: true,
      customs_signer: 'Alex Smith',
      non_delivery_option: 'return',
      restriction_type: 'none',
      customs_items: [
        {
          description: 'Wireless Bluetooth speaker, 5W, plastic body',
          quantity: 1,
          value: 49.95,
          weight: 15,
          hs_tariff_number: '851822',
          origin_country: 'CN',
        },
      ],
    },
    tax_identifiers: [
      { tax_id: 'GB123456789', tax_id_type: 'GBVAT', issuing_country: 'GB' },
    ],
    options: {
      incoterm: 'DDP',
      label_format: 'PDF',
    },
  });

  if (shipment.messages?.length) {
    console.warn('Rate errors:');
    for (const m of shipment.messages) {
      console.warn(`  [${m.carrier}] ${m.type}: ${m.message}`);
    }
  }

  console.log('Rates:');
  for (const r of shipment.rates) {
    console.log(`  ${r.carrier} ${r.service}: $${r.rate}`);
  }

  const chosen = shipment.lowestRate(['USPS', 'FedEx', 'UPS', 'DhlExpress']);
  console.log(`\nBuying: ${chosen.carrier} ${chosen.service} @ $${chosen.rate}`);

  const bought = await client.Shipment.buy(shipment.id, chosen);
  console.log('tracking_code:', bought.tracking_code);
  console.log('label_url:', bought.postage_label.label_url);

  if (bought.forms?.length) {
    for (const f of bought.forms) {
      console.log(`Form: ${f.form_type} → ${f.form_url}`);
      console.log(`  submitted_electronically: ${f.submitted_electronically}`);
    }
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  if (err.errors) for (const e of err.errors) console.error(`  ${e.field}: ${e.message}`);
  process.exit(1);
});
