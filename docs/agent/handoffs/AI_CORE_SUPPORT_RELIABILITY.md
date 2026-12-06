# AI core, continuous support and GitHub update reliability

2026-11-07, from owner-merged PR372/main9760532b. [Scenario](../../specs/ai-support-update-reliability/SPEC.md),
[Persian operator guide](../../AI-CORE-SUPPORT-FA.md). Existing AI/Livechat/Updater,
Settings/Identity/Audit/egress/package verifier remain canonical. No schema or
dependency change, new shared platform service, production deploy or release.

## Observed response evaluation

Operations draft suggestions record validation on their existing AI invocation.
The outcome distinguishes a valid draft format, rejected output and source or
authorization changes discovered after the provider returned. Only the matching
successful invocation can be finalized, once. Support keeps the grounding
outcomes produced by the existing support owner. Draft validation does not
measure factual accuracy.

The AI monitoring screen compares observed checks by purpose, model and
transport. It displays the evaluated denominator, accepted and rejected
outcomes, cases needing clarification, excluded cases and missing outcomes.
Only API responses with both token counts and a configured model price enter
the cost estimate. Personal transports report unknown cost and cache hits
report no provider call. The report uses existing permissions and invocation
records and never sends a request to a provider. The API limits the display to
the 25 largest groups and marks truncation.

AI telemetry, management actions and usage suites passed on PostgreSQL 17
after all 296 migrations, as a non-root offline Linux user. TypeScript,
source, architecture and security checks passed. The broader 124-case
Linux AI suite passed after updating its old engineering repair fixture to
exercise the Package routing fence. React Doctor reported zero errors and
two advisories in the monitored components. Scoped Semgrep reported zero
findings on four files. The local production build passed. Chromium used
the real monitoring API and seeded PostgreSQL data with no provider call.
Guest access was refused and purpose filters worked at 1,440 px light and
dark, 390 px dark and 320 px light, with zero findings in four scoped axe
checks and no panel overflow. Figma was unavailable. The report uses the
checked-in MoboCom tokens. Browser evidence is in
`var/platform-phase-0/ai-evaluation-browser/`.

This slice covers observed support and reviewed operations responses.
Comparative live provider benchmarks remain unverified.

## Human feedback on reviewed drafts

The approved ticket workflow offers two ratings after a draft has a recorded,
successful format check. A 15-minute signed receipt binds the vote to the
current reviewer, review version, finding, target version and command. Editing
the draft, refreshing its targets or changing the selection clears the prompt
in the editor. Feedback applies to the draft as generated. Rating has no
effect on the ticket workflow.

The existing AI invocation stores the choice and the existing Admin audit
records the first vote. The write validates current scope and claims the
invocation in one transaction. An identical retry is accepted and a different
choice for the same draft conflicts. The feedback submission carries the
signed receipt and selection metadata without draft text. If operations answer
caching is configured, each cache hit has its own invocation and can receive
its own rating. Monitoring shows the counts separately from the format check
and estimated cost.

An additive nullable column and a PostgreSQL check preserve earlier invocation
rows and constrain ratings to successful operations drafts with valid format.
Roll back the application to hide the rating UI and preserve existing votes
in storage. Leave the additive migration applied.

The AI telemetry, management action and usage suites passed on PostgreSQL 17
with all 297 migrations, as a non-root Linux user. They verified the feedback
receipt expiry, draft and command binding, stale targets, repeat and conflicting
votes, rejection of extra text, one audit record, allowed database values,
the monitoring counts and separate cached draft observations. TypeScript,
architecture, source security invariants, schema parity and the release migration
manifest passed. The combined offline AI and autofill run passed 122 cases.
React Doctor reported zero errors and an advisory on complexity in the
reviewed action component.

The local production build passed. Chromium exercised the real review, draft,
feedback and monitoring endpoints with a synthetic provider and a dedicated
PostgreSQL fixture. It registered both choices by keyboard, kept focus on the
selected control and removed the prompt after editing at 1,440 px light,
390 px dark and 320 px light. PostgreSQL held two useful and one needs-changes
vote, and no ticket message was sent. The monitoring row displayed those
counts at 320 px. Guest writes were refused. Four scoped axe checks had zero
violations and the inspected panels had no horizontal overflow. The controls
use checked-in MoboCom tokens. Browser evidence is in
`var/platform-phase-0/ai-feedback-browser/`.

## Appearance signal in the management desk — 2026-12-05

Staff with `settings.manage` see an Appearance section in the existing
management desk. It counts saved Section palette choices that currently
inherit because the selected palette is unavailable. The same resolver
drives Studio and rendering. The desk exposes a number, fixed Persian
labels and the Studio link. A report carries no package identifier or
license details and requires no provider call.

