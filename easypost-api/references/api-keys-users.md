# API keys, users, child accounts, and billing

EasyPost has a hierarchical user model — a parent account can have child users and referral customers (white-label sub-accounts). Each has its own API keys, scoped carrier accounts, and billing.

## Your own user

```js
// Retrieve the current authenticated user
const me = await client.User.retrieveMe();

// Or a specific user by id
const user = await client.User.retrieve(userId);
```

(The SDK has a dedicated `retrieveMe()` method for the authenticated user — verified against `src/services/user_service.js`.)

Update:

```js
await client.User.update(userId, {
  name: 'New Name',
  phone_number: '555-0100',
  recharge_threshold: 50.00,    // auto-top-up threshold for wallet
  // To change email or password:
  // email: 'new@example.com',
  // password: 'new-password',
  // current_password: 'old-password',  // required for email/password
});
```

## API keys

Each user has test and production keys.

```js
// List all your API keys (plain array, not paginated)
const keys = await client.ApiKey.all();
for (const key of keys) {
  console.log(key.id, key.mode, key.active, key.created_at);
  // key.key is masked — you can't recover the full value here
}

// API keys for a specific child/referral user
const childKeys = await client.ApiKey.retrieveApiKeysForUser(childUserId);
```

### Creating a new key

```js
const newKey = await client.ApiKey.create('test');       // or 'production'
// newKey.key is the ONLY time you see the full key — store it immediately
```

The first arg is the mode string (`'test'` or `'production'`).

### Enable / disable / delete

```js
await client.ApiKey.disable(keyId);
await client.ApiKey.enable(keyId);
await client.ApiKey.delete(keyId);
```

(Verified methods on `client.ApiKey`: `all`, `create(mode)`, `enable(id)`, `disable(id)`, `delete(id)`, `retrieveApiKeysForUser(id)`.)

Rotate periodically. Disable old keys before you delete them to verify nothing breaks.

## Child users

Child users are sub-accounts under your parent account. They have their own keys, carrier accounts, and shipments.

```js
// Create a child user — User.create creates a user under the authenticated parent
const child = await client.User.create({
  name: 'Child Account One',
});

// List children (paginated — has getNextPage)
let page = await client.User.allChildren({ page_size: 50 });
while (page.has_more) page = await client.User.getNextPage(page);

// Delete
await client.User.delete(childId);
```

(SDK methods verified against `src/services/user_service.js`: `User.create(params)`, `User.allChildren(params)`, `User.getNextPage(children, pageSize?)`, `User.delete(id)`.)

## Referral customers (white-label)

If you're a platform reselling EasyPost-powered shipping, referral customers are your merchants.

The SDK exposes this as `client.ReferralCustomer` (mapping to the `/referral_customers` REST endpoint). Verified against `src/easypost.js` in the v8.8 SDK.

```js
const merchant = await client.ReferralCustomer.create({
  name: 'My Merchant Co',
  email: 'merchant@example.com',
  phone_number: '555-0100',
});
// merchant.id is the user_id; use it for ownership scoping
```

**Referral customers are immutable after creation** except via dedicated update methods:

### Update email

```js
await client.ReferralCustomer.updateEmail(referralUserId, 'new-email@example.com');
```

### Add a credit card

Two variants. Raw card (discouraged — involves handling PAN yourself):

```js
await client.ReferralCustomer.addCreditCard(
  referralApiKey,   // referral's own API key
  '4242424242424242',
  12,               // exp month
  2030,             // exp year
  '123',            // cvc
  'primary'         // priority
);
```

From a Stripe PaymentMethod (preferred — card data never touches your server):

```js
await client.ReferralCustomer.addCreditCardFromStripe(
  referralApiKey,
  'pm_1234567890',   // Stripe PaymentMethod ID
  'primary'
);
```

### Add a bank account (Stripe Financial Connections)

```js
await client.ReferralCustomer.addBankAccountFromStripe(
  referralApiKey,
  'fc_1234567890',   // Stripe Financial Connections ID
  mandateData,
  'primary'
);
```

