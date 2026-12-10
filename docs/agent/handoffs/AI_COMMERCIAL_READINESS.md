# Commercial AI readiness — 2026-12-10

## Behavior

- The existing Livechat grounding setting accepts up to eight internal `/p/`
  paths. The Site owner returns persisted CMS text for published pages only.
  The support assistant selects relevant passages inside the shared source
  limit and checks the page identity, path and revision again before replying.
  An empty list keeps the prior sources. The existing clarification, human
  handoff, user isolation and no-stale-replay behavior still apply.
- AI records named API admission and its outstanding token estimate in the
  canonical invocation under a per-purpose PostgreSQL transaction lock. Under
  an enforced token cap, text uses its input byte length, framing allowance
  and configured output cap. An image without a common token cap reserves the
  remaining token headroom. Reported tokens replace the reservation. An
  unknown result retains the reservation through the site day. Unreadable
  authoritative budget policy or storage blocks new named API requests. A
  cache hit uses no API admission. The estimate is an admission rule. The
  provider's reported usage is the billing evidence and may differ.
- Routing shows the latest recorded attempted API invocation for the same
  purpose, provider and model. This evidence is scoped to the model identity
  and can predate the current credentials or endpoint. No automatic probe is
  sent. Personal account history is kept outside this display. Monitoring
  includes production text and Prompt Master outcomes from their existing
  format and minimum completeness rules. Human review remains the measure
  of factual quality.
- The existing management desk counts scheduled Journal posts missing a cover
  or excerpt under `cms.posts` and links to the existing scheduled list. It
  presents aggregate facts through the usual review lifecycle.

## Upgrade and rollback

Apply the additive `20270528120000_ai_invocation_budget` migration before
starting the new runtime and regenerate the Prisma client. Existing invocation
records receive zero reservation. A code rollback can leave the added column in
place. Restore the earlier application code and client together so their schema
matches. Existing support source selections and historical observations remain
available after reapplying the new code.

## Executed verification

The disposable native PostgreSQL database applied all 300 migrations without a
checkout `.env`, using a non-superuser database role and UID 1000. Twelve
connected suites passed across AI, CRM and Prompt Master. They exercise
concurrent request and token admission, real-usage settlement, refusal on an
unreadable policy, existing cache behavior, opted-in published pages, source
revocation, editorial role and state filtering, and sanitized format outcomes.
TypeScript, source, architecture, security and the migration manifest passed.
The AI unit suite returned 120 passes. The host engineering case requires
`/usr/bin/git`, which is missing in the application image, and failed at process
startup. The model tests use fixture responses.

After a checked PostgreSQL backup, the existing `mobocom-local / mobocom-app`
applied the migration and reported HTTP 200 readiness. The pre-existing source
overlays were restored and 18 changed AI source files matched the checkout.
Edge at 1440 px light and 390 px dark exercised support settings, routing,
the budget explanation, both evaluation groups, and the editorial link to the
scheduled list. Scoped axe and overflow checks passed. Synthetic records were
removed. React Doctor scanned four affected presentation components with zero
errors and ten advisory warnings in the routing and budget panels. External
model quality and production provider readiness still require live acceptance.
## Current API configuration evidence — 2026-12-10

The routing panel shows completed provider attempts for the selected purpose and its current effective API configuration. The matching value identifies the configured provider, requested model, destination and single credential envelope or enabled key pool. It is an internal keyed digest and is excluded from Admin responses. Image API attempts use the same matching rules. Personal ChatGPT and Economy retain their separate diagnostics.

Observations from before the additive migration remain in monitoring. The routing panel has no current evidence until a real attempt matches it. Cache hits, denied budgets and other skips do not count as attempts. Changing endpoint or credentials invalidates the displayed match. The panel performs no provider calls.
