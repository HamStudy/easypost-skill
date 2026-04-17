# Scan forms (end-of-day manifests)

A **Scan form** (a.k.a. manifest, SCAN form, pickup manifest) is a single barcoded sheet that acknowledges many shipments at once. A carrier scans the manifest instead of each individual label.

## Who uses scan forms

- **USPS** — Most common. Required for certain high-volume SCAN flows.
- **UPS** — Supported; useful for end-of-day handoffs.
- **FedEx** — Supported on Ground; Express uses different manifesting.
- **DHL Express** — Supported in most regions.
- **DHL eCommerce, ePost Global** — Manifesting is **automatic**; no scan form needed.

## Requirements

Per EasyPost's docs, all shipments in a scan form must:

1. Share the **same origin address**.
2. Share the **same carrier account**.
3. Have a **label date** on or after the scan form date.
4. Not have been included in another scan form.

## Create a standalone scan form

```js
const form = await client.ScanForm.create({
  shipments: [
    { id: 'shp_aaa' },
    { id: 'shp_bbb' },
    { id: 'shp_ccc' },
  ],
});
```

The response has:

```js
{
  id: 'sf_...',
  status: 'creating',    // -> 'created' or 'failed'
  form_url: null,        // populated when ready
  form_file_type: 'png', // or 'application/pdf'
  tracking_codes: ['...', '...', '...'],
  address: { /* origin address */ },
  message: null,
  batch_id: null,
}
```

Creation is asynchronous. Poll, or listen for the `scan_form.updated` / `scan_form.created` webhook event.

## Create a scan form from a batch

```js
await client.Batch.createScanForm(batchId);
// Listen for `batch.scan_form_generated`
// batch.scan_form.form_url will be populated
```

## Download and print

```js
import { writeFile } from 'node:fs/promises';
const res = await fetch(form.form_url);
await writeFile(`scanforms/${form.id}.pdf`, Buffer.from(await res.arrayBuffer()));
```

## List and retrieve

```js
const sf = await client.ScanForm.retrieve(scanFormId);

let page = await client.ScanForm.all({ page_size: 50 });
while (page.has_more) page = await client.ScanForm.getNextPage(page);
```

## Gotchas

- **Pre-dating labels**: Labels must have `options.label_date` ≤ the scan form date.
- **Cross-carrier mixing**: One scan form per carrier account.
- **Different origins**: One scan form per origin address.
- **Shipments already scanned**: Can't back-fill onto a scan form after the carrier has scanned individually.

## See also

- `references/batches.md` — batches auto-offer scan form generation
- `references/pickups.md` — scheduling the pickup (separate)
- `references/webhooks.md` — `scan_form.*` events
