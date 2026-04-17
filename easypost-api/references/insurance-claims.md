# Insurance and claims

EasyPost offers two ways to insure a shipment, plus a separate API for filing claims.

## Buying insurance

### Option 1: Insure at shipment purchase time

Pass an insurance amount when buying the shipment (third positional arg):

```js
const bought = await client.Shipment.buy(
  shipment.id,
  rate,           // Rate object or ID string
  '100.00',       // insurance amount, USD string
);
```

Amount must be a string in USD. Premium appears in `shipment.fees`.

### Option 2: Insure after purchase

```js
await client.Shipment.insure(shipment.id, '100.00');
```

Works up to a limited time after purchase (usually before the package is first scanned).

### Option 3: Insure a shipment bought elsewhere

For shipments not purchased through EasyPost:

```js
const ins = await client.Insurance.create({
  amount: '100.00',
  tracking_code: '1Z1234567890123456',
  carrier: 'UPS',
  to_address: toAddr,
  from_address: fromAddr,
  reference: 'my-ref-123',
});
```

## Insurance fields

| Field | Purpose |
|---|---|
| `amount` | Declared value in USD (string) |
| `provider` | Always `Insureship` |
| `provider_id` | Insurer's reference |
| `shipment_id` | The insured shipment (if via EasyPost) |
| `tracking_code` | Carrier tracking number |
| `status` | `new`, `pending`, `purchased`, `failed`, `cancelled` |
| `fee` | Premium charged |
| `messages` | Errors/warnings |

## Premium pricing

Insureship premiums are roughly **$0.75 per $100** of coverage above the carrier's free coverage tier. Much cheaper than carrier insurance. Exact pricing varies — check `fee.amount` after purchase.

Carrier-default free coverage:

- **USPS**: $0 for Ground Advantage / First; $100 for Priority Mail/Express
- **UPS**: $100 default declared value
- **FedEx**: $100 default declared value
- **DHL Express**: no free coverage
- **DHL eCommerce, ePost Global**: typically none

## List and retrieve

```js
const ins = await client.Insurance.retrieve(insuranceId);

let page = await client.Insurance.all({ page_size: 50 });
while (page.has_more) page = await client.Insurance.getNextPage(page);
```

## Refunding an insurance purchase

```js
await client.Insurance.refund(insuranceId);
```

(Verified as a method on `client.Insurance` in SDK v8.8.)

## Claims

A **Claim** requests reimbursement when a shipment is lost, stolen, or damaged.

### Create a claim

```js
const claim = await client.Claim.create({
  tracking_code: shipment.tracking_code,   // required — from a purchased shipment
  type: 'damage',                          // 'damage', 'loss', or 'theft'
  amount: '100.00',                        // claimed amount (string USD)
  description: 'Box arrived crushed, contents shattered',
  attachments: [                           // URLs to evidence
    'https://your-storage.example.com/photos/damage-1.jpg',
    'https://your-storage.example.com/photos/damage-2.jpg',
  ],
  recipient_name: 'Priya Patel',
  contact_email: 'priya@example.com',
  payment_method: 'easypost_wallet',       // or 'mailed_check'
  // For mailed_check, also:
  // check_delivery_address: { /* address */ },
});
```

Key points:

- `tracking_code` (not `shipment_id`) identifies the shipment.
- `type` values are exactly `'damage'`, `'loss'`, `'theft'`.
- `payment_method` is `'easypost_wallet'` or `'mailed_check'` — use `easypost_wallet` for speed.

### Required fields by type

- **`loss`** — package never arrived. Add carrier scan history if you have it.
- **`theft`** — confirmed delivered but stolen. Add porch-pirate evidence (doorbell video URL is ideal).
- **`damage`** — arrived broken. Photos are basically mandatory: the item, the box from multiple angles, packing material, and the shipping label.

### Claim status

`claim.status` is one of:

- `submitted` — in queue
- `in_review` — Insureship is looking at it
- `approved` — approved, payment in progress
- `approved_partial` — approved for less than requested
- `rejected` — denied
- `cancelled` — withdrawn
- `needs_action` — they need more info from you

### Cancel a claim

```js
await client.Claim.cancel(claimId);
```

Only works before `approved` / `rejected`.

### Retrieve and list

```js
const c = await client.Claim.retrieve(claimId);

let page = await client.Claim.all({ page_size: 50 });
while (page.has_more) page = await client.Claim.getNextPage(page);
```

## Tips for claims that get paid quickly

1. **File early.** Carriers have filing deadlines (30-60 days).
2. **Good photos.** Multiple angles, in focus, shipping label visible.
3. **Keep the box** until the claim is resolved.
4. **Exact amounts.** Don't round up.
5. **Use `easypost_wallet` payment method** for speed.

## See also

- `references/shipments.md` — buying insurance at purchase time
- `references/reports.md` — insurance and claims reports
