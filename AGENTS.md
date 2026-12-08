# AGENTS.md — MoboCom — platform mandate 2026-10-10

Claude, Codex and delegated agents use the same [session bootstrap](docs/agent/SESSION_BOOTSTRAP.md), architecture, decisions and feature handoffs. Resolve the requested feature's authoritative checkout before editing; record every coherent development slice there before handing it off.

Use the repo-local `mobocom-*` skills for scoped workflows.

## Local development and release branches

- Use `dev` for development and `main` for releases. On the owner's Windows workstation, the existing `mobocom-app` container reads `dev` from `.mobocom/pay-sms-fee-share`. The project root holds `main`.
- Preview changes first at `http://localhost:3000` on the existing `mobocom-app`. Restart it with `docker restart mobocom-app` to sync the mounted source. Keep the existing container and PostgreSQL service. Do not create a separate development or test container.
- Show the local result to the owner before opening a PR from `dev` to `main`. Cut releases from `main` after the owner approves and merges.

## Non-negotiable repository invariants
- Audit current code before creating new architecture; repository truth wins.
- Continue incomplete work; do not rebuild capabilities that already exist.
- Preserve approved visuals and URLs of Homepage, Magazine, Music, Cinema (Movies/TV Series), Games, Software, Store and Community.
- Frontend design uses Figma SDS for tokens/primitives/compositions and React Doctor for affected React components, followed by actual browser/a11y checks; follow `docs/agent/FRONTEND_QUALITY.md`. Preserve MoboCom visual identity.
- Keep a modular monolith by default with explicit domain/public extension boundaries.
- Keep exactly one canonical MoboCom human Identity/UserId for all modules and future Messenger/mobile/desktop/web clients.
- CRM Contact is not the authentication identity; link explicitly when appropriate.
- Never duplicate shared Identity/AuthZ/Settings/Media/Search/Notifications/Engagement/Moderation/Jobs/Audit systems.
- Optional module disable preserves data and must not break Core. Install/activate/uninstall/purge are separate; trusted code uses normal build/deploy, declarative packages use validated host registries.
- Plugins/themes/modules have version/dependency/compatibility contracts; independent module themes use the existing registry and fallback. Themes contain presentation, not business rules.
- CMS + CRM are first-class integrated domains.
- Use Solution Packs/configuration for business variants, not code forks.
- Future Messenger/apps use stable versioned APIs/events and the same canonical identity.
- Production migrations are incremental/data-safe; update compatibility matters.
- Keep changes focused, typed, tested and diff-reviewed.

## Decisions in force
Owner decisions and reconciliation: `docs/agent/PLATFORM_DECISIONS.md`. Canonical architecture: `docs/agent/ARCHITECTURE.md`; focused contracts, evidence matrix and incremental roadmap are linked there. Read only task-relevant sections; the archived mandate is source material, not a replacement task.
- Focus: Store, Magazine, Games, Movies and TV Series, Music, Software, Community/Forum. VPN, resellers and the marketplace are set aside and stay switchable off.
- Preserve section-specific permission keys and current staff access; `cms.posts` is Magazine only. Advanced groups/capabilities/restrictions extend the same canonical AuthZ guards, never a shared cross-section permission or second resolver.
- Staff standing changes only through the staff guard; standing and role change together; staff without a role is full access.
- Managers per site section come from `/admin/section-managers`; forum ranks (admin, deputy, forum moderator) name access that already exists.
- Authors per section (magazine, film and series, music, games, software, Prompt Master) come from the same page: an author holds the section's author permission (`journal.author`, `cinema.author`, `music.author`, `games.author`, `software.author`, `prompts.author`), is held to the items they created by `requireContentScope`, and never deletes — their delete sends the item to the trash (`status` `TRASHED`) for the section's manager or the owner to delete or restore.
- Forum: section → forum → subforum; a section takes no topics; moderation is scoped with `inCategory`; follow, feed and reviews are composed from their owner modules. Its current visual design is now protected by the 2026-10-10 mandate.
- History: before launch a rule that changes a stored number is applied to everything already stored; after launch no update ignores or resets the past (recount from the stored events, or a data-safe backfill).
- Every pull request targets `main`; the owner merges and deploys. Done means a connected PostgreSQL check and, for anything visible, a browser check actually ran.
- Security floor: a limit that guards a secret is `rateLimitStrict`; a write to `/api` must show where it was made (a session cookie alone never writes; a tool sends `Origin`); scripts run by nonce, so an inline `<script>` takes `nonce` from `x-nonce` and inline event handlers do not run.
- Money rows (orders, invoices, payments, wallet, fulfilment, returns): the database holds their states and amounts. Change a state with a claim (`updateMany` on the state it was decided on, then the count), never an unconditional `update`; a new state or wallet row type needs a migration that widens the constraint.
- Content is written in the block editor (plugin `block-editor`, on by default) for pages and magazine articles. What is stored is the MoboCom document (`src/modules/editor/domain`), never an editing engine's output; `@wordpress/*` is imported only under `src/components/editor/gutenberg`; a new block is a registry definition, not editor code. With the plugin off the forms are the old editor again and every body is kept.
- The site is written in one language; translation is Google Translate's. No English title, excerpt or body fields on the pages and articles forms (the columns are kept).
- A section can be put in maintenance by itself (`/admin/maintenance`): visitors get the owner's notice, only full access and that section's managers see it. A new section with public pages joins `MAINTENANCE_SECTIONS`.
- Every migration is listed in `prisma/release-manifest.json`; owner decision2026-11-08 makes `.github/workflows/checks.yml` manual-only. Pull requests record scoped local checks and executed local browser evidence for visible changes; do not dispatch hosted workflows per PR. Owner decision after PR #147: hosted browser tests are manual only; do not repeat them automatically after local validation. A test must pass with no `.env`, on an empty database and as a user who is not root.
- A module past a few hundred lines is a folder of parts behind the same address; other modules import the address, never a part.

