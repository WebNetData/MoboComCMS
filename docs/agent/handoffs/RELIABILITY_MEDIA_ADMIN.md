# Reliability, compatible audio and engineering continuity — 2026-10-23

## Trust seal previews in configuration history — 2026-12-04

Site's existing version history for `site.trust-seals.v1` uses the setting's
typed defaults and normalization. The authorized version-detail response
adds only a projection of the enabled seal titles and images for that exact
version. The preview uses the footer's seal strip, disables verification
links and sends no referrer for logo requests. An issuer that requires a
referrer may show the existing text fallback in the preview. The public
footer keeps the verification link and its issuer-required origin referrer.

The preview writes no setting, revision or audit row. Explicit restore keeps
the existing authorization, same-origin check, transaction and audit. Closing
the detail returns keyboard focus to its version. Opening another version
clears the previous preview before fetching it. The comparison table scrolls
in a named keyboard-focusable region. The trust seal comparison uses the
typed version data to identify additions, removals and changed fields, including
logo images, verification destinations and position. Each seal has a shared
row for before and after, keeping both values aligned when a name wraps.
The comparison projection omits URL values.

`owner-settings-history`, `configuration-history`,
`section-settings-history` and `admin-policy-history` passed against freshly
migrated isolated PostgreSQL as UID 1000. The expanded owner check verified
historical selection, normalized enabled logos, disabled/corrupt states,
permission denial, unchanged settings/revisions/audits after preview, and
explicit audited restore. The 125 scoped unit tests and the source,
architecture, security and locale checks passed. React Doctor on the two
affected components reported no errors and two maintainability/performance
advisories in history.

The Chromium baseline covered both themes at 390 and 1440 px. Early browser
runs identified a comparison table that could only be scrolled with a pointer,
raw seal data and a hidden mobile column. Independent review identified a stale
preview while a new version loaded. The final production build completed in
258.4 seconds. All four viewport/theme checks passed scoped axe and table and
document overflow checks. The final mobile dark and desktop light captures
were inspected. Chromium exercised a delayed failed request, image fallback,
no referrer, keyboard close and focus return, guest/member denial, cancel and
confirm restore, and the changed public footer. PostgreSQL held three retained
seal records, a latest restore revision, and three audited restores across the
three executed verification runs. Reverting the source changes restores the
prior history presentation without changing Setting or ContentRevision rows.

Continue `feat/reliability-media-admin-2026-10-23`, based on main68056743 (PR218).
On this machine it is `.mobocom/autonomous-foundation`; other clones use this
branch/current main normally. The older root contains separate owner work. Do
not replace this source with that tree or rebuild capabilities from its omissions.
Scenario: [SPEC](../../specs/reliability-media-admin/SPEC.md).

## Owners and contracts

### Journal notices

`journal/server/comment-notification-intents.ts` composes the existing Operations
enqueue primitive. Public auto-approval, staff approval and the AI-assisted staff
reply commit `journal.comment-published` with the comment change in one database
transaction. The AI-assisted path also claims the prior status and closes its
existing owner case. The worker calls the original comment notification service;
Inbox failures now propagate to Operations backoff/five-attempt failure handling.
Current publication and block rules, Inbox dedupe and its transactional channel
jobs remain. A partly delivered notice can retry without duplicate Inbox/channel
rows. No historical announcement backfill, new queue or identity system.

### Compatible audio

Public Media address remains `src/modules/media/server/library.ts`; private parts
remain under `library/`. Existing `/api/admin/media/library` adds same-process
commands `audio.inspect {assetId}`, `audio.create {assetId,revision,stream}` and
`GET ?view=audio`. Reads show the current manager's recent requests. Writes use
the existing actor, Origin, bounded JSON and a separate strict12/minute limit.
Only current Library managers (`media.manage`/`settings.manage` or full access),
not section authors, can process active public local Library videos.

Admin → Library → Settings owns `media.library.v1.compatibleAudio` (default false)
and `audioTimeoutSeconds` (default300, range30–420). Old settings clients preserve
these fields when omitted. Existing Media history includes them automatically.
Select a video, inspect its real tracks, choose a track and queue AAC creation.
The original is preserved; the new M4A is catalogued in the same logical folder.
Use its Library URL in the existing Cinema AUDIO link field, with the intended
access, and enable Cinema's existing separate-audio option. No automatic rewrite
of saved titles/links, remote fetching or video transcoding is added.

