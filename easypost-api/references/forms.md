# Forms (commercial invoice, QR codes, packing slips)

A **Form** is a document generated for a purchased shipment — commercial invoices, return QR codes, packing slips, etc. Separate from the shipping label itself.

## Form types

| Type | Purpose |
|---|---|
| `commercial_invoice` | Customs paperwork, required for physical submission in some countries |
| `label_qr_code` | Scannable QR code for label-less drop-off |
| `return_packing_slip` | Include in the outbound box for returns |
| `rma_qr_code` | Return-label QR code for paperless returns |

## Create a form

```js
const form = await client.Shipment.generateForm(
  shipment.id,
  'commercial_invoice',
  {
    // form-specific params — for commercial invoice:
    // often no params needed; EasyPost pulls from customs_info
  }
);
```

After creation, the form appears in `shipment.forms`:

```js
const sh = await client.Shipment.retrieve(shipment.id);
for (const f of sh.forms) {
  console.log(f.form_type, f.form_url, f.submitted_electronically);
}
```

Each Form has:

- `form_type` — one of the strings above
- `form_url` — signed URL to download
- `submitted_electronically` — `true` if the carrier accepted it electronically

## Commercial invoice specifics

**When EasyPost auto-generates it electronically (ETD):**

- FedEx, UPS, DHL Express transmit to customs electronically by default
- `submitted_electronically: true` — printing is optional

**When you MUST print it:**

- Set `options.suppress_etd: true` on the shipment
- Some destination countries refuse ETD
- Some carriers don't support ETD for your lane

```js
await client.Shipment.create({
  /* addresses, parcel, customs_info */
  options: { suppress_etd: true },
});
```

Print 3 copies (1 outside the box in a pouch, 2 inside or attached per carrier guidance).

## Label QR codes (outbound)

Customer takes the item to a retail location, clerk scans QR, label prints.

```js
await client.Shipment.generateForm(shipment.id, 'label_qr_code', {});
```

Supported: UPS (UPS Store), FedEx (limited). Email `form.form_url` to the customer.

## Return QR codes (RMA)

Similar but for returns:

```js
const ret = await client.Shipment.create({
  is_return: true,
  from_address: customer,
  to_address: warehouse,
  parcel: { /* ... */ },
});
await client.Shipment.buy(ret.id, ret.lowestRate());
await client.Shipment.generateForm(ret.id, 'rma_qr_code', {});
```

## Return packing slips

Include in the outbound box:

```js
await client.Shipment.generateForm(shipment.id, 'return_packing_slip', {});
```

## Form URL handling

Same rules as label URLs: **signed, short-lived**. Download and store to your own storage immediately.

## Gotchas

- **Commercial invoice data comes from `customs_info`.** Fix issues at customs_info level, not the form level.
- **Printed invoices need ink signatures sometimes.** `customs_certify: true` is an electronic signature; some customs officers want a wet-signed copy.
- **QR codes are not supported everywhere.** Verify via `CarrierMetadata` before building a QR-only UX.

## See also

- `references/international.md` — customs info and ETD rules
- `references/returns-refunds.md` — return label flow
- `references/shipments.md` — the `forms` array on the shipment object