## Tool routing
- Exact text/symbol → `trs search`/normal exact search.
- Conceptual code location → Probe.
- Architecture/relationship discovery → local Graphify; confirm candidates with source/Serena, never infer runtime proof.
- Symbol references/semantic edit → Serena.
- Persistent work tracking → Beads when installed; otherwise the existing workstate.
- Verbose terminal command → `trs`.
- Architecture boundary/cycle → dependency-cruiser + existing architecture checks.
- API scenario → Hurl; API lint → Spectral; breaking API diff → oasdiff; independent consumer contract → Pact.
- DB/integration behavior → Testcontainers when useful; invariants → fast-check; critical test strength → Stryker.
- Frontend component → Storybook; React review → React Doctor; browser/E2E/visual → Playwright CLI; accessibility → axe/a11y.
- Version-sensitive library docs → Context7; frontend review → selected Vercel skills under MoboCom/SDS constraints; exploratory browser → isolated Playwright MCP.
- Security → Semgrep or Opengrep (one scoped engine) + Trivy; secrets → redacted Gitleaks; GitHub Actions → zizmor.
- Dead code → Knip; large structural refactor → ast-grep.

Use only relevant tools for the task. Do not run the full release stack after every edit.
Verified tooling, baselines, pins and activation: `docs/agent/DEVSTACK.md`.

<!-- mobocom-business-continuation:start -->
## Business experiences continuation

For business/Trustpilot-style experiences, read docs/agent/handoffs/BUSINESS_EXPERIENCES.md first and the business ownership section of docs/agent/ARCHITECTURE.md. Resolve the authoritative branch/worktree before editing: the implementation may be ahead of this checkout. Continue it; do not rebuild from missing files here. The handoff records verified checks and remaining work, not whole-feature completion.
<!-- mobocom-business-continuation:end -->

## Forms, held work and safety continuation

For the form builder, automation rules, staff queues, work that somebody holds (forms and tickets), SMS limits and the October 2026 safety review, read docs/agent/handoffs/FORMS_AND_OPERATIONS.md first. It names the owners, the rules that must keep holding, what ran and what is still untested. Extend the forms module; do not build a second form, payment or queue system beside it.

## Admin organization, staff roles and modular features continuation

For the Admin menu (areas, groups, labels, tabs), staff roles and member groups, or putting a feature in its own module, read docs/agent/handoffs/ADMIN_ORGANIZATION.md first: its rules (by job, never change an address or permission while moving a link, a switchable feature is a module whose code stays with its data owner, tabs from the filtered menu, roles in identity/domain/staff-roles.ts) and its ordered next slices. Continue them; do not invent a parallel menu, role or permission registry.

<!-- mobocom-engineering-skills:start -->
## Supporting engineering skills

For supporting UI/design, React, accessibility, browser testing, documentation or MCP authoring, first read `docs/agent/ENGINEERING_SKILLS.md` in the active MoboCom checkout and load only its relevant task skill. Existing module owners, SDS/MoboCom tokens, protected visuals and actual local validation remain authoritative; generic upstream stack/aesthetic preferences are not architecture decisions.
For requested interface design, styling, polish or redesign, use `unslop` with the relevant installed UI Skills (`baseline-ui`, `fixing-accessibility`, `fixing-motion-performance`), plus `ui-ux-pro-max` and selected Vercel React rules as needed. Follow `docs/agent/FRONTEND_QUALITY.md` and `ENGINEERING_SKILLS.md`; preserve approved MoboCom/SDS tokens and scoped layout. Other catalog skills stay task-specific.
<!-- mobocom-engineering-skills:end -->