Installed ffmpeg/ffprobe run without a shell or inherited database/signing/provider
credentials, with local protocol/container allowlists, one encoder thread,
128kbps stereo48kHz output and a maximum declared duration of six hours. Intake
uses the existing Library size limit. A bounded private input copy, output
duration/codec/size checks, current authority/policy/source revision/fingerprint
and queue-attempt claims guard adoption. Temporary work is removed.
Adoption preserves Operations' lockedAt lease field; actual runQueue completion
is asserted, rather than only calling the codec helper directly. Registered
derivatives can be reused after an interrupted completion. An unregistered file
left by a process crash between file publication and database adoption is refused
for operator review, never overwritten or blindly purged. This is not a universal
codec/DRM service or an OS sandbox certification.

Deploy matching web/queue versions together: older workers retain unknown kinds
as FAILED. Fence/drain them before enabling the new work, and use the existing
Monitoring retry controls after upgrading. No database migration is required.

### Admin history and coverage

Livechat policy and section Maintenance join the same ContentRevision/history
owner adapter, strict transactional audit and optional If-Match contract. Existing
permissions remain: Livechat `support.chat`/`settings.manage`, module-gated;
Maintenance `settings.manage`. New clients send revisions and keep drafts on409.
Maintenance composes nested edits from fresh transactional state, preserving
other sections, other edited fields and future metadata. Its restore clears the
local maintenance cache. Chat histories contain policy only, not conversations.

`content/domain/history-forms.ts` is the shared UI address/label list for **21
named configuration owners**, not a permission resolver. History and the existing
Site Management directory use it. The directory can filter controls with history;
server guards still decide access. The multi-owner Extensions index deliberately
has no blanket history link; Business policy keeps its scoped card link.

This does not make arbitrary Admin forms or all component text restorable.
Orders/invoices/payments/wallet/stock, identity standing/ownership, provider
credentials, operational cursors and module lifecycle commands retain their own
audited commands. Additional safe configuration needs a named typed owner audit;
do not snapshot those states through a generic settings dump.

### Search measurement

The existing cap/index/ranking stay. `search-measure.cjs` now times the complete
JSON response, explains the current date/id scan, can save a local JSON report,
and always cleans up even if writing that report fails. `--catalogue=N` is an
explicit title-derived fallback, not visitor traffic. Existing `--real=N` replays
recorded queries. Both retain the local-only/scratch confirmation and rate limit.

A pg_dump/restore copy of the local database was served separately with all five
schedulers disabled.245 indexed documents,20 locally recorded queries, three
timed runs each after warm-up: request median18.32ms, p95 25.61ms, maximum33.94ms;
per-query medians12.04–24.87ms. Two catalogue-derived queries also ran. The clone
and its server were removed. These are development/local data, not public visitor
traffic, large-scale evidence or a production SLO. See [measurement](../../SEARCH-MEASUREMENT.md).

### DevStack

Pinned Graphify0.9.84 files/skills/privacy guard and Registry scripts are present
in this checkout for both project clients. Only Git-visible source code is indexed;
code-only extraction blocks network and excludes configuration/documents/secrets.
No global MCP config, app dependencies, scanner baseline or CI workflow changed.
Docker build context excludes nested tool dependencies and private `.mobocom`/
`.serena` state; an image build was not part of these checks.
Context7/Playwright and the existing JS TypeScript API are installed in the
separate locked `tools/devstack` prefix. MCP initialize/tools-list passed (2/25);
this is not a fresh model turn or provider/browser invocation through those MCPs.

Use `node scripts/check-devstack-config.cjs`, the existing supporting-skill
verifier, Graphify status/refresh/query/path/affected and the Registry benchmark.
The benchmark refreshes stale source, verifies the current optional-reader call
contract, dates its evidence dynamically and resolves its compiler from the
isolated tooling prefix. No estimated model-token savings. Current metrics and
limits: [DEVSTACK](../DEVSTACK.md). Old root scanner baselines are not assumed
valid for this checkout. Instructions route back here rather than duplicating
architecture in every skill.

## Executed evidence and limits

- Linux UID1000, no `.env`,129 empty-database migrations; existing example env
  templates are test fixtures, not loaded environment files.
- Eleven focused native PostgreSQL suites: journal-comment-notifications,
  journal-notification-intents, compatible-audio, admin-policy-history,
  section-maintenance, configuration-history, section-settings-history,
  content-management, moderation-rounds, player-subtitles and queue-jobs.
- Real AC3→AAC, original hash retention, current authority/default-off/stale source,
  invalid grant/stream/attempt, derivative reuse, child credential exclusion and
  signed-cookie legacy-settings compatibility assertions.
- Three isolated source faults were detected (ignored intent, missing audio
  manager check, omitted settings audit); source restored and native suites passed.
