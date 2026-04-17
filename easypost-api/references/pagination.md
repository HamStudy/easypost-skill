# Pagination

EasyPost list endpoints come in two flavors. **Read the return shape per service** before iterating.

## The two shapes

### Shape A: paginated wrapper (cursor-based)

Most resource lists. `.all()` returns an object like:

```js
{
  shipments: [...],    // or trackers, insurances, etc. — keyed to resource name
  has_more: true,
  // implicit cursor used by getNextPage
}
```

These services have a paired `.getNextPage(prevPage, pageSize?)` method.

**Services with this shape** (verified against SDK v8.8, services with both `all` and `getNextPage`):

- `Address`
- `Claim`
- `Event`
- `Insurance`
- `Pickup`
- `ReferralCustomer`
- `Refund`
- `Report`
- `ScanForm`
- `Shipment`
- `Tracker`
- `User` (via `User.allChildren` / `User.getNextPage`)

**Usage:**

```js
let page = await client.Shipment.all({ page_size: 50 });
for (const item of page.shipments) { /* process */ }

while (page.has_more) {
  page = await client.Shipment.getNextPage(page);
  for (const item of page.shipments) { /* process */ }
}
```

Calling `getNextPage` on a final page throws `EndOfPaginationError`.

### Shape B: plain array

For resources where the list is small (at most tens to low hundreds). `.all()` returns a JavaScript array directly; there is no `getNextPage` on the SDK side.

**Services with this shape** (verified: have `all` but no `getNextPage`):

- `ApiKey`
- `Batch` — JSDoc says "pagination information" but the service lacks `getNextPage`; treat as the wrapper shape and paginate manually with `before_id` if you need more than the default page
- `CarrierAccount` — same caveat as Batch
- `CarrierType`
- `EndShipper` — same caveat as Batch
- `Webhook`

**Usage:**

```js
const keys = await client.ApiKey.all();
for (const key of keys) { /* ... */ }
```

If the SDK doesn't provide `getNextPage`, you can still paginate the underlying REST endpoint manually by passing `before_id` from the last item:

```js
let lastId = null;
const all = [];
while (true) {
  const params = { page_size: 100, ...(lastId ? { before_id: lastId } : {}) };
  const batch = await client.Batch.all(params);
  const items = batch.batches ?? batch;   // wrapper vs. array depending on response
  if (!items?.length) break;
  all.push(...items);
  if (items.length < 100) break;
  lastId = items[items.length - 1].id;
}
```

### Services with no `.all()` at all

Some resources are always sub-objects of something else; there's no standalone listing:

- `Parcel` — always created in or attached to a Shipment.
- `Order` — use `Order.retrieve(id)`; no list.
- `CustomsInfo`, `CustomsItem` — attached to Shipments.

## Parameters on `.all()`

| Parameter | Purpose |
|---|---|
| `page_size` | Records per page. Default 20, max 100 |
| `before_id` | Cursor — return items before this ID |
| `after_id` | Cursor — return items after this ID |
| `start_datetime` | ISO timestamp filter |
| `end_datetime` | ISO timestamp filter |

Some resources support additional filters (`status`, `carrier`, `tracking_code`). Check per-resource docs at https://docs.easypost.com/docs/ or the `_*ListParameters.d.ts` files in the SDK types.

## `getNextPage` details

The SDK tracks the last item's ID on the returned page and passes it as `before_id` on the next call. If you try `getNextPage` when `has_more === false` (or there are zero items), you get `EndOfPaginationError`. Guard with `while (page.has_more)`.

## Async iteration helper (shape-A only)

```js
async function* listAll(service, params = {}) {
  let page = await service.all(params);
  const key = Object.keys(page).find((k) => Array.isArray(page[k]));
  for (const item of page[key]) yield item;
  while (page.has_more) {
    page = await service.getNextPage(page);
    for (const item of page[key]) yield item;
  }
}

for await (const shipment of listAll(client.Shipment, { page_size: 100 })) {
  // process each
}
```

## Performance tips

- **Prefer larger `page_size`** (up to 100).
- **Use `start_datetime` / `end_datetime`** rather than paginating to infinity.
- **Don't paginate in a tight loop without yielding.** Use a worker / cron, not inline in request handlers.
- **For big historical exports, prefer `Report`** (generates a CSV once; see `references/reports.md`) over iterating list endpoints.

## Common mistakes

- **Calling `getNextPage` on a service that doesn't have it** (`ApiKey`, `CarrierType`, `Webhook`). → `TypeError`.
- **Assuming shape-A when shape-B applies.** Always `console.log(Array.isArray(result))` when first integrating a new service.
- **Mixing params between pages.** Pass all filters to the first `.all()`; the SDK carries the cursor.
- **Assuming order.** Results are descending by creation time.

## See also

- `references/errors-and-retries.md` — `EndOfPaginationError`
- `references/reports.md` — preferred for bulk historical data
- `references/discovery.md` — introspecting what a service supports