### Refunds for referrals (beta)

Refund capabilities live on the **beta** service, not the stable one:

```js
await client.BetaReferralCustomer.refundByAmount(amount);
await client.BetaReferralCustomer.refundByPaymentLog(paymentLogId);
```

Other `client.BetaReferralCustomer` methods: `addPaymentMethod`, `createCreditCardClientSecret`, `createBankAccountClientSecret`. Being beta, these may change — check the CHANGELOG.

## Billing (production-only)

Payment method management is only available with a production API key.

### Get a Stripe client secret to collect a card

```js
const { client_secret } = await client.makeApiCall('POST', '/beta/setup_intents');
// Use Stripe.js or Stripe mobile SDK with this to collect card details
```

### Store the payment method on EasyPost

```js
await client.makeApiCall('POST', '/credit_cards', {
  body: {
    payment_method_id: 'pm_stripe_...',
    priority: 'primary', // or 'secondary'
  },
});
```

Or for bank accounts:

```js
await client.makeApiCall('POST', '/bank_accounts', {
  body: { payment_method_id: '...', priority: 'primary' },
});
```

### List payment methods

```js
const methods = await client.makeApiCall('GET', '/payment_methods');
// returns { credit_cards: [...], bank_accounts: [...] }
```

Each method has `id`, `type`, `last4`, `brand`, `exp_month`, `exp_year`, `priority`, `created_at`.

### Recharge the wallet

Wallet carriers require a balance. Charge a stored payment method:

```js
await client.makeApiCall('POST', `/credit_cards/${ccId}/charges`, {
  body: { amount: '100.00', currency: 'USD' },
});
// or: POST /bank_accounts/:id/charges
```

Or set `recharge_threshold` on the user to auto-top-up when balance falls below a value.

### Delete a payment method

```js
await client.makeApiCall('DELETE', `/credit_cards/${ccId}`);
// You can't delete the primary without first promoting another to primary
```

## Brand customization

Customize the EasyPost-hosted tracking page:

```js
await client.User.updateBrand(userId, {
  color: '#3b82f6',
  background_color: '#ffffff',
  logo: '<base64 PNG>',
  logo_href: 'https://yourapp.com',
  ad: '<base64 PNG for bottom banner>',
  ad_href: 'https://yourapp.com/promo',
  theme: 'theme1',  // or 'theme2'
});
```

(SDK method: `client.User.updateBrand(id, params)`.)

The `public_url` on each tracker will use these colors/logos.

## Customer portal (self-serve session)

```js
const portal = await client.CustomerPortal.createAccountLink({
  session_type: 'account_management',   // or 'account_onboarding'
  user_id: merchant.id,
  refresh_url: 'https://yourapp.com/reopen',
  return_url: 'https://yourapp.com/back',
});
// Redirect the user to the returned URL
```

(SDK method: `client.CustomerPortal.createAccountLink(params)`.)

## Embeddable dashboard components

For SaaS platforms integrating EasyPost dashboards inline:

```js
const session = await client.Embeddable.createSession({
  user_id: 'user_...',
  origin_host: 'yourapp.com',  // just the domain, no protocol
});
// session.session_id is valid for 5 minutes
// On your frontend, load https://embed.easypost.com/embeddables/1.0/client.js
// and call window.EasyPostEmbeddables.init({ fetchSessionId: () => sessionId })
```

(SDK method: `client.Embeddable.createSession(params)`.)

## Child account scoping

When you're building a multi-tenant system, be careful to:

- Use the child's API key for their shipments (so rates reflect their carrier accounts)
- Or use `carrier_accounts: [ca_...]` on the parent key to scope rates

`include_children: true` on reports aggregates across all children — useful for parent-level accounting.

## See also

- `references/carrier-accounts.md` — scoping rates to an account
- `references/reports.md` — `include_children` flag
- `references/testing.md` — test vs. production keys
- `references/patterns.md` — multi-tenant scoping pattern
