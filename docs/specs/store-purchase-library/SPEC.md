# Clear purchase promises, line delivery and virtual purchase library

Owner2026-12-02 authorizes proposals3/4/5. Continue mergedPR560/main b7e8ea69
in `.mobocom/store-purchase-library`, `feat/store-purchase-library-2026-12-02`.
Existing Store/Catalog owns products, order lines, encrypted delivery, private
attachments and code allocation; Account's existing `/dashboard/purchases`
composes Paywall purchases. Extend these owners, no second grant/payment/identity
or support queue. Preserve all existing financial amounts and protected layouts.

## Accepted behavior and ownership

- Catalog's optional typed Product.purchaseInfo explains output format/includes,
  preparation estimate, required information, support and usage. No invented
  delivery guarantee or expiry. Infer sensible legacy format from actual product
  kind/digital mode/service; never serialize template values or buyer secrets.
  Snapshot purchaseInfo and actual deliveryMode into ordinary OrderLine at sale.
- Store projects every line independently: physical logistics from current
  Shipping/fulfilment, automatic codes from its existing line allocation, private
  product files from the existing current-access owner, manual completion from an
  additive OrderLineDelivery. Completion never needs buyer acknowledgment.
- Staff complete a selected virtual line with encrypted fields/note and/or its
  private files; only current holder or existing manager, paid order/invoice,
  current version and idempotent request. Existing stage/charge guards apply.
  Audit/result/history/outbox are atomic under the canonical Order lock. Delivery
  of a physical parcel never completes an unfinished virtual line. All-virtual
  order closes through existing transitionOrder once every line is delivered.
- Keep legacy order-level results/files intact. Do not copy ambiguous shared
  credentials to every historical line. Single-line legacy delivery may be safely
  projected; multi-line shared results link to the original authorized order.
- Existing purchases URL gains a Store virtual section, search/type/status filters,
  pagination and explicitly expanded results. List/search contain no secrets.
  Results reuse private code/file/detail gates, copying and order support links;
  known expiry and frozen usage guide are visible. Paywall-off does not disable
  Store purchases, Store-off does not disable Paywall content. No parallel grant.

## Data, contracts and invariants

Both schemas + registered additive migration: Product.purchaseInfo; OrderLine
purchaseInfo/deliveryMode; OrderLineDelivery, and nullable lineId association on
OrderDeliveryFile with same-order FK. Retain all legacy records and historical
amounts. Erasure wipes the new encrypted results with the existing Identity owner.
Refunded/cancelled or returned lines close access; malformed return history fails
closed. One line refund cannot revoke another line's still-valid purchase. Codes
remain retired by the existing code owner; never reissue them through the library.

Same-process typed HTTP: GET own `/api/me/store-purchases` safe paginated listing;
GET own `/api/store/orders/:id/lines/:lineId` detailed result; staff GET
`/api/admin/store/orders/:id/lines` and POST
`/api/admin/store/orders/:id/lines/:lineId` versioned completion. Existing private
delivery-file upload accepts optional lineId; download rechecks exact buyer,
same-order/line and current eligibility. No public raw secret fields/storage keys.
Partial quantity refunds preserve the shared result for remaining purchased units;
staff may deliver those remaining units. A fully refunded line discards its encrypted
result while retaining the receipt, actor, time and financial history. Counter handoff
continues its existing explicit in-person receipt rather than fabricating credentials.
Mutations require explicit Origin, bounded JSON/upload, strict rate limits, module
and existing section permissions, current actor revalidation and strict audit.

## Interface and verification

Use the existing MoboCom/SDS product/account/order surfaces and typography, RTL,
theme tokens, labelled44px controls and current file/copy primitives. Library is
an actionable purchase list with clear format/status and one expandable result,
not an ornamental dashboard. Preserve content purchases and protected URLs.
Cover loading/empty/error/retry/no-access/expired/partially-delivered states.

New pure/domain and native PG regression checks: frozen promise, mixed physical/
file/code/manual states, selected-line completion/replay/race/audit rollback,
exact-buyer/foreign-order/role/Origin/module denials, quantity/refund/expiry/erasure,
legacy shared result compatibility and private-file bytes. Deliberately break a
critical authorization predicate and detect it. Run scoped existing financial,
code/file/expert/SMS regressions, TS7/architecture/schema/security/Doctor, actual
browser purchase→per-line delivery→library retrieval at1440/390 light/dark with
axe/visual review. Synthetic isolated PG/UID1000/no.env only; no provider, hosted
workflow, PR/merge or production deployment is authorized by implementation alone.
