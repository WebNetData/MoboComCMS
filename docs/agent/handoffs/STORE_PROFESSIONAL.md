# Store professional backlog — 2026-12-03

Owner authorized all38 selected features with polished MoboCom styling. Exact
original IDs and acceptance are in [the spec](../../specs/store-professional/SPEC.md).
Authoritative checkout `.mobocom/store-professional`, branch
`feat/store-professional-2026-12-03`, based on owner-merged PR561/main `66cc2f5f`.
No PR, merge, production migration or deployment is part of this continuation.
This is work in progress, not completion of the38-feature request.

## First slice, locally validated implementation

- #1: Checkout exposes `previewStoreCheckout`, sharing the actual placement policy
  and stopping before writes/reservations/payment. The new bounded, exact-owner,
  Origin/strict-limit/maintenance guarded Store review endpoint returns V1 safe
  terms, masked inputs and actual amounts. Native dialog reviews products,
  destinations, terms, collect freight, Wallet and payment. Placement compares
  an opaque fingerprint of current inputs/terms/amounts/shipping/gateway/Wallet;
  stale reviews return409 before writes. Existing idempotent order replay wins
  before new quote validation. Cart, direct physical and quotations forward it.
- #2: Derived own paid orders awaiting an actual unanswered expert question,
  active holder-bound secure input, supplemental charge decision or unpaid child
  invoice. Existing order tabs and details show the next action. No new queue,
  financial state or receipt acknowledgment. Informational completion/case
  messages no longer manufacture a response requirement. Local reply/decision
  refreshes the existing order surface.
- #10: exact-owner paid fulfilled service report is an escaped UTF-8 RTL HTML
  attachment, with restrictive sandbox CSP and no external content or script.
  Only allowlisted product/variant/quantity/completion timestamps are queried;
  credentials, private attachment locations and free-text notes are excluded.
  Refunded/erased/ineligible lines are excluded through current owners.
- #17/#18: optional typed account-use terms and scoped activation steps extend
  existing purchaseInfo validation/editor/public promise/frozen purchased guide.
  Unknown permissions are not guessed. Paid plan names select relevant guides;
  when no authoritative region snapshot exists, labeled regional guides remain
  explicit choices. This declares external-service conditions, not control of
  external account permissions. No new migration is needed for these JSON terms.

## Executed evidence so far

Isolated Linux `/task`, UID1000, no `.env`, private PostgreSQL database
`mobocom_pay_test_professional_20261203`/non-superuser role. All267 migrations
applied from empty. Owner app3000 and its bind were not changed/restarted.

- `store-checkout-review.connected.cjs` passed: read-only quote, masked inputs,
  changed price/terms/destination rejection, real Wallet/invoice/paid placement,
  original replay, Origin/module/foreign/guest refusals.
- `run-pg-checks.cjs store-customer-workspace store-shipping-checkout
  store-quotations cart-checkout-snapshot store-expert-delivery store-order-services`
  passed all6 suites. Workspace covers actual questions/secure answers/charge
  decisions and safe reports. Existing shipping/quotation financial snapshots
  passed with the new optional terms intact.
-67 scoped units passed: purchase-info, line-delivery, Store/StoreV2 and cart
  checkout client/replay. The navigation fixture was updated to confirm through
  the new review component; its existing bank-before-invoice assertions remain.
- Official TypeScript7, architecture, source/import, schema parity, money-UI,
  security and audit gates passed at this point. Later edits need scoped recheck.
- React Doctor8 files exited0 with24 advisories and an incomplete maintainability
  subcheck. Async quote writes are AbortController-fenced; inherited warnings and
  index-key/complexity candidates remain review items, not suppressed findings.
- Actual Edge acceptance passed in separate `--scope=actions|review|product|report|admin`
  runs:20 scoped axe0/overflow0 views across1440/390 and light/dark, no page errors.
  Real final checkout, quote failure/retry, reduced motion, keyboard Enter/Escape,
  focus restoration, secure-input anchors, report download/foreign/guest refusal,
  Admin save/reload and frozen prior terms passed. Cold editor run was not credited;
  the final run asserts the sent changed value and reloaded value. The shared
  whole-flow attempt hit the Next development compiler memory threshold; separate
  bounded runs used the same private app/database and6GiB heap. Actual screenshot
  critique fixed dialog centering/focus and dark status contrast. Full pre-change
  protected screenshots and a live Figma connection were unavailable; no visual
  equivalence claim is made for unrelated inherited page layouts.
- A deliberate isolated-copy removal of the stale-review guard failed its native
  assertion. Exact original runtime bytes were restored and the native suite passed
  again. Later checks also cover the authoritative current street address and
  foreign-address refusal, not merely a stale browser address label.
- Scoped Semgrep3 rules scanned35 files with0 findings/errors; redacted Gitleaks
  returned0. All37 first-slice runtime source files matched canonical hashes.
  [Sanitized receipt](../evidence/store-professional-2026-12-03.json).

The delegated independent reviewer could not run because its model usage quota
was exhausted. Implementation continues in the lead; do not claim independent
payment review or merge readiness until a real separate review completes.

## Continuation and remaining scope

Commit this coherent slice, then finish #8's already-started deterministic
search-intent prototype (`domain/search-intent`, `components/store/SearchIntent`,
four unit scenarios passed). It is not yet wired to Catalog or browser-validated;
capture the listing baseline before integration. Other32 selected IDs remain
pending; #8 is in progress. Inventory found canonical existing owners:

- Support thread/secure requests/Store expert work own collaboration; no second
  conversation. Revision history, spec changes, secure docs, readiness, customer
  pause/escalation, receipts/consultation, dependencies and retention extend them.
- Catalog/Store pricing/public Search facets own preorders, discovery, capacity,
  provider outage and scheduled price publication. Deposits/alternatives/extra
  costs compose Billing/Wallet; a partial Wallet payment is not a deposit plan.
- Shipping's existing independent packages are still one parent order each;
  consolidation/ready-first/failed attempts require explicit attribution/history.
- Scheduled virtual gifts need recipient entitlement, not the physical gift
  metadata. File checks/recall need traceable batch identity; never infer older
  buyer identity from a product's current downloadable asset.

Private resources currently retained for continuation: container
`mobocom-professional-test` (`84f51e112b51…`), loopback3128, above private DB/role,
ignored `var/professional` synthetic sessions/results. Bind `/src` is read-only;
shared Linux dependency volume `/deps` is read-only and copied into `/task`.
Only task-owned resources may be removed; preserve owner `mobocom-app` and
`mobocom-postgres`. Rollback this slice's app/UI without rewriting paid snapshots;
optional JSON account/guide fields remain readable by the current normalized owner.
