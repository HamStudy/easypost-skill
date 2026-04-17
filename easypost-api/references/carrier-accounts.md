# Carrier accounts

A **CarrierAccount** tells EasyPost which carriers to rate against and with what credentials. There are two models:

- **Wallet** — EasyPost-managed. You pay through your EasyPost wallet. Fast setup, negotiated rates through EasyPost.
- **BYOCA** (Bring Your Own Carrier Account) — you have a contract directly with the carrier. Your negotiated contract rates apply.

## Wallet vs. BYOCA decision

| Question | Wallet | BYOCA |
|---|---|---|
| Just starting out | ✅ | |
| Low volume (<$10k/mo postage) | ✅ | |
| Have negotiated carrier rates | | ✅ |
| Don't want to manage carrier contracts | ✅ | |
| Need specific carrier features (SmartPost hub_id, FedEx freight) | | ✅ |
| Simplest billing | ✅ | |

Many teams use both: USPS Wallet + UPS/FedEx BYOCA.

## Listing carrier accounts

```js
const accounts = await client.CarrierAccount.all();
for (const ca of accounts) {
  console.log(ca.id, ca.type, ca.description, ca.readable);
}
```

Each `CarrierAccount` has:

| Field | Purpose |
|---|---|
| `id` | `ca_...` — pass in `carrier_accounts` on shipment create |
| `type` | e.g., `UspsAccount`, `UpsAccount`, `FedexAccount`, `DhlExpressAccount`, `DhlEcommerceAccount`, `EpostGlobalAccount` |
| `description` | Human note ("UPS main account") |
| `reference` | Your internal ID |
| `readable` | Pretty carrier name ("UPS", "FedEx") |
| `clone` | `true` if this is a reseller clone |
| `billing_type` | `wallet`, `byoca`, `partner` |
| `credentials` | Current production credentials (partially masked) |
| `test_credentials` | Test-mode credentials |
| `logo` | Carrier logo URL |

## Create (BYOCA)

**Requires a production API key.** Carrier account management is not available in test mode.

```js
const account = await client.CarrierAccount.create({
  type: 'UpsAccount',
  description: 'UPS main',
  reference: 'ups-main',
  credentials: {
    account_number: '1234567',
  },
  test_credentials: {
    // optional: sandbox creds
  },
});
```

Each carrier type has different required credential keys. Get the schema from `CarrierType`:

```js
const types = await client.CarrierType.all();
const ups = types.find((t) => t.type === 'UpsAccount');
console.log(ups.fields);
// {
//   credentials: {
//     account_number: { visibility: 'visible', label: 'UPS Account Number' },
//     ...
//   },
//   test_credentials: { ... }
// }
```

`visibility` can be:

- `visible` — normal text input
- `password` — sensitive, treat as secret
- `readonly` — echoed back, not user-set
- `invisible` — set internally by EasyPost

## OAuth carriers

Some carriers (notably UPS as of the 2024+ REST migration) use OAuth. The create flow returns a redirect URL; the user authorizes at the carrier site; you get a callback with the authenticated account info. The `auto_link` and `custom_workflow` fields on `CarrierType` indicate this.

### FedEx MFA (as of March 2026)

All new FedEx BYOCAs must use the Multi-Factor Authentication REST flow. The `FedExRegistration` service handles it:

```js
const reg = await client.FedExRegistration.create({
  /* MFA params — see the EasyPost MFA support article */
});
// Follow the returned URL to complete registration
```

See the EasyPost support doc "FedEx Multi-Factor Authentication" for the current flow.

## Update

```js
await client.CarrierAccount.update(accountId, {
  description: 'Updated note',
  credentials: { account_number: 'new-number' },
});
```

## Delete

```js
await client.CarrierAccount.delete(accountId);
```

## Auto-linkable carriers

Some carriers (USPS Wallet in particular) can be enabled without credentials — they're "auto-linked" to your EasyPost account. Use the dashboard's "Enable" button or call `CarrierAccount.create` with no credentials:

```js
await client.CarrierAccount.create({ type: 'UspsAccount' });
```

## Scoping rates to specific accounts

By default, every enabled carrier account rates every shipment. To limit:

```js
await client.Shipment.create({
  /* addresses, parcel */
  carrier_accounts: ['ca_abc123', 'ca_def456'],
});
```

Common use cases:

- **Multi-tenant platforms** — each tenant has their own BYOCA; you scope rates to theirs.
- **Testing a new account** — scope to just that one to see its rates in isolation.
- **Cost control** — don't rate against carriers whose rates you never pick.

## Carrier metadata (discovery)

To introspect what a carrier supports (service levels, predefined packages, shipment options, features) programmatically.

**Important:** `CarrierMetadata.retrieve` uses **positional array arguments**, not an object:

```js
const meta = await client.CarrierMetadata.retrieve(
  ['usps', 'ups', 'fedex'],                       // carriers (array)
  ['service_levels', 'predefined_packages']        // types (array, optional)
);

for (const carrier of meta.carriers) {
  console.log(carrier.name);
  for (const svc of carrier.service_levels ?? []) {
    console.log(' ', svc.carrier_specific_name ?? svc.name);
  }
}
```

Valid `types` values: `service_levels`, `predefined_packages`, `supported_features`, `shipment_options`.

Great for building admin UIs ("pick a service level") without hardcoding per-carrier.

## Gotchas

- **Test vs. production.** Carrier accounts can't be created with a test key. Use production, swap in your creds, then use test API keys for shipment creation.
- **Duplicate accounts.** Creating a new account for a carrier you already have doesn't error out — you just end up with two. Use `reference` to distinguish and clean up with `delete`.
- **Credential rotation.** When you rotate a carrier-side credential, update the EasyPost account via `update`. If you forget, you'll see rating errors that look like carrier outages.
- **BYOCA rates may take a few minutes** to reflect new contracts after the carrier updates pricing.
- **CarrierMetadata.retrieve** signature is positional, not object.

## See also

- `references/carriers/*.md` — per-carrier setup details
- `references/api-keys-users.md` — child users and scoped accounts
- `references/orders-endshippers.md` — EndShipper for DAP/reseller
- `references/errors-and-retries.md` — debugging rating errors
