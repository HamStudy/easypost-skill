/**
 * Verify an address using EasyPost. Demonstrates both soft and strict verification.
 *
 * Run with:
 *   EASYPOST_API_KEY=test_... node scripts/verify-address.mjs
 */

import EasyPostClient from '@easypost/api';

const client = new EasyPostClient(process.env.EASYPOST_API_KEY);

const candidate = {
  name: 'Test User',
  street1: '417 Montgomery Street',
  city: 'San Francisco',
  state: 'CA',
  zip: '94104',
  country: 'US',
};

// Option A: soft verify — returns verification details, doesn't throw
async function softVerify() {
  const addr = await client.Address.create({
    ...candidate,
    verify: ['delivery'],
  });

  const { delivery, zip4 } = addr.verifications ?? {};
  console.log('delivery success?', delivery?.success);
  console.log('zip4 success?', zip4?.success);
  for (const e of delivery?.errors ?? []) {
    console.warn(`  ${e.code ?? ''} ${e.field}: ${e.message}`);
    if (e.suggestion) console.warn(`    suggestion: ${e.suggestion}`);
  }
  return addr;
}

// Option B: strict verify — throws if the address can't be verified
async function strictVerify() {
  try {
    const addr = await client.Address.createAndVerify(candidate);
    console.log('Verified OK:', addr.id);
    return addr;
  } catch (err) {
    console.error('Verification failed:', err.message);
    for (const e of err.errors ?? []) {
      console.error(`  ${e.field}: ${e.message}`);
    }
  }
}

async function main() {
  console.log('\n--- Soft verify ---');
  await softVerify();
  console.log('\n--- Strict verify ---');
  await strictVerify();
}

main().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