Six connected suites passed on an isolated PostgreSQL 17 database,
including the management reader, scheduled review and action regressions.
The signed repository fixture checked zero for an eligible assignment,
one after certificate expiry, zero after renewal and omission for
unrelated permissions. On the exact 320.3-second production build,
Chromium revoked a synthetic grant, observed the new Appearance card
and verified its link to Visual Studio. The card had zero scoped axe
violations. Receipt and capture are in
`var/platform-phase-0/repository-section-browser`. Rollback removes the
Appearance indicator from the desk. Palette assignments and history are
owned by Studio and the existing package and repository modules.

## Findings and delivered scope

- PARTIAL AI visibility: the existing purpose registry already integrates Admin
  tools, personal ChatGPT, reviewed/direct operations and isolated engineering.
  New `ai/server/readiness.ts` resolves effective per-purpose configuration for
  the current admin, returns no credentials, does not refresh/probe/call models,
  and distinguishes configuration readiness from operational proof. Existing
  routing API/Admin compose it and link existing tools/skills/support owners.
- REGRESSED continuous support: old reply cap, broad human-word matching,25s
  race against a120s provider and permanent WAITING on failure stopped later
  turns. `livechat.v1.continuous` defaults true, including existing settings;
  explicit false keeps the old cap. Requests after transient failures or while
  waiting remain answerable; assigned human chats are exclusive. Conditional
  transactions bind a machine reply to its triggering message, current unassigned
  BOT/WAITING status and latest message. Fresh module/settings checks prevent
  late publication. Human handoff also claims status rather than overwriting a
  takeover. Public support stays platform-specific,16 turns/600 output tokens,
  per-account facts, current rate/Origin checks and no personal Admin quota.
- Weak hidden retry budget: Claude no longer silently retries/switches model;
  support respects its600-token budget without adaptive-thinking inflation.
  Provider error details cannot echo into the public answer or chat log.
- DISCONNECTED update egress: feed fetched directly despite the updates profile;
  package installs had no explicit GitHub path; Git fetched every tag and could
  wait900s twice. New updater network owner uses existing updates egress for
  bounded20s/2MiB JSON and manual fixed-host asset redirects. Explicit refresh
  opts package installs in; passive status stays offline. Git helper fetches the
  announced tag only with default120s attempts. Stable signed-package download
  is separate from installation, bounded300s/512MiB, checks original root-pinned
  publisher and selected version through existing private upload admission.
  Locked/unprivileged users cannot download; audit records admission, no root
  installation is started by download. Existing backup/helper/lock/data remain.
- UI retains current SDS/MoboCom controls/themes/URLs. Adds readiness/help links,
  continuous toggle, ticket link and explicit GitHub download/feedback. Widget
  text links only local path references; no browser-global render branch. Typing
  timer ownership/cleanup is explicit; operator failures now show feedback.

## Actual validation

Owned Linux Node22 UID1000, no dotenv, separate176-migration PostgreSQL database;
all provider/release payloads and users synthetic. No production data, paid model
calls, live GitHub credentials or actual installation used.

13 initial focused Livechat/readiness/update cases and six existing AI-purpose
cases passed; the added Claude budget/no-retry/no-model-switch case passed.
Native Livechat continuity/placement and GitHub signed-package checks passed.
The GitHub check is registered as optional: its root-pinned verifier/public-key
and signed9.0.0/9.0.1 fixtures are installed only inside the disposable host lab;
the check itself runs UID1000. It is not part of ordinary empty-DB CI without
that host fixture. Livechat continuity is self-contained in the default PG gate.
The latter uses actual Ed25519 verification, canonical unlock/scoped permissions,
database Audit, tamper and version-mismatch refusal and proves no install starts.
Focused Git helper tests passed for real stalled socket, proxy admission and
compiled-build retention. Type, architecture, source and security gates passed.
Final delta checks/source hashes and scoped security reports are retained in
ignored `.mobocom/ai-core-reliability/`; do not interpret initial results as proof
of a later modified file until the final receipt confirms its hash.

Actual browser: readiness/navigation/default continuous control; three answers
past a cap of1, transient provider error followed by successful next question,
explicit human request and AI while waiting; ticket route. Real password unlock,
explicit GitHub feed, real signed fixture admission and separate unclicked install
were verified. Feed503 retains the known release and releases the busy state;
customer direct AI-settings/updater calls are403. Four chat1440/390 light/dark
views and twelve affected Admin surface views have zero scoped axe violations,
no overflow or page errors. Synthetic screenshots were visually reviewed.
An early browser harness used an unsupported response clone, and its root-owned
failure marker could not be removed by the non-root preview; both fixture defects
were corrected. A later attempt to check optional setting-toggle persistence overlapped the final type process and exhausted the bounded preview memory; it timed out before navigation and is not claimed as passed. The task container was restarted without its preview and only the unfinished official type/gate commands resumed. Original services stayed running. No product security control was changed to pass the harness.

