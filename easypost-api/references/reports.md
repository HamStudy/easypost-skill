# Reports

EasyPost generates CSV exports for accounting, reconciliation, and analytics. Reports are asynchronous — you request one, it gets generated in the background, and you receive a signed download URL when it's ready.

## Report types

| Type | What's in it |
|---|---|
| `shipment` | All shipments in the date range with costs, addresses, tracking codes, carrier |
| `shipment_invoice` | Carrier billing adjustments (dim weight corrections, surcharges added post-purchase) |
| `tracker` | Tracker events (useful for analytics) |
| `payment_log` | All EasyPost transactions — label charges, refunds, recharges, adjustments |
| `cash_flow` | Daily spending and balance changes |
| `refund` | All postage refund requests and outcomes |
| `insurance` | Insurance purchases and premiums |

## Create a report

```js
const report = await client.Report.create({
  type: 'shipment',
  start_date: '2026-04-01',
  end_date: '2026-04-30',
  include_children: true,
  send_email: true,
  columns: ['id', 'tracking_code', 'carrier', 'service', 'rate', 'reference'],
  additional_columns: ['insurance_amount'],
});
```

## Report status

`report.status` progresses:

- `new` — queued
- `available` — done, `url` populated
- `failed` — error
- `empty` — no data in the date range

## Retrieve a report

```js
const r = await client.Report.retrieve(reportId);
// r.url is null until r.status === 'available'
```

`url` is a signed S3-style URL; `url_expires_at` tells you when it expires. Download immediately.

## List reports

```js
let page = await client.Report.all({ type: 'shipment', page_size: 20 });
while (page.has_more) page = await client.Report.getNextPage(page);
```

## Listen for `report.available`

Don't poll — subscribe:

```js
if (event.description === 'report.available') {
  const { id, type, url } = event.result;
  await fetchAndStore(url);
}
```

## Downloading the CSV

```js
import { writeFile } from 'node:fs/promises';

const res = await fetch(report.url);
await writeFile(`reports/${report.id}.csv`, Buffer.from(await res.arrayBuffer()));
```

## Typical use cases

### End-of-month accounting

```js
const start = '2026-03-01';
const end = '2026-03-31';

await client.Report.create({ type: 'payment_log', start_date: start, end_date: end });
await client.Report.create({ type: 'shipment_invoice', start_date: start, end_date: end });
```

Payment log shows what you paid EasyPost; shipment invoice shows after-the-fact adjustments. Reconcile against EasyPost wallet and any BYOCA carrier invoices.

### Daily audit

Run `shipment` weekly and compare against internal order records to catch missing or duplicate orders.

## Gotchas

- **Dates are UTC.** `start_date: '2026-04-01'` is midnight UTC.
- **`empty` status is not an error.**
- **URLs expire.** Fetch immediately when you get the webhook.
- **Large date ranges can take minutes.** Use webhooks, not polling loops.
- **Parse by column header, not index.** EasyPost adds columns over time.

## See also

- `references/webhooks.md` — `report.available` / `report.failed` events
- `references/api-keys-users.md` — child users and `include_children`
