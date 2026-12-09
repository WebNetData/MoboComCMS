# AI management desk — 2026-11-27

## Shared quotation follow-up — 2026-12-10

The CRM section now shows opportunities with a shared, open, unexpired
quotation and no linked order. The count is per opportunity. A direct link
opens the same predicate on the sales board, with the current assignment
scope, stage filter, stale filter and pagination. The signal reflects the
stored sharing and order lifecycle. Staff still check the latest customer
conversation before following up.

CRM and Store must be active. The server requires CRM access and
`orders.manage`. Managers can see all eligible opportunities and other staff
see their own assignments. The existing model evidence contains the count and
fixed diagnostic fields. Review history keeps the existing finding and link
format. This slice adds no schema change and sends no messages automatically.
Reverting the change removes the live signal and board filter. Saved review
findings remain visible through the existing review history.

Verification on 2026-12-10 used the existing `mobocom-local` application.
All migrations applied to a disposable PostgreSQL database owned by a
non-superuser. The checkout had no `.env` and checks ran as UID 1000.
The five connected suites for AI management, management reviews and
actions, CRM opportunities and quotation lifecycle passed. The new cases
cover distinct counts, permission and module state, shared and unshared
quotes, expiry, cancellation, order conversion, closed opportunities
and bounded model evidence. TypeScript, source, architecture and security
checks passed.

Actual Edge at 1440 px light and 390 px dark followed the desk link,
checked the filtered rows and toggled the filter on the sales board.
RTL, overflow, scoped axe and browser error checks passed. The restricted
staff fixture received HTTP 403 for the filter and saw no quotation signal.
React Doctor reported zero errors and three warnings in the existing board
component, including two guarded fetch state updates. The six runtime files
matched the checkout byte for byte. Browser fixtures and the disposable
database were cleaned up. The connected model response used a fixture.

## Stale CRM sales opportunities — 2026-11-28

Continue the AI management platform in `.mobocom/ai-crm-sales-signals` on
`feat/ai-crm-sales-signals-2026-11-28`, based on merged main `f2809e39`.
The desk and its review history show the count of open sales opportunities
that have spent at least 14 days in their current stage. Livechat CRM's
`crm-opportunities` owner shares the stale predicate and assignee/customer
scope with the sales board. Managers see all eligible opportunities and
other CRM staff see their own assignments. The link opens the same filter
in the existing board.

The aggregate uses the caller's transaction for scheduled and manual reviews.
The CRM section and schedule scope key stay stable. The model prompt receives
the count and fixed labels through the existing evidence projection. No
schema change is required. Reverting the code removes the live indicator.
Existing saved findings keep their outcome and link to the current board.

PostgreSQL 17 on an empty disposable database applied all 233 migrations.
The `ai-management`, `ai-management-reviews`, `ai-management-actions` and
`crm-opportunities` connected checks passed on Windows as a non-elevated
user without a checkout `.env`. The scopes tested include own assignments,
manager-wide visibility, disabled CRM, closed and recent opportunities and
the destination persisted by the due scanner. TypeScript, architecture and
security checks passed. React Doctor reported the page's existing
data-fetching advisory and zero errors.

Windows Edge opened the actual desk and sales board at 1440 and 390 px in
light and dark themes using generated NextAuth sessions for manager and
specialist fixtures. All four views passed scoped axe, RTL, overflow,
keyboard activation and the destination's filtered rows. The desktop
manager flow saved a snapshot and approved the finding with the same link.
The first browser attempt used a fixture token missing Admin session claims
and redirected to the dashboard. The corrected fixture passed. Screenshots
and the harness are in the checkout's ignored `playwright-report/`.
Checks used a local development server and no live model provider. The
preview and disposable database were stopped after verification. The
application and documentation changes are a local worktree diff.

