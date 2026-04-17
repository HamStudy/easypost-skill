# What EasyPost does NOT do (scope boundaries)

A list of capabilities users often assume EasyPost provides but don't — with pointers to typical vendors that fill each gap.

## Landed cost (duties, import tax) at checkout

**Not EasyPost.** For DDP where you need to quote duties + import tax to the customer at cart time:

- Zonos
- Passport
- Avalara Cross-Border
- FlavorCloud

Pattern: call the duty vendor in parallel with EasyPost. Pass `options.incoterm = 'DDP'` to EasyPost so the carrier knows you're paying; the actual amount you pay is settled between you and the duty vendor/carrier.

## Sales tax / VAT calculation

**Not EasyPost.**

- US sales tax: TaxJar, Avalara AvaTax, Stripe Tax
- EU VAT / IOSS: Avalara, Stripe Tax, Taxamo
- Global: Avalara, Vertex

## Address autocomplete

**Not EasyPost.** EasyPost verifies a submitted address; it doesn't suggest as the user types.

- Google Places Autocomplete
- Loqate / PCA Predict
- Smarty (formerly SmartyStreets)
- USPS Address Management System (direct)

Pattern: use autocomplete at the input, then hand the selected address to EasyPost for verification (`verify: ['delivery']`) to ensure deliverability and normalize.

## Carrier cutoff times

**Not EasyPost.** There's no "by what time do I need to ship this for X carrier to pick up today?" endpoint.

Maintain cutoffs yourself per warehouse and carrier. Useful inputs: published carrier schedules, actual pickup times observed, carrier rep guidance.

## Shipping promise logic ("delivery by Friday if you order now")

**Partly EasyPost.** SmartRate's percentile predictions give you transit distributions, but compose with your own cutoff and warehouse-processing times to produce an actual promise.

Gap: you still need to know when the package physically leaves the warehouse on a given day.

## Bin-packing / automated box selection

**Not EasyPost.** You choose parcel dimensions. Libraries:

- `3d-bin-packing` (npm)
- `boxr`
- Hand-rolled heuristics (first-fit decreasing is a reasonable baseline)

For most stores, a fixed box per SKU category handles 80–90% of cases.

## Printing (label to physical printer)

**Not EasyPost.** EasyPost returns a PDF/PNG/ZPL URL; sending bytes to a printer is your job.

- Thermal printers: PrintNode, Zebra Browser Print, BrowserPrint SDK
- Desktop PDFs: just open in browser, OS handles
- Server-side: `lp` / CUPS

## Order management / inventory / fulfillment logic

**Not EasyPost.** EasyPost is a shipping API, not an OMS.

If you need end-to-end order management: ShipStation, ShipHero, Veeqo, Ordoro, NetSuite, etc. Many of these *use* EasyPost under the hood. You pick: "EasyPost direct" (more control, more work) vs. "EasyPost via an OMS" (less work, more abstraction).

## Customer-facing tracking page hosting

**Partly EasyPost.** Each Tracker has a `public_url` that points to an EasyPost-hosted branded tracking page — customizable via `User.updateBrand`. Use this unless you specifically need a fully custom page (in which case render `tracking_details` yourself).

## SMS / email notifications on shipment events

**Not EasyPost.** EasyPost fires webhooks; you wire them to Postmark / SendGrid / Twilio / etc.

Pattern: webhook → event bus → worker → send template via notification provider. See `references/ecommerce-flows.md` §9.

## Return merchandise authorization (RMA) management

**Partly EasyPost.** EasyPost creates return labels (`is_return: true`). Managing the RMA lifecycle (approve/deny, inspect, refund) is your app's job.

Many return-management services (Loop, Happy Returns, Returnly, AfterShip Returns) overlap this space.

## Carrier account onboarding / approval workflows

**Not EasyPost.** If you're a platform whose merchants each need their own BYOCA, the approval flow (KYC, contract signing, waiting period) is between the merchant and the carrier. EasyPost takes credentials and starts rating.

## Inventory visibility / stock check

**Not EasyPost.** Don't promise shipping on an item you can't actually ship. That's an OMS / ERP concern.

## Invoicing to end customers

**Not EasyPost.** EasyPost invoices *you*. Your invoice to your customer is your domain (Stripe, Xero, QuickBooks, etc.).

## Multi-currency rate display

**Not EasyPost.** Rates come back in the carrier's native currency (usually USD for US origins). Convert at display time with your FX provider (Stripe, Wise API, Fixer.io).

## See also

- `references/ecommerce-flows.md` — where these gaps show up in the product lifecycle
