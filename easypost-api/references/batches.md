# Batches

A **Batch** buys many shipments at once and produces a combined label file plus a scan form. Use when you're fulfilling 20+ orders at a time and want a single PDF to print.

## Lifecycle

```
create (async)
  → creating → created    (shipments staged)
  → purchasing → purchased  (labels bought)
  → label_generating → label_generated  (combined file ready)
  → optionally: scan_form_generating → scan_form_generated
```

The `state` field drives everything. Subscribe to `batch.*` webhooks — polling the state is wasteful.

## Create a batch

```js
// Create with shipments up front
const batch = await client.Batch.create({
  shipments: [
    { id: 'shp_aaa' },
    { id: 'shp_bbb' },
    { /* inline shipment params */ },
  ],
  reference: 'wave-2026-04-16-morning',
});

// Or: empty, add shipments later
const empty = await client.Batch.create({ reference: 'wave-x' });
await client.Batch.addShipments(empty.id, {
  shipments: [{ id: 'shp_ccc' }, { id: 'shp_ddd' }],
});
```

Shipments must already have rates (i.e., they must have been created). You can also pass fully-inlined shipment create params if you want to create and batch in one step.

## Remove shipments

```js
await client.Batch.removeShipments(batchId, {
  shipments: [{ id: 'shp_ddd' }],
});
```

Only works while `state === 'created'`.

## Buy the whole batch

```js
await client.Batch.buy(batchId);
```

Asynchronous. Watch for `batch.purchased` webhook (or poll `state`).

**What if some ships fail?** Each shipment inside the batch has its own status:

- `postage_purchased` — success
- `postage_purchase_failed` — failed (carrier error, missing field, etc.)
- `queued_for_purchase` — in progress

Inspect `batch.shipments[].batch_message` and the underlying shipment's `messages` for failure reasons. Failed shipments can be re-bought individually via `Shipment.buy` once fixed.

## Generate a combined label file

```js
await client.Batch.generateLabel(batchId, 'PDF');  // or 'ZPL', 'EPL2'
```

The method is `generateLabel` (not `createLabel`). The second argument is the format string — `'PDF'`, `'ZPL'`, or `'EPL2'`.

Asynchronous. When done, `batch.label_url` points at the multi-page file.

If a shipment's label is not yet printable (e.g., it was in `postage_purchase_failed`), it won't appear in the combined file.

## Scan form for a batch

A scan form is a single barcoded manifest that acknowledges multiple shipments at once. Carriers scan the manifest instead of each label.

```js
await client.Batch.createScanForm(batchId);
```

Watch for `batch.scan_form_generated`. `batch.scan_form.form_url` is the PDF.

See `references/scan-forms.md` for scan form details (shipments must share origin, carrier account, etc.).

## List and retrieve

```js
const b = await client.Batch.retrieve(batchId);

let page = await client.Batch.all({ page_size: 20 });
while (page.has_more) page = await client.Batch.getNextPage(page);
```

## Batch vs. individual loop

| Criterion | Batch | Loop |
|---|---|---|
| Under ~10 shipments | — | Use a loop, simpler |
| 20+ shipments, same carrier | ✅ | Slow |
| Mixed carriers | ✅ (works) | Also works |
| Need combined label file | ✅ | Build one yourself |
| Need scan form | ✅ | Use `ScanForm` directly |
| Want per-shipment error handling in-band | — | ✅ (try/catch each) |
| Want to retry individual failed ones | either | either |

## Carrier support

All major carriers work in batches. Carrier-specific caveats:

- USPS batches are the most common and well-supported.
- UPS/FedEx batches work but some services (e.g., SmartPost, freight) may have restrictions.
- DHL eCommerce and ePost Global accept batches but manifest is automatic.
- Mix of BYOCA + wallet carriers in a single batch is allowed.

## See also

- `references/scan-forms.md` — standalone scan forms
- `references/webhooks.md` — listening for `batch.*` events
- `references/shipments.md` — building the shipments that go in the batch