The [shared quotation follow-up](#shared-quotation-follow-up--2026-12-10)
continues this work using the existing Store permission gate.

## Reviewed actions for Support, Store and Pay

PR [#517](https://github.com/WebNetData/MoboComCMS/pull/517) targets `main`
with the desk, scheduled reviews and reviewed actions. The tested action commit
`4f066360` follows review commit `9f6aa9d5` on the PR branch
`feat/ai-management-platform-2026-11-27`. It uses the review JSON from
migration `20270418120000_ai_management_reviews`.

- Support uses the current department and assignment rules. A reviewed public
  reply saves the message, workflow change, customer inbox event, audit entry and
  receipt in the same transaction. The internal note uses existing staff
  visibility. The optional model drafts generic Persian text using the
  operations route. Ticket contents and customer fields stay in Support.
- Store shows an online paid order waiting for fulfillment, its last job state
  and current specialist. Notes use existing private timeline events.
  Reassignment goes through the Store owner and current active specialist
  permissions.
- Pay shows the paid invoice and its last unconfirmed bot attempt as limited
  evidence. A confirmed assessment requires marking the external verification
  in the preview. The recorded result lives in review history and audit. Billing
  continues to own funds, payment state and bot delivery transitions.
- Each preview binds the selected command to the review version, current target
  version and scope. Execution rechecks those values in the owner's transaction.
  Receipt and audit are recorded together with the effect. A stale preview can be
  edited and saved against current data.

PostgreSQL 17 checks ran as UID 1000 without a repository `.env` after 231
migrations in an empty disposable database. Passed `ai-management-actions`,
`ai-management-reviews`, `ai-management`, `support-ticket-claim`,
`ai-operations`, `pay-bot`, `pay-shared-checkout` and
`pay-routing-operations`. The action checks include stale previews, both
internal notes, public reply and inbox deduplication, specialist assignment,
external verification for Pay and unchanged credit after assessment.
The model transport is a test double and the tests assert that it receives
no private ticket subject or customer email. No live model provider, bank,
or bot endpoint was contacted.

The production webpack build, TypeScript and runtime traces passed. Playwright
with Edge exercised the actual desk at 1440 and 390 pixels in light and dark
themes with full-access and support staff accounts. All four views passed draft
editing, explicit confirmation, receipt on reload, scoped axe and width checks.
The desktop run also verified Store assignment and the Pay external verification
control. Architecture, source, security, Semgrep and redacted staged Gitleaks
passed. React Doctor reported zero errors and two warnings about client-side
history loading and the action form's control flow.

Graphify refreshed 3,342 files, 21,422 nodes and 85,367 edges. Direct paths
from the review service to the Support and Store owners and from the target
projection to Pay's staff evidence were verified.

The pack can be reverted independently of the desk after deployment. Review
history and completed Support, Store and audit records remain in their existing
tables. Review the recorded receipts before any compensating action.

## Scheduled scope and review outcomes

The follow-up extends local commit `e9d66c9d`. The desk adds optional daily
or weekly checks, a manual snapshot, and pending, approved, dismissed and
completed finding states. The outcome or dismissal reason is stored on the
private review and the action is audited. The normal domain panels still own
order, content, ticket, Pay and Cloud changes.

The existing Operations scheduled queue calls the due scanner. It runs a
bounded batch and claims the schedule version/slot while recording review
evidence in the same Serializable transaction. Current account authority and
department scope govern reads. Access loss fences further scheduled reviews,
and a changed section/department scope hides earlier snapshots until the same
scope is restored. Previously scheduled grants are checked against session
revocation and Admin 2FA policy.

Migration `20270418120000_ai_management_reviews` is additive and in the
unreleased manifest. It creates the schedule and snapshot relations. Rollback
leaves the records in PostgreSQL. Scheduled scans use persisted signals without
an inference request. Interactive AI advice and native reviewed commands keep
their existing routes.

PostgreSQL 17 upgrade from the preceding 230 migrations passed. Connected
`ai-management-reviews`, `ai-management` and `ai-operations` passed.
The new check uses real NextAuth JWT and Prisma, tests one winner under
concurrency, denied scope/owner/Origin, version conflicts, recorded decisions,
and schedule stop after session revocation. TypeScript, schema parity, release
manifest, architecture and security checks passed. React Doctor reported two
fetch-in-effect advisories and zero errors.

Production webpack build and runtime tracing passed. Edge at 1440 and
390 px, light and dark, saved settings, captured a review, approved a
finding and reloaded its completed outcome. All four scoped axe and width
checks passed. The production internal queue endpoint was called twice for
one due review and committed exactly one row. The graph was refreshed and
validated at 21,337 nodes and 85,136 edges. The new code was exercised on
owned fixtures only.

Checkout `.mobocom/ai-management-platform`, branch
`feat/ai-management-platform-2026-11-27`, based on merged main `d55452a8`.
Owner asked for an AI management core, per-section oversight and advice,
MoboCom/SDS-based front-end design, and a Graphify map of the platform.

- `GET /api/admin/ai/management` reads 14 bounded section indicators.
  The existing Identity guard and module state hide ineligible sections.
  CRM follows the current manager/assignee permission, and support uses
  existing department scope. Individual source failure has an unavailable state.
- Optional POST requests use the existing AI Operations route, personal
  connection, budget and strict rate limit. Inputs contain fixed labels and
  counts. Advice is accepted only for evidence identifiers from the request.
  Actor, module state and evidence are rechecked before returning.
- Approval and operational writes stay with the existing AI Operations,
  Identity and domain owners. Deployment and live provider validation remain
  separate. No migration. Rollback is the application code revert.
- The desk uses the current Persian typography, Admin buttons and SDS semantic
  surfaces, radius and focus. OpenDesign and Open CoDesign inform a task-focused
  workspace. Designer Skills and oil-ui inform state/screenshot review.
  Anthropic frontend-design, Unslop and Theme Factory inform hierarchy and
  semantic colors in both themes. The supplied Figma implementation skill
  informs component-to-token mapping. A Figma file/nodes were not supplied.
- Graphify source-only corpus was validated after making the existing
  credential and secret exclusions agree with the adapter on case.
  [Map, paths and outstanding coverage](../AI_MANAGEMENT_PLATFORM_MAP.md).

## Executed checks

- PostgreSQL 17 with 230 migrations and Node 22 under UID 1000:
  `ai-management`, `ai-operations` and `ai-admin-operations` passed. The new suite uses real ticket
  rows and substitutes identity, limiter, module and model transports.
  It covers read scope, unavailable source, foreign Origin, module off,
  unsupported scope, model evidence validation and post-inference revocation.
- TypeScript, architecture, source and security checks passed. Scoped Semgrep
  and staged, redacted Gitleaks reported no findings. React Doctor reported no
  errors. The new page retains an advisory for loading data in a cancellable
  effect. The existing Admin layout has separate complexity and framework
  advisories.
- Final production webpack build and runtime trace check passed. Edge opened
  the production HTTPS preview at 1440 and 390 px in both themes. Full Admin
  and restricted Support identities received their proper reports; guest API
  access returned 403. The desktop entry used the actual Admin menu. Filter,
  refresh, unavailable, empty and error views passed. The browser used a
  synthetic model result for the advice state. Four captures passed scoped
  axe, width and page-error assertions. No live model or production data was used.
- Raw graph and browser evidence are retained in ignored local folders.
  The disposable service and credentials are removed after verification.