<!-- mobocom-premium-design:start -->
## MoboCom frontend design and visual engineering

For work that creates, changes or reviews user-facing UI/UX, graphic assets, components, pages, dashboards or visual interactions, load [`mobocom-premium-design`](.agents/skills/mobocom-premium-design/SKILL.md) (`$mobocom-premium-design` in Codex). Follow the existing architecture and [frontend quality standard](docs/agent/FRONTEND_QUALITY.md). Reuse approved MoboCom/Figma SDS tokens and components, preserve protected surfaces, locales and contracts, and keep Unslop as the default design critique. Select companions for the current task only. Verify material UI changes in a real browser and record missing evidence explicitly. Scope minor fixes to the affected surface. Backend-only work stays on its existing route.
<!-- mobocom-premium-design:end -->

<!-- mobocom-pay-reliability:start -->
## Payment engineering

Use [`mobocom-pay-reliability`](.agents/skills/mobocom-pay-reliability/SKILL.md) for every direct or indirect change affecting payments, including shared services. For any affected payment UI, also use `mobocom-premium-design` with the existing SDS and Unslop routing.

Trace ownership, dependencies and impact. Reproduce bugs, establish the root cause and preserve an executable regression for each fix where practical. Verify existing and new behavior with synthetic fixtures, including applicable PostgreSQL invariants, races, authorization and browser flows. Obtain an independent review and record executed evidence in the [Pay handoff](docs/agent/handoffs/MOBOCOM_PAY.md). Protect financial history, tenant isolation, idempotency, atomicity and published contracts. Ambiguous evidence cannot credit a payment.