React Doctor initially detected the existing browser-global render branch and
typing cleanup ownership; corrected affected components now have zero errors,
27 reviewed existing warnings at that checkpoint. Final five-component Doctor has zero errors/29 reviewed warnings; scoped Semgrep and redacted Gitleaks returned zero findings/errors. Broad successful suites, release builds and hosted browsers
were not repeated. No claim of production network reachability or full autonomous
platform parity; host engineering remains its separately provisioned bounded path.

## Rollout and rollback

Owner merges/deploys. Installed1.7.7 scripts cannot pick up this fix before their
next update; use a newly versioned signed package manually for first adoption if
the old Git path stalls. Never replace published1.7.7 assets/tags. Root helpers
remain pinned and existing signature/backup checks are not bypassed. Private
repositories may still require operator repository access; no public secret form
or third-party download mirror was added. Downloads use only official GitHub
HTTPS hosts; proxy choice is the existing updates purpose.

Disable continuous mode to retain the old conversation cap; disable the AI/chat
module to stop its behavior while retaining data. Code rollback preserves current
keys/accounts/conversations/tickets and history; no reverse SQL/database restore.
No automatic campaign messages, deployments, wallet/payment/refund powers or
unrestricted host commands were introduced. Known provider/VM/systemd availability
and an installed worker remain operational prerequisites, not UI readiness claims.

## PR373 continuation: contextual AI and reported workflow failures

The reported run42397839688 had two failed source assertions in `npm run check`;
its production build and PostgreSQL/Redis jobs succeeded. Update the obsolete
`rateLimitHit` expectation to `await rateLimitStrict`, and replace the count of
`setStatus` calls with assertions for status announcements on the conditional
handoff. Native `livechat-continuity` now verifies WAITING on both visitor and
agent channels after the actual claimed database transition.

The next hosted run42400798787 also caught the new ManageBar visibility list
missing from the exact Magazine-permission source inventory. It is an existing
"any operational tool's section permission" entry point, not a cross-section
guard; register that reviewed consumer in `account-security.test.cjs`, retaining
the exact inventory and every section-specific negative assertion. Its targeted
Linux/non-root test passes. No runtime code changes in this follow-up.

The existing Admin layout lazily loads `components/admin/ai/Workspace`; its
entry and native modal live outside the responsive sidebar. This location was
corrected after the first browser pass exposed sidebar hiding on mobile. The
reused `Operations` component remains the implementation behind the existing
operational page and the inline desk. Builder and Engineering receive a bounded,
actor/tool-bound, ten-minute tab draft through `use-workspace-brief`; receiving
forms stay editable and never submit automatically. Public staff ManageBar
forwards a pathname only. See [scenario](../../specs/ai-workspace/SPEC.md) and
[operator guide](../../AI-CORE-SUPPORT-FA.md). No API/DB/queue/execution owner or
dependency was added.

Executed local evidence in `.mobocom/pr373-continuation`:

- Three targeted unit regressions pass; two connected checks (`livechat-
  continuity`, `ai-operations`) pass on a fresh176-migration database as UID1000
  without `.env`. Existing reviewed/direct execution and permissions are retained.
- Types, architecture, source, security and canonical knowledge checks pass.
  Final types/architecture/source were rerun only after the mobile/layout and
  Suspense corrections. A knowledge check reached the copied docs before their
  synchronization and failed; after synchronizing only that document, the
  knowledge-only recheck passed. Scoped Semgrep/Gitleaks have no findings;
  Windows scanner needed ordinary certificate-store access outside the sandbox.
- Doctor on affected React files: zero errors,32 reviewed warnings. Existing
  large layout/editor components and data-loading patterns remain; new lazy
  workspace composition is scoped and no diagnostic rule was suppressed.
- Actual Edge/Playwright: global page proposal and explicit review/application;
  Studio and same-page Builder handoffs without automatic calls; canonical design
  proposal applied and saved as DRAFT; engineering handoff across real panel
  unlock, honestly blocked without host tooling; section staff denied direct
  engineering/home design and visitor/customer denied operations. Public ManageBar
  excludes query data. Modal Escape restores focus;1440/390 light/dark scoped
  axe0 and no modal overflow; screenshots inspected. The first pointer save check
  timed out during the live preview; it is not claimed passed. The remaining flow
  completed with the actual keyboard save, without rerunning successful checks.

Only synthetic accounts/model responses were used; no real quota, customer
messages, host worker setup, release, merge, production change or workflow
dispatch. Engineering still requires an operator-installed worker and explicit
deployment approval. Code rollback removes these entry points while preserving
content, proposals, designs, accounts and history. Owner merges/deploys.