- Real localhost3000 Library settings/inspection/queue/worker/AAC playback,
  Maintenance stale409/draft retention/save/history, Chat save/history, directory
  filtering and direct Journal-only/support-only/foreign-Origin checks.
- Sixteen scoped1440/390 light/dark axe0/no-overflow views, screenshots inspected.
  The observed light active-day contrast failure was fixed without public CSS drift.
- React Doctor8 TSX:0errors/17 reviewed warnings; no suppression or global UI claim.

### Final local checkpoint

- `npm run check` passed:706 main tests,53 application/connected tests,4 backup
  tests and10 billing tests, with the existing type/architecture/security/i18n
  gates. The eleven native PostgreSQL suites above also passed separately.
- Final `next build` passed in the same non-root, no-`.env` Linux source snapshot;
  key final media/API/directory/test source bytes were compared with this checkout.
  This is a Next production build, not a deployed Docker image or production SLO.
- Gitleaks found no secrets in86 changed/new files. Scoped Semgrep's existing
  dynamic-code rule scanned26 production TS/TSX files, with no findings/errors;
  this limited scan is not a comprehensive vulnerability assessment.
- The final browser rerun included clearing the history-directory filter. All16
  themed views and actual AAC playback passed. Owned users/assets/jobs/versions/
  audit rows/bytes and private browser cookies were removed; changed policies were
  restored only against captured values. The app was restarted on3000.
- The isolated fresh migration/test database and search-copy dump were removed
  after validation. Wrong-database refusal for all three new optional suites was
  executed and passed before any connection. Existing owner databases remain.
- Current pinned DevStack/mirror verification,16 supporting skills/392 files and
  Graphify freshness passed. Registry4/4 static traces and11 owner tests passed;
  latest changed-source refresh27.880s, sampled process-tree working set
  1,028,677,632bytes, graph+cache23,994,052bytes. Agent token telemetry and a
  controlled Serena/CodeGraphContext comparison remain unavailable.

Raw local reports, screenshots and private fixture state stay ignored under
`.mobocom/reliability-evidence` and container `/tmp/reliability-*`. Native optional
suites require `mobocom_reliability_*`; guards and cleanup do not write to a wrong
database. No hosted Actions, push/PR/merge or deployment is part of this batch.

## Section maintenance HTTP status — 2026-12-05

A local production build on disposable PostgreSQL reproduced a status
mismatch during Forum theme acceptance. After the maintenance cache expires,
guest `/forum` and `/forum/t/:id` display the configured notice at the
requested address with `Retry-After: 3600`. The external HTTP response is
200. The proxy configures the same Next rewrite with status 503.

The 16.4.6 build runtime's `resolve-routes.js` rewrites to the
destination and carries response headers without forwarding the rewrite
status. Normal rendering starts the page response at 200. This explains
the behavior behind the isolated terminator. The Forum API closure
returns 503 as an explicit response. The maintenance content, visibility
rules and scoped bypass passed in Chromium.

The local TLS terminator forwards the plaintext Next origin's scheme for
rewrite tests. Forwarding HTTPS upstream to that plaintext listener produces
an unrelated local TLS failure before the notice. With the fixture origin
set correctly, the notice and 200 status are reproducible. The focused
receipt can be replayed via `var/platform-phase-0/forum-maintenance-probe.cjs`.

The maintenance transport owner remains `src/proxy.ts` with the existing
notice route and section policy. Restore the documented page status while
keeping the same URL, content, retry headers, CSP and scoped bypass. Validate
both section and site-wide notices behind TLS, API status and normal route
recovery. Deployment behavior has not been measured in this slice.

### Local resolution

The proxy now sends HTTP 503 with the existing maintenance document at
the requested URL. A fixed loopback request renders the notice. It
forwards presentation preferences, and the response uses the rendered
script nonce. HEAD has no payload. If the notice renderer is unavailable,
the response retains 503 and presents a short Persian RTL notice. The
section card now uses the site's surface and readable text roles in
both appearances.

The combined production build passed in 320.3 seconds. Two PostgreSQL
suites covered settings claims, authority and history. The transport
check exercised loopback admission, no forwarded session or bearer
credential, nonce transfer, HEAD and generic fallback. A Chromium run
behind local TLS verified four Forum notices and two whole-site
notices, 503 for pages and API, stable URL, CSP/body nonce agreement,
an active countdown, owner and Forum-manager 200, sign-in and readiness
availability, and recovery after reopening. The exact captures had no
scoped axe violations after correcting the dark card. See
`var/platform-phase-0/maintenance-status-browser/receipt.json`.