Critical failures or missing critical evidence block payment merge and release. Keep existing assertions intact. The [engineering gates](docs/agent/ENGINEERING_SKILLS.md#payment-quality-gates) describe the manual CI workflow and local checks. Production deployment, real-money tests and production data changes require separate authorization.
<!-- mobocom-pay-reliability:end -->

<!-- mobocom-whole-site-quality:start -->
## Whole-site architecture and administration quality (Codex + Claude)

- `docs/agent/WHOLE_SITE_QUALITY_STANDARD.md` is the cross-site quality contract for architecture, data, backend, APIs, public/admin UX, themes, plugins, security, operations and long-term extensibility. Read task-relevant sections before architecture, Admin, content, theme/plugin or cross-cutting changes; it does not override `docs/agent/PLATFORM_DECISIONS.md` or `docs/agent/ARCHITECTURE.md`.
- Audit the real checkout, its owner boundaries and active handoffs before proposing new layers. Preserve protected public visuals, existing routes, data, identity, permissions and module-off behavior. No second shared system or unrestricted Admin code execution.
- For each affected feature, define its owner, typed schema/relationships, page and form information hierarchy, permissions, editor/extension points, failure states, accessibility/RTL/responsive behavior and evidence-backed acceptance tests. Extend existing Admin builders, vocabularies and extension/theme registries, not parallel implementations.
- Whole-site work starts with read-only inventory + evidence matrix + target blueprint + phased vertical-slice roadmap; never interpret a broad architecture mandate as authorization to rewrite the full repository, deploy, purge data or change protected designs.
- For current whole-site architecture work, follow `docs/agent/WHOLE_SITE_EXECUTION_PROMPT.md`. After each slice, report actual files, executed checks, browser proof when UI changed, gaps and rollback, never claim unrun tests passed.

Scope and already-granted authorization come from the current user request. Read the adoption note before running a whole-site brief; use existing status documents and do not reopen approval for an authorized slice.
<!-- mobocom-whole-site-quality:end -->

## AI connection and Xray continuation

For Gemini/AI connection failures, encrypted AI settings or proxy deadlines, read `docs/agent/handoffs/AI_CONNECTION.md` first. Continue the existing AI client and Social egress owners; preserve explicit per-purpose routing, fixed host allowlists and root-helper ownership. Local fixtures do not establish destination-server or live-provider readiness.

<!-- mobocom-agent-orchestration:start -->
Follow [the shared agent orchestration](docs/agent/AGENT_ORCHESTRATION.md)
alongside SESSION_BOOTSTRAP and the existing mobocom skills. Keep small/sequential
tasks with the lead; delegate only independent bounded work with explicit file
ownership. In hierarchical mode, development and quality leads manage their own
workers and report to the project manager. Use verified client capabilities.
Shared architecture/workstate and required real evidence
remain authoritative for both Claude and Codex.
<!-- mobocom-agent-orchestration:end -->

# Hybrid Multi-Model Orchestration

## Authority and hierarchy
- Primary model: `gpt-6.2-sol/high`, acting as Chief Architect, Technical Director, Orchestrator, and final reviewer.
- External roles:
  - `development_manager` and `qa_manager`: `qwen3.8-max-thinking-agent`.
  - `development_worker` and `qa_worker`: `qwen3.8-max-agent`.
- Both Qwen models use validated model defaults; do not provide explicit reasoning parameters.
- Sol dispatches manager assignments. Workers report to the relevant external manager, and managers consolidate findings and artifacts for Sol.
- Do not use native subagents or agent spawning.


| External role | Model | Assigned work |
| --- | --- | --- |
| development_manager | qwen3.8-max-thinking-agent | Architecture analysis, development planning, complex debugging and technical supervision |
| qa_manager | qwen3.8-max-thinking-agent | Security analysis, quality assurance, test planning and initial review |
| development_worker | qwen3.8-max-agent | Backend/frontend/modules/themes/plugins, implementation, optimization and refactoring artifacts |
| qa_worker | qwen3.8-max-agent | Test artifacts, bounded source exploration, documentation and routine debugging |

## Bridge and runtime
- Existing runtime entrypoint: `%LOCALAPPDATA%/MoboCom/NexusBridge/start.cjs`.
- `run-cline.cjs` is mandatory for every launcher invocation.
- Local endpoint: `http://127.0.0.1:18765/v1`.
- Fixed upstream: `https://api.nexusapi.co/qwen/v1`.
- Never bypass the Bridge through raw Cline or Nexus calls.
- Do not add services or startup behavior, OpenCode, or hidden OpenAI fallbacks.
- Do not advertise or rely on unsupported `--approval-plan`. Keep `--auto-approve false`; never grant blanket privileges.

## PowerShell launchers
Use the following explicit commands, replacing `<task.txt>` with the assigned task-file path:

```powershell
node "$env:LOCALAPPDATA\MoboCom\NexusBridge\run-cline.cjs" --role development_manager --task-file "C:\path\task.txt" --read-only
node "$env:LOCALAPPDATA\MoboCom\NexusBridge\run-cline.cjs" --role development_worker --task-file "C:\path\task.txt" --read-only
node "$env:LOCALAPPDATA\MoboCom\NexusBridge\run-cline.cjs" --role qa_manager --task-file "C:\path\task.txt" --read-only
node "$env:LOCALAPPDATA\MoboCom\NexusBridge\run-cline.cjs" --role qa_worker --task-file "C:\path\task.txt" --read-only
```

Managers and `qa_worker` are read-only where applicable. Development workers may produce only explicitly named artifacts in the assigned isolated worktree. `--workspace` defaults to a separate scratch workspace; an assigned target worktree is tracked independently for patch artifacts.

## Verified split-execution workflow
- The active verified path uses bounded public source snapshots supplied by Sol.
- Qwen returns code, test, documentation, or review artifacts without tool calls.
- Sol reviews and applies only named files in an authorized isolated worktree, then independently executes and tests them.
- Direct Cline tests are not validated: old tests were generated and then independently passed by Sol.
- Desktop IPC in the installed isolated CLI returned “not configured”. This is the user-authorized split-execution fallback.
- Do not promise automatic writes or commands.

## Acceptance and evidence
Acceptance requires all of the following: the actual expected model; Bridge route and state evidence; process exit code and `run_result`; scoped files and diff; and independent test evidence. `completion_scope: cli_transport_only` and `task_verified: false` must never be interpreted as end-to-end success. Persist exact executed evidence and all gaps.

Do not automatically replay file-changing tasks. Allow at most one safe read-only retry, and only after verified no-change conditions. Use concurrency `1`, deadline `300`, circuit threshold `2` failures, and cooldown `60`.

## Repository and delegation constraints
Preserve main-domain routing, canonical identity, modular-monolith ownership, and all security contracts. Suitable analysis, implementation, tests, and documentation may be delegated, while Sol owns sensitive review, application, and actual execution fallback. Use small bounded contexts, avoid duplicate exploration, and execute serially.

Target workload is approximately Sol `10%`, Thinking `30%`, and Agent `60%`; these are workload targets, not guaranteed token ratios.

The legacy `configure-mobocom-agents.py --apply` command can re-enable native roles and must not be run for this Hybrid checkout.

## Owner's local development workflow — 2026-12-08

Use the existing Docker Desktop project `mobocom-local`, container `mobocom-app` (Compose service `app-current`), at `http://localhost:3000` for ongoing development and local review. Keep source changes in the authoritative Git worktree, synchronize and validate them in this same container, then commit/push and open a PR targeting `main`; the owner merges. Preserve its PostgreSQL, storage, environment and unrelated local changes. Resolve the actual source mount and pending overlays before restarting; do not recreate the historical `app` service or start a second development server. Follow the [local runtime continuation](docs/agent/handoffs/HOST_INSTALL_UPGRADE.md#ongoing-local-development--2026-12-08) for restart and source-parity details. Local review is not production deployment authorization.
