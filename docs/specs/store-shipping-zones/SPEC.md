# Store delivery areas and parcel tracking

Owner authorization2026-12-02: implement all five proposed shipping capabilities
and three complements. Continue merged PR559/main `c9cd546f` in
`.mobocom/store-shipping-zones`, `feat/store-shipping-zones-2026-12-02`.

Existing Shipping owns carriers, place/weight/flat/collect pricing, per-carrier free
rules, waybill/events and tracking; AddressBook owns saved coordinates; Checkout
owns exact quote/payment/order snapshots; DeliveryBooking owns scheduled capacity.
Extend these owners, canonical Identity/Settings/Jobs/Inbox and Catalog attributes.
No parallel queue, billing, map provider or authentication identity.

## Accepted behavior

- Manager configures the exact origin pin and radius/polygon/place areas with
  explicit exclusions. Radius5km at the real shop is configurable; do not invent
  an exact coordinate, live tariff, free threshold or enable a provider by default.
  Missing coordinates fail only geo-restricted choices; other eligible methods
  stay available. Radius measures geographic distance; polygon boundaries count in.
- Each carrier has its own area applicability, price, free threshold/window and
  fragile/bulky/weight constraints. Existing old settings keep their semantics.
  Free shipping may apply only to a chosen method, such as darbast, and uses the
  discounted physical subtotal (digital lines cannot unlock it). Collect is never
  mislabeled free; packing extras, if any, are a distinct charge now.
- Customer selects their own address/pin, sees eligible methods, fee/payment mode,
  estimated delivery, relevant free progress, and selects a method. Address/cart
  changes refetch and server re-prices. Scheduled methods retain current slots,
  cutoff/holidays and capacity claims. Concurrent last-slot bookings cannot oversell.
- Final shipping choice/rule/fee/address is frozen into canonical order metadata;
  original paid totals/invoices never change when configuration changes. Existing
  approved paid-address amendment keeps the store-borne difference rule.
- Shipment remains one canonical parent/waybill per order. Add bounded child
  parcels with independent carrier/tracking/version/status and existing event
  history. Preserve and backfill legacy primary tracking/count/history. Buyer sees
  every parcel in their order; public tracking never reveals receiver PII. Safe
  notifications carry no address. All packages must be delivered before the parent
  fulfilment becomes DELIVERED; staff bulk transitions explicitly cover all parcels.
- Admin carrier settings use current Settings revision claims and transactional
  audit/history. API writes require explicit Origin, current module/permission,
  bounded bodies and strict rate limiting. Shipment/parcel/order state changes are
  claimed atomically with counts; no best-effort fulfilment after committing a waybill.

## Contracts and persistence

Same-process additive HTTP/types: existing carrier settings GET adds revision;
PUT requires settings+revision. Quotes add area and free-progress fields. Existing
shipment read adds packages; PATCH accepts parcelId/version for a single package.
Old parent tracking fields stay for compatibility. Add Product shippingFragile/
shippingBulky defaultfalse, ShipmentParcel and nullable ShipmentEvent.parcelId in
both schemas and registered data-safe migration. Optional module-off preserves data.

UI stays in current carrier Admin, checkout, product editor and order/tracking
surfaces, using approved MoboCom/SDS tokens. Origin/polygon maps have keyboard
coordinate alternatives. Keep RTL,44px targets, selected/loading/empty/error and
stale-save states; drafts survive failures. No protected Store redesign.

## Acceptance and release boundary

Pure geometry/rate tests: radius edge, polygon edge, places/exclusions, missing pins,
disabled/unknown area references, free-method/window/discount/collect arithmetic,
weight/fragile/bulky. Native namespaced non-root empty-PostgreSQL fixtures: exact
address/permission/Origin/module denials, settings/slot/parcel races, immutable paid
snapshot, mixed physical/digital thresholds, tracking/privacy and strict-audit
rollback. Deliberately break a critical rule in a private copy and restore it.
Actual browser Admin map+settings/product constraints, customer address/method/
slot/payment and parcel tracking,1440/390 light/dark with scoped axe/overflow and
React Doctor. Existing checkout recovery/shipping/payment regressions must remain.

Only synthetic fixtures and isolated local runtime are authorized. No live carrier,
Snapp booking, gateway/money, production migration, hosted workflow, merge or deploy.
Code rollback retains additive tables, frozen order money and parcel history.
