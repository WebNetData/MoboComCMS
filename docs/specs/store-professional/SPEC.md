# Store professional purchase and fulfillment

Owner authorization:2026-12-03, implement the complete selected backlog with polished
MoboCom presentation. Authoritative checkout `.mobocom/store-professional`, branch
`feat/store-professional-2026-12-03`, base owner-merged main/PR561 `66cc2f5f`.
This specification tracks execution; a planned row is not an implemented feature.

## Accepted scope

Keep the original proposal IDs. Exactly38 features were selected:

| ID | Outcome | Canonical owners | Initial state |
| --- | --- | --- | --- |
|1|Final review before payment|Checkout, Store, Billing|Implemented; native PG and actual browser passed|
|2|Orders awaiting buyer action|Store, Support, Account|Implemented; native PG and actual browser passed|
|3|Versioned delivery corrections retaining history|Store line delivery, Media|Audit pending|
|4|Request amended specifications before work begins|Store work, Support|Audit pending|
|5|Clear preorder terms|Catalog, Checkout, Store|Audit pending|
|6|Fulfillment quality evaluation|Store, Reviews|Audit pending|
|7|Saved nonsecret service destinations|Store, Identity|Audit pending|
|8|Search phrases converted to visible editable filters|Search, Catalog|Prototype and4 units passed; Catalog wiring/browser pending|
|9|Service acceptance capacity before purchase|Store expert operations, Catalog|Audit pending|
|10|Downloadable service completion report|Store line delivery|Implemented; native PG and actual download/access passed|
|11|Multiple account destinations with independent inputs/results|Store lines, Checkout|Audit pending|
|12|Destination outage sales pause|Catalog, Store|Audit pending|
|13|Buyer-selected fulfillment alternatives and financial differences|Store, Billing|Audit pending|
|14|Protected requested documents and correction states|Store, Support, Media|Audit pending|
|15|Consolidate physical shipments across own orders|Store, Shipping|Audit pending|
|17|Account ownership and use restrictions|Catalog purchase terms|Implemented; actual Admin save/public and frozen terms passed|
|18|Product/region/plan activation guide|Catalog purchase terms, Store|Implemented; units and actual scoped guides passed|
|19|Scheduled digital gifts with secure recipient access|Store gifts, Identity, Notifications|Audit pending|
|20|Checkout funnel reporting by product/device/stage|Analytics, Store reports|Audit pending|
|21|Admin purchase/shipping simulator without a real sale|Checkout policy, Shipping|Audit pending|
|29|Deposit and remaining balance before delivery|Billing, Wallet, Store|Audit pending|
|31|Short-lived buyer readiness for live secure input|Store secure requests, Inbox|Audit pending|
|33|Combined vs ready-first physical delivery choice|Shipping, Checkout|Audit pending|
|35|Failed-delivery attempts and rescheduling|Shipping, Billing|Audit pending|
|36|Express service with real bounded capacity and terms|Store expertise, Catalog, Billing|Audit pending|
|37|Periodic availability/integrity checks of sold files|Store files, Media, Operations|Audit pending|
|38|Traceable batch recall and per-order remediation|Store code/file inventory, Notifications|Audit pending|
|39|Customer pause request with expert decision|Store expert work, Support|Audit pending|
|40|Escalation/manager review/expert change request|Store, Support|Audit pending|
|41|Sent/failed/actually-viewed message state|Support, Inbox|Audit pending|
|43|Scoped internal specialist consultation|Store, Support, Identity|Audit pending|
|44|Approximate queue position/start window|Store expert operations|Audit pending|
|45|Personalized previewed canned replies|Store, Support|Audit pending|
|46|Coalesced ordinary notices, immediate urgent notices|Inbox, SMS, Store|Audit pending|
|47|Link duplicate followups to a primary own-order thread|Store, Support|Audit pending|
|48|Actual prerequisite gates between lines/steps|Store lines, expert stages|Audit pending|
|52|Retention cleanup of sensitive customer inputs/docs|Store secure inputs, Media, Operations|Audit pending|
|53|Scheduled future price/plan publication|Catalog, Operations|Audit pending|

## Invariants and acceptance

One canonical UserId, Support conversation, notification outbox, private Media
owner, Billing invoice/payment and Wallet ledger. Current holder or section manager
controls held work. Never require buyer receipt acknowledgment to fulfill an order.
Restrict all reads and writes server-side; UI visibility is not authorization.
Customer-provided OTP and passwords never enter saved profiles, ordinary messages,
analytics, reports or logs. Detailed purchased credentials remain protected with
current paid/refund/expiry/erasure checks.

Paid financial snapshots and original delivery versions survive catalog edits,
corrections, recalls and shipment grouping. Money changes use conditional state
claims and canonical Billing/Wallet transactions. All migrations are additive,
listed in the release manifest and checked against both schemas. No live provider,
production migration, merge, deployment or hosted workflow is authorized here.

Presentation extends current MoboCom/SDS semantic tokens, Persian font, RTL and
fluid account/Admin shells. Clear next action and actual facts take priority;
purposeful disclosure/confirmation motion respects reduced motion. Verify desktop
light/dark, mobile and meaningful failure/loading/permission states in a real browser.

Each slice records source evidence, executed native PostgreSQL scenarios as a
nonroot user without `.env`, scoped unit/type/architecture checks, React Doctor,
browser/a11y results and remaining gaps. Deliberate authorization/state-claim breaks
must be caught by the relevant connected assertions. Retain additive history on
rollback; disable newly configured capabilities before reverting their UI/commands.

## Execution order

1. Purchase clarity and customer workspace:1,2,7,10,17,18,44,45.
2. Safe order collaboration and revision:3,4,6,14,31,39,40,41,43,46,47,48,52.
3. Catalog acceptance and discovery:5,8,9,11,12,20,36,53.
4. Financial and delivery choices:13,15,19,21,29,33,35.
5. File integrity and traceable remediation:37,38; integrated regression/review.

Dependencies can change the order; owner scope remains all38. Reuse an existing
working capability where the focused inventory proves it meets the acceptance.
