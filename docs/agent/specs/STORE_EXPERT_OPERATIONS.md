# Store expert operations — authorized six-feature slice

Owner request: 2026-12-02; continue merged PR558 (`498847c4`) in
`feat/store-expert-operations-2026-12-02`. This specification is an acceptance
contract; executed evidence belongs in the Store handoff.

Store owns operational profiles, frozen per-product stages/guarantee promises,
additional-scope proposals and aftercare records. Identity/AuthZ, Order assignee,
Support conversation, Billing/Wallet/payment, Notifications/Jobs, Media/private
delivery remain their existing canonical owners. No second queue or identity.

1. Managers configure expertise, allowed products and capacity (1–50). Staff set
   their own AVAILABLE/BUSY/OFFLINE presence with an explicit bounded lease.
   Eligible current staff are ranked by workload/capacity and last assignment.
   Automatic assignment defaults off. Order→profile locking prevents simultaneous
   assignments from exceeding capacity. Existing unconfigured work remains usable.
2. The current holder explicitly starts the configured frozen stages, completes
   each stage, and can transfer the next stage to an eligible specialist atomically
   with the linked conversation. Stage summaries remain internal. Only canonical
   explicit delivery closes fulfilment; customer acknowledgment is never required.
3. The holder proposes immutable additional scope/amount/expiry. Exact buyer can
   accept or reject a current unexpired version. Acceptance creates a separate
   canonical child Order and Invoice. Original paid amounts/history remain intact.
   Unsettled accepted scope blocks final delivery; invoice settlement is canonical.
   Only unaccepted offers can be cancelled. There is no bulk financial action.
4. The holder can hold work with a reason and due time, then explicitly resume.
   Due work resurfaces once through shared Notifications/Jobs. No automatic resume,
   completion or resetting sold promises.
5. Warranty defaults to zero/off. Product terms/days freeze when work starts;
   deliveredAt determines the buyer's opening deadline. A timely case stays
   actionable after that deadline. Existing conversation carries the discussion.
   The exact holder resolves a case or replaces an allocated code using the existing
   same-product/variant code pool. Previous result/code/payment history is retained.
6. Bulk common messages select at most20 held paid active virtual orders. Signed
   five-minute preview binds actor, recipients, text and Order versions. Each send
   rechecks ownership, commits its own result, audits and deduplicates retries.
   Changed/unauthorized recipients fail individually. Secrets use existing secure
   single-order channels, never this common text.

All writes require explicit same-site Origin, current permission/module state,
strict rate limits and source claims. Staff-only metadata never enters buyer APIs.
Errors preserve drafts, stale writes answer409, secret/result responses are private
and no-store. UI reuses existing admin orders and buyer conversation with RTL,
keyboard labels/focus and mobile/dark layouts. No new public routes/visual identity.

Acceptance: namespaced non-root empty-PostgreSQL fixtures cover authorization,
source transfer/revocation, capacity races, stage/hold gates, separate fee settlement
and concurrent decisions, guarantee window/retry/code replacement, bulk stale and
partial/idempotent results. Actual browser flows cover manager/expert/buyer,1440/390
and light/dark, with scoped axe and React Doctor. No live-money/provider sends,
production migration, deployment or hosted workflow is authorized by this slice.

Roll back code/config (auto assignment off) while retaining additive tables and
financial/aftercare history. Never rewind a production database for rollback.
