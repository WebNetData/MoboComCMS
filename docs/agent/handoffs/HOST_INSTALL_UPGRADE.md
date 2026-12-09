## Wallet-funded subscription PR 580 closeout — 2026-12-10

Local acceptance passed for the wallet-funded checkout. Independent Qwen QA found no demonstrated blocker in the reviewed source. Semgrep 1.180.0 exited 0 with zero findings and errors over the 11 byte-matched inputs. The existing browser and PostgreSQL evidence applies to the same executable source. Original Docker data and sales-off settings were verified again. The owner retains merge control. Live bank and public sale remain outside this acceptance. [Evidence](../../specs/core-magazine-commercial/funded-checkout-validation-2026-12-09.json).

## Wallet-funded subscription integration — 2026-12-09

Historical checkpoint. The December 10 closeout above supersedes the earlier Draft gates.

Bounded local Wallet-funded subscription integration executed successfully using actual application HTTP/PostgreSQL and a simulated bank; actual salesOFF. Independent final Qwen review is unavailable (upstream failures), so merge readiness remains BLOCKED and PR must remain DRAFT. No live-bank or release claim. Final SAST CLI exit is also unverified after bounded timeouts; JSON0 is not a passed exit. Same mobocom-local/mobocom-app app-current atlocalhost3000 retains /src mount and original DB/env/storage; fixture-only bank override is removed on restore. Original financial hashes include Payment. Nested helpers explicitly synchronized after restoration. [Recovery/evidence](COMMERCIAL_MODULARITY.md#wallet-funded-subscription-integration--2026-12-09).

## Account license state reliability — 2026-12-09

Same mobocom-local/mobocom-app app-current at localhost3000 and existing read-only /src mount run the accepted license-state source. Negative/partial/positive lifecycles all restore original data/config before owned-fixture cleanup. Accepted positive proves same datasource/process/env/mount/financial hashes and recovery replay; nested test helper explicitly copied. [Source/evidence/recovery](COMMERCIAL_MODULARITY.md#account-license-state-reliability--2026-12-09).

## New customer subscription journey — 2026-12-09

The same mobocom-local/mobocom-app app-current at localhost3000 runs tested source7f8ce331 from `.mobocom/commercial-platform-onboarding-20261209`; /src remains the existing `.mobocom/platform-phase-0` snapshot. Docker became unavailable during run612592a4; its journal recovery exited0 and restored original data/config before accepted fresh rune74239a7. The accepted lifecycle proved recovery/cleanup replay, original financial hashes/counts, env/mounts and datasource. Owned fixtures removed; earlier owner backups retained. New nested helper explicitly synchronized. [Acceptance](COMMERCIAL_MODULARITY.md#new-customer-subscription-journey--2026-12-09).

## Customer receipt history runtime — 2026-12-09

Continue `.mobocom/commercial-platform-customer-20261209`, branch
`feat/platform-customer-receipts-2026-12-09`, from merged PR576/main35d72a63.
Tested source9643f58b uses the same mobocom-local/mobocom-app app-current on
localhost3000; read-only /src mount remains `.mobocom/platform-phase-0` detached
at the reviewed source. New nested test helpers explicitly synchronized.
Two fresh owned lifecycle runs passed functional checks and restored original
env/mount/data. The first run's images were rejected for full-page scroll/mask
capture behavior; eight stale images were removed. Final b92e26b0 captures reset
scroll and hide license text in addition to masks; corrected four customer views
were inspected. No real/API/customer key was exposed; fixtures were synthetic.
Original financial hashes/counts remain user17/role11/product23/order45/invoice68/
page6/license0/receipt0/WalletTx19/accounts2, migrations299. Price row absent,
salesOFF.5427 inputs matched,110 CRLF/LF-only and0 content mismatch at acceptance.
Owned databases/roles/cache/workspaces/nonce-labeled backup and PG snapshot removed;
existing owner backups/data preserved. No Compose recreation, seed or second server.
Later documentation/generated knowledge refresh leaves financial/UI code unchanged.
[Contract/recovery](../../specs/core-magazine-commercial/CUSTOMER_RECEIPTS.md) ·
[Evidence](../../specs/core-magazine-commercial/customer-receipts-validation-2026-12-09.json).

## Receipt acceptance runtime — 2026-12-09

Authoritative development source is `.mobocom/commercial-platform-receipts-20261209`,
branch `feat/platform-receipts-real-e2e-2026-12-09`, from merged PR575/main79512616.
Tested product/test source `2c511668` runs in the SAME `mobocom-local / mobocom-app`
(service `app-current`, localhost3000); later acceptance commits update docs and generated engineering-knowledge text only.
The existing read-only `/src` mount remains `.mobocom/platform-phase-0`, detached at
the reviewed source. Old branches/worktrees/owner modifications remain preserved.

The maintained real E2E driver temporarily used a private one-file startup Git overlay
and synthetic-only environment, UID1000/owned PG role/database/cache/storage, then
unconditionally restored original env/mounts/data. Actual HTTP money flows, forced
post-browser cleanup and stale cleanup replay passed. The private overlay is not in
this feature branch. Its nonce-labeled temporary backup and owned DB/role/workspace
were removed after verified restoration; earlier owner backups remain untouched.
Original counts user17/role11/product23/order45/invoice68/page6/license0/receipt0/
WalletTx19/accounts2 and all six financial hashes stayed unchanged; migrations299,
price row absent/defaultsalesOFF. Source parity5419 inputs,112 CRLF/LF-only and0
content mismatches; new nested test helpers explicitly synchronized (startup only
copies root scripts). No seed, second server, Compose recreation or real sale.

[Driver/recovery contract](../../specs/core-magazine-commercial/RECEIPTS.md) ·
[Executed acceptance](../../specs/core-magazine-commercial/receipts-validation-2026-12-09.json).

## Subscription checkout runtime — 2026-12-09

The owner-approved same `mobocom-local / mobocom-app` now uses a clean detached
snapshot in the existing read-only `/src` mount `.mobocom/platform-phase-0` from
`feat/commercial-platform-checkout-2026-12-09`. Its former branch/head is preserved
in the private runtime-before receipt. Startup now sees merged PR574/Pay source plus
the checkout implementation; the old two-file overlay procedure below is superseded
for this snapshot. Source authority stays `.mobocom/commercial-platform-checkout-20261209`.
Do not reset or replace other worktrees, recreate Compose `app`, or start another server.

Before migration299, a new readable PostgreSQL dump and storage archive were kept
in `mobocom-local-checkout-backup-20261209-015947`. Container ID, loopback3000 binding,
Compose service `app-current`, environment and volumes remain. The controlled restart
copies source and generates Prisma before Next listens; probes during that copy
failed transiently and were not treated as application feature success/failure.
Final source/hash/data/HTTP checks are in the commercial acceptance receipt. Text
line-ending-only parity differences are recorded separately from content mismatches.
No database/storage recreation, seed, scheduler activation or sale activation.

[Contract and recovery](../../specs/core-magazine-commercial/CHECKOUT.md) ·
[Actual acceptance and explicit limits](COMMERCIAL_MODULARITY.md).
Rollback retains migration299, financial history, receipts and licenses; disable
sales and select compatible source. Never automatically restore old customer data.

# Ubuntu host installation and recovery continuation — 2026-10-31

## Private operator UI source sync — 2026-12-09

The same `mobocom-local / mobocom-app` now runs the two reviewed Repository UI
files from `.mobocom/commercial-platform-operator-20261208`. The original `/src`
mount remains unchanged; a bare restart recopies the older source. Before restart
resolve the owner-merged main or the authoritative task worktree, then resynchronize
the named files and verify parity. The private helper
`.mobocom/commercial-operator-20261208/refresh-ui.py` performs this bounded two-file
sync without changing environment, database, storage or container identity.
It is a local receipt/tool, not a public installer. Follow the [verified slice](COMMERCIAL_MODULARITY.md#private-subscription-operator-interface--verified2026-12-09)
for checks and rollback. Never recreate the historical Compose service `app`.

## Ongoing local development — 2026-12-08

The owner selected this workflow for future development: keep the current local
Docker environment, apply and review each source slice there, run its scoped
checks, then commit/push and open a PR to `main`. The owner retains merge control.
Source remains in the authoritative Git worktree; container-only edits are not a
development handoff. Preserve existing source changes, PostgreSQL, storage and
environment. Tests for changed behavior and real browser checks for visible work
precede PR readiness; use the existing task-specific quality gates.

Current Docker Desktop group is `mobocom-local`, container `mobocom-app`, Compose
service `app-current`, bound only to `127.0.0.1:3000`. PostgreSQL remains the existing
`mobocom-postgres` on `mobocom-local_default`. The source mount is currently the
read-only `.mobocom/platform-phase-0` worktree. The prior application container is
retained, stopped, as `mobocom-app-before-local-group-20261208-174913`; the older
rollback container and verified backup also remain. No database or storage was
recreated during the group change. The historical Compose service `app` names an
older rollback: do not run the base Compose `up app` to update the current app.

To start stopped existing containers, use `docker start mobocom-postgres mobocom-app`.
Before a controlled app restart/update, inspect the current source mount and
resolve the task's authoritative branch. Startup copies `/src` into `/app`.
The reviewed Pay stylesheet currently comes from the separate
`.mobocom/publish-pay-landing-20261208` branch as a presentation overlay; preserve
or deliberately refresh it after startup until that source is integrated.
Synchronize named changed files from the task worktree into the current container,
verify source parity and then run the checks; do not treat a stale overlay or a
container filesystem edit as a committed implementation. Keep only one heavy
development server running. Changes needing dependency/schema updates require
their existing controlled local preflight and data-safe workflow.

Actual start verification returned HTTP 200 for live/readiness, home and Pay;
seed was skipped, environment/mounts matched and the database container ID stayed
the same. Those are the previous start checks, not newly executed feature tests.
Private non-secret receipts: `.mobocom/pr-fixes-20261208/local-group-start.json`.
The latest subscription/layout corrections are in PRs #571 and #573 and the
external Qwen policy in #572; publishing those PRs is not evidence that the owner
merged them. Current source and merge state must be verified before the next task.


## Local Docker Desktop source update — 2026-12-08

Owner authorized updating the existing local `mobocom-app` on port 3000 before
continuing commercial development. The active source is this worktree,
`.mobocom/platform-phase-0`, branch `feat/commercial-core-magazine-2026-12-08`,
HEAD `4eed6b0ca7f5a2363687a7172887c3ae70c461ee`, including the existing uncommitted
subscription implementation. The previous container used `store-professional`
and package version 1.7.38. The new running package is 1.7.39; its lockfile matches
this checkout. All pre-existing source/root bytes were verified unchanged before
these two tracking-document additions. No product implementation was edited.

The existing image is retained with independent dependency/cache volumes, a
read-only `/src` bind and the same environment and storage as the previous app.
Only `127.0.0.1:3000` is published. The managed Compose project is now
`mobocom-local-current`, reusing the existing local PostgreSQL network. Seed,
background jobs, backup and subscription schedulers remain disabled. Docker
Desktop software, global configuration and production were not updated.

Executed evidence:

- Candidate `npm ci`, extension/Prisma generation, schema parity, money schema
  invariants, release-migration manifest, 18 focused unit tests as Linux user
  `node`, and full `tsc --noEmit --incremental false` passed.
- PostgreSQL advanced from 294 to 298 migrations, with no failed/pending migration
  or checksum mismatch (standard LF/CRLF variants considered). User/product/order/
  invoice/page/license counts stayed 17/23/45/68/6/0. No seed or fixture was applied
  to the application database.
- HTTP live/readiness, home, Magazine, empty guest session and Admin entry returned
  expected responses. Direct Chromium at `http://localhost:3000` rendered home and
  Magazine, opened the menu with Enter, received HMR frames and redirected guest
  Admin access to login with no runtime page errors. A separate rendered snapshot
  confirmed the mobile/password login controls. No login or SMS was submitted.
- The maintained isolated subscription connected test failed its last legacy
  fixture: the license email is null, then the fixture searches that email. A
  diagnostic copy populating only that synthetic email passed the full sequence;
  the maintained test/source remains unchanged and is **not** reported green.

Private Docker volume `mobocom-local-backup-20261208-1530` contains the PostgreSQL
custom dump and `storage.tar`; the dump was fully decoded with
`pg_restore --file=/dev/null`. The original stopped container remains
`mobocom-app-rollback-20261208-1530`. Never start both development servers together:
the candidate recorded `oom_kill=1` and peak 8,437,100,544 bytes while the old app
used about 4.229 GiB. Stopping the old app resolved that observed resource conflict.
The final app ran alone, approximately 7.7 GiB of the 11.53 GiB Docker allocation
after browser checks. Existing missing demo assets returned 404 on both versions.
Earlier guarded/127.0.0.1 browser runs stalled; the direct canonical localhost run
passed. The precise contribution of interception versus origin was not isolated.

Durable ignored evidence/configuration is in the repository root's
`.mobocom/local-docker-update-20261208/`: `report.json`, source manifests, redacted
logs, browser receipts/screenshots, resolved override files and `update.py`.
Qwen Thinking supplied planning/independent review and Qwen Agent drafted this
handoff through the validated Bridge; Sol executed and verified the operations.
There was no native subagent, commit, push, hosted workflow or remote deployment.

Rollback from the repository root:

```powershell
python .mobocom/local-docker-update-20261208/update.py rollback
```

The helper verifies the retained container ID, stops/retains the new app under a
failed-container name and restores the original name/startup. It never restores
the database automatically. Additive columns/tables remain. This is a local
development preview, not production release certification. Continue the existing
commercial subscription slice and correct/verify its maintained legacy fixture
before claiming that connected suite passes. Ordinary Docker Desktop restart of
the current container retains the chosen source. The historical Compose override
for `store-professional` must not be used to replace it unintentionally.

## Update disk space and snapshot retention — 2026-11-11

Branch `fix/updater-disk-space-2026-11-11` from main `c66753c5` (v1.7.16).
Scope/spec: [disk space and snapshot retention](../../specs/update-build-safety/SPEC.md#disk-space-and-snapshot-retention--2026-11-11).

Owner report: `/opt/mobocom` held about 51 GB, mostly `.mobocom-build.*` left by
earlier updates. The v1.7.16 update stopped in `npm ci` with ENOSPC; the Git
rollback failed on the full disk, and the site stayed up only because the old
process kept running.

- `deploy/ubuntu/update-space.cjs` owns disk checks and retention (`list`, `ensure`,
  `prune`, `discard`). It runs as the service user; no root helper or sudo rule
  changed.
- `git-build.sh`: `git_build_prepare <commit>` exports without checkout; each
  directory has `status` and `target-commit`; `git_build_switch [branch]` moves the
  checkout only after validation; `git_build_discard` removes a never-adopted
  candidate.
- `self-update.sh` and `update.sh`: `ensure` before backup; build → validate →
  switch → adopt → restart → health → `healthy`; prune to policy after success. A
  build failure leaves HEAD, `.next` and `node_modules` as they were and needs no
  rollback writes. Its state is `rolled-back` with «سایت و کد آن دست نخورد», or
  `failed` when owner work appeared.
- `package-update.sh`: status marks, and `ensure` through the installed app's copy
  of the tool when present; otherwise the old `df` floor.
- Server Panel: `GET /api/admin/server/updates?view=space` and POST
  `space-prune` (audited), card «فضای نسخه‌های قبلی» on `/admin/updates`.

Executed evidence:
- `scripts/updater.test.cjs` in `node:22` (Linux, non-root `node` user, full
  tree from the branch snapshot): 52 pass, 1 fail. The failure, the package-feed
  case, cannot load `@prisma/client` in that bare container; it fails the same way
  on unchanged main (44 pass, 1 fail).
- New cases: ENOSPC in npm ci for both entry points (HEAD, reflog, build and
  dependencies unchanged, no stop/restart, candidate removed); short disk stops
  before backup; post-success retention (keeps the current, adopted, partial and
  other-kind snapshots, removes the others and trash); rolled-back marking; lock,
  incomplete-install and symlink protection; discard guards; `ensure` oldest-first
  only while short.
- On Windows Git Bash the same file is 51 pass, 2 fail. Both failures (`mv` shim,
  host backup) also fail on unchanged main there.
- `tsc --noEmit`: no errors in the changed TypeScript files.

Not verified: `package-update.sh` by execution (its host test skips outside a
full host; syntax only), the panel card in a browser, a real ENOSPC on a real disk,
and the first update on the owner's server. An update runs the installed scripts,
so these protections apply from the update after the one that installs them.

Owner recovery for the current server (manual, once): check that no update runs
(`ls /opt/mobocom/app/storage/update/lock` must not exist) and that
`/opt/mobocom/app/.next/BUILD_ID` exists. Then keep the newest `.mobocom-build.*`
whose `before/.next/BUILD_ID` exists and remove the older ones. After this
version is installed, the panel card or
`sudo -u mobocom node /opt/mobocom/app/deploy/ubuntu/update-space.cjs prune /opt/mobocom/app`
applies the same policy.

## Preserve Git-update compiled artifacts — 2026-11-05

Branch `fix/retain-update-build-2026-11-05`, from merged main `dc263fbd` (PR357).
Scope/spec: [Git update build retention](../../specs/update-build-safety/SPEC.md).

Owner report: the manually published1.7.5 update exhausted the4096 MB V8 heap;
rollback failed and systemd looped on a missing `.next/BUILD_ID`. Server:3.8 GiB RAM,
4 GiB swap,49 GiB disk free, service user `mobocom`, app `/opt/mobocom/app`.
Operator was instructed to stop the loop, add a separate temporary4 GiB swap file,
build with6144 MB heap and restart only after build success plus a nonempty BUILD_ID.
The owner subsequently supplied `systemctl is-active mobocom` = `active` and actual
`GET http://127.0.0.1:3000/api/health/ready` = HTTP200 with
`{"ok":true,"database":"ready"}` at2026-11-05 18:37:01 UTC. This confirms app/database
recovery through loopback; public HTTPS was not independently verified. Commands
were run by the owner, not through a remote session here.

- Shared `deploy/ubuntu/git-build.sh` is sourced before checkout replaces scripts.
  Both Git updaters build tracked source in a private sibling; npm/build cannot
  replace active `.next` or `node_modules`. Candidate BUILD_ID, clean HEAD/worktree,
  app-parent write access and existing service-stop permission are checked.
- Adoption stops the service and retains both original directories. Guarded
  rollback restores those exact directories without npm/build. Partial move failure
  is compensated. Missing installed build requires manual repair before updating.
- `next.config.js` enables `experimental.webpackMemoryOptimizations`; no check is
  disabled and no dependency is upgraded. Actual Next16.4.2 production build passed
  with4096 MB heap in the isolated6 GiB validation container. This does not guarantee
  that heap is sufficient on every host.
- Source checkout still occurs before compilation; this is not zero downtime.
  Private `.mobocom-build.*` directories are deliberately retained for operator
  recovery and consume disk. No automatic data/schema rollback or cleanup.
- First adoption: an update executes the installed scripts. An old1.7.5 script
  does not gain these protections during its current run. Repair the existing
  build and provision adequate capacity first. Legacy stop permission comes from
  the trusted `updater-install.sh`; no added sudo privilege or root-helper change.
  Keep already published1.7.5 assets/tag immutable; publish a later version for
  these changes through the normal owner release workflow.

Executed local evidence (Linux Node22, UID1000, isolated source without `.env`):

- Final `npm run check`:890 site tests,53 architecture,4 review,13 money tests;
  TypeScript, generated files, source/schema/security/migration checks passed.
  The updater/installer group has60 tests, including7 new regressions covering
  retained bytes, no second compile, invalid builds, owner edits, partial adoption
  and missing stop permission. Bash syntax checks passed for all three scripts.
- Two deliberate isolated faults were detected: building in the active app and
  skipping artifact restoration. The source used for final validation was intact.
- All171 migrations applied to dedicated PostgreSQL. Actual signed-package
  connected suite passed with a root-owned synthetic Ed25519 publisher key,
  real native database, authentication/Origin, streaming limit and audit checks.
  Fixture setup initially failed on absent tooling then the intended root-key
  ownership guard; it was provisioned correctly without weakening the check.
- Production `build:postgres` passed,822 runtime trace manifests, runtime storage
  excluded. A real production bundle and native dependencies were then moved by
  the actual helper and restored by it: both runs returned HTTP200 readiness with
  database ready and delivered a compiled static JavaScript asset, without rebuild.
  The fixture first rejected invalid HTTP production configuration as designed;
  final run used HTTPS configuration. No visible UI change or browser claim.
- Local Semgrep host-operation rules:0 findings on5 changed code files (3 applicable
  rules). Redacted Gitleaks:0 leaks. Windows sandbox initially prevented certificate
  access; rerun with certificate-store access passed. ShellCheck was unavailable;
  bash syntax, executed regression tests and manual diff review provide shell proof.

Ignored evidence: `.mobocom/update-safety/` (full check/build/security/relocation
receipts). No production deploy, hosted workflow dispatch, release/tag mutation,
database schema change or external message was performed by this fix.

## Xray profiles per purpose from the Server Panel — 2026-11-04

Owner: enter Xray configs from Admin and choose which config each job uses. Branch `feat/xray-profiles-2026-11-04` from
main `dce11c77`; extends the existing social-proxy owner (social module + Server Panel), no second proxy system.

- **Purposes** (fixed in two places that must agree): the root builder `deploy/ubuntu/xray-config.cjs` `PURPOSES` holds the
  Xray domains each purpose may reach; `src/modules/social/domain/egress.ts` `EGRESS_PURPOSES` says which site requests
  belong to it. `telegram` (api.telegram.org), `instagram` (Graph API), `updates` (github.com, githubusercontent.com,
  used by the updater's git fetch), `ai` (OpenAI, Anthropic, the Gemini host only, OpenRouter, Groq). Everything else
  through the proxy is dropped; requests without a routed purpose go out directly as before.
- **Profiles**: up to 8 named outbounds (`p1`…`p8`), links encrypted, in Setting `egress.proxy.v2`. Until the panel
  saves it, the first setting `social.proxy.v1` reads as profile p1 for Telegram/Instagram when it was on.
- **Root helper**: builder version 2 accepts `{version:2, profiles, routes}` and still takes the single outbound of
  version 1. `mobocom-xrayctl status` reports `builder`; new `check` action tests without changing what runs. Root files
  are installed by `xray-install.sh` only, so an updated site keeps builder 1 until the operator runs
  `sudo bash /opt/mobocom/app/deploy/ubuntu/xray-install.sh` (or the installer again). With builder 1 the panel applies
  only one profile shared by Telegram/Instagram and says what to run for the rest.
- **Users**: `egressFetch` (alias `socialFetch`) chooses per host; the AI client (OpenAI-compatible fetch and the Anthropic
  SDK's `fetch` option) uses it. The panel writes `storage/update/git-proxy` while `updates` has a profile;
  `git-fetch.sh` uses it when `UPDATE_GIT_PROXY` is not set (validated the same way).
- **Panel** `/admin/server/proxy` («پروکسی Xray»): core status and builder warning, profiles (add, rename/replace, reveal,
  remove; removing sends its purposes direct), a select per purpose, apply, and a per-purpose connection test. API ops:
  `profile | remove | routes | test | reveal`, behind the unlocked Server Panel; audit names profile ids and protocols, never links.
- **Evidence** (Linux, Node 22): `scripts/social-proxy.test.cjs` 11/11 (builder v2 rules and nine refusals, domain rules,
  legacy conversion, helper payload for builder 1/2, egress per purpose, git proxy file read and validated, xrayctl status
  and dry `check`). Real Xray 26.10.31 (pinned archive, hash checked): both v1 and v2 configurations `Configuration OK`;
  a running Xray with two recording upstreams sent Telegram to p1, GitHub/OpenAI/Gemini to p2, and dropped
  graph.facebook.com (no profile), example.com and storage.googleapis.com.
- **Not verified**: a real VLESS/Trojan server, the owner's server, the panel in a browser against a live helper.

Field report from the owner's server (Git install at `/opt/mobocom/app`, service user `mobocom`, installed commit
`5bdc7c93`, updating to v1.7.2 from `/admin/updates`). Three defects in the updaters, each reproduced here:

1. **Build-written files blocked the update and the rollback.** `next build` rewrites `next-env.d.ts` and
   `tsconfig.json` (Next 16: `import "./.next/types/routes.d.ts"`, `jsx: react-jsx`, `.next/dev/types`), and
   `scripts/generate-extensions.mjs` rewrote `src/extensions/generated/catalog.ts` (the committed copy was stale: no
   `hosting`) and `src/themes/generated.css` (committed with CRLF from Windows). A clean v1.7.2 checkout on Linux shows
   all four changed after `extensions:generate` and `next typegen`. `self-update.sh` refused the update ("تغییر محلی
   وجود دارد"), and after a failed build it refused its own rollback (`rollback failed` within a second).
2. **The panel build had Node's default heap.** The installer, `update.sh` and `package-update.sh` pass
   `--max-old-space-size=${BUILD_MEMORY_MB:-4096}`; `self-update.sh` did not, and the owner's build ended with
   "JavaScript heap out of memory" at ~1.9 GB.
3. **The fetch had no time limit.** On the owner's network a fetch from GitHub stalled for 15+ minutes with no output,
   then once ended with `curl 92 … HTTP/2 stream … CANCEL` / `early EOF`.

Fixes on `fix/updater-build-files-2026-11-04` (from main `d3afd4b6`):

- `BUILD_WRITTEN` (same list in `self-update.sh` and `update.sh`, a test keeps them equal): before the clean check,
  after every build and before a rollback, a difference in these paths is saved as
  `storage/update/build-files-<time>-<random>.patch` and the committed files are restored. Any other change (tracked or
  untracked) still stops the update untouched.
- `self-update.sh` builds with `BUILD_MEMORY_MB` (default 4096, validated) and runs `npm-registry.sh` and
  `prisma-engines.sh` like `update.sh`.
- `deploy/ubuntu/git-fetch.sh` (new, used by both scripts and the `mobocom` command when present): stops below 1 KB/s
  for `UPDATE_FETCH_STALL` s (60) or after `UPDATE_FETCH_TIMEOUT` s (900), retries once over HTTP/1.1, takes an optional
  `UPDATE_GIT_PROXY` from `/etc/mobocom/mobocom.env` (validated, never printed), and names the proxy and the Git-bundle
  route when it gives up. The `mobocom` command's fallback for older checkouts prints a line and has the same limits.
- The generator writes LF only (theme CSS is normalised) and `npm run extensions:check` (first step of `npm run check`)
  fails when the committed generated files are not byte-identical to its output. Regenerated: `catalog.ts`, `generated.css`.

Evidence (clean LF tree, Linux, Node 22, check container): `scripts/updater.test.cjs` 34/34 three times in a row,
including four new tests: build heap (4096 default, 6144 override, invalid value refused before any change); build-written
files left over, rewritten by the build, and present when the new version fails (panel and CLI rollbacks both complete;
an owner edit beside them still stops the update); a silent HTTP server makes the panel update fail in seconds with the
HTTP/1.1 retry and the bundle hint in the log; the helper refuses a malformed proxy and never prints a proxy password.
Against main's scripts the heap and build-file tests fail, and the old fetch was still hanging after five minutes.
`extensions:check` passes on the clean Linux tree, and running the generator there changes nothing.

Limits and next steps:

- The update **to** a version runs the **installed** version's scripts. Updating a 1.7.2 site to the release with these
  fixes still uses 1.7.2's `self-update.sh`: before it, restore the four files (`git checkout -- next-env.d.ts
  tsconfig.json src/extensions/generated src/themes/generated.css`) and either use `sudo mobocom update X` (update.sh
  already has the heap) or put `NODE_OPTIONS=--max-old-space-size=4096` in the environment file for that run (the service reads that file
  too, so remove it afterwards). On a
  filtered network use the Git bundle or the operator's own proxy (`git config http.proxy`). From then on the fixes apply.
- The site's own Xray proxy (`127.0.0.1:10809`) routes only Telegram/Instagram domains; GitHub through it would need a
  reviewed change to `xray-config.cjs` (an "updates" route for github.com/codeload) and a panel setting. Not done.
- A Git install still has no `.mbrelease` upload in `/admin/updates` (package installs only). Not done.
- The owner's server run of these fixes is not verified here.

## Social-network proxy (Xray-core) — 2026-11-04

Branch `feat/social-proxy-xray-2026-11-04` from main `5bdc7c93`, plus the `xray-core` branch (Xray v26.10.31 official linux-64 and arm64-v8a archives with their `.dgst`, 31 MB). The decision is in PLATFORM_DECISIONS.

**Source**

- `social/domain/xray-link.ts`: the parser.
- `social/server/egress.ts`: `socialFetch` and `viaProxy`. The latter uses core `http`/`tls` with no new dependency; note that `agent` must be absent, because with `agent: false` Node ignores `createConnection` and connects directly.
- `social/server/proxy.ts` and the Server Panel endpoint `/api/admin/server/proxy`: gated, audited without secrets.
- The page `/admin/server/proxy`.
- Root side: `deploy/ubuntu/{xray-install.sh,xray-core.txt,xray-config.cjs,mobocom-xrayctl,mobocom-xray.service}`.
- `install.sh` carries the assets in both modes and runs the installer optionally.
- Call sites changed: Telegram `bot()`, the reseller receipt download, Instagram `graph` and status.

**Evidence**

- **Real Xray 26.10.31 in the check container:**
  - all 11 link kinds (REALITY+vision, WS/gRPC/xhttp/httpupgrade with TLS, VMess, Trojan, SS SIP002 and 2022, SOCKS, JSON) build configurations Xray accepts (`run -test`);
  - unencrypted VLESS to a public host is refused by Xray and explained in Persian;
  - the app code went through the real Xray (outbound: an HTTP upstream on the host) and reached the real Telegram (302) and Graph API (400), and a Bot API POST got Telegram's own 401 JSON;
  - github.com was dropped by Xray.
- **Real Ubuntu 24.04 systemd container** behind a proxy blocking GitHub release downloads, run twice, final 20/20 except one intermittent Telegram probe:
  - the archive came from the `xray-core` branch, and the binary is root-owned;
  - the unit stays off until applied, then runs as `mobocom-xray`, listening only on 127.0.0.1:10809;
  - the configuration is root:mobocom-xray 640, and the sudo rule allows nothing else;
  - Telegram 302 and Graph 400 through `curl -x`, github dropped;
  - an Xray-refused configuration is reported and the running one kept; a `freedom` outbound is refused;
  - the second installer run reuses the binary, and `disable` stops and removes.
  - The first run found that `apply` reported running before the port was open; it now waits for a connection.
  - The Telegram probe also fails directly from this host about half the time (this network), not through Xray only.
- **Browser on the preview** (Server Panel off locally, so its two API answers were stood in): save, test and states; 1440 dark/light and 390; axe 0; no overflow; no page error. React Doctor reported one complexity warning, now split and clean.
- **Checks:** `npm run check` 828+53+4+13/0 (new `scripts/social-proxy.test.cjs`, 7 tests); tsc, gates and `build:postgres` green. Semgrep host-operations 4 files and TS rules 5 files: 0 findings. Gitleaks: 0.

**Not run:** a real VLESS/REALITY server (only an HTTP upstream carried real traffic; the other protocols were checked by `xray -test`), Telegram webhooks reaching an Iranian server, AlmaLinux/SELinux for this unit, and the owner's server.

## Restricted networks — 2026-11-04

Branch `feat/restricted-network-install-2026-11-04` from main `4fe03e4e`. The owner's server (Ubuntu 24.04+ with the provider's apt mirror) reaches github.com, NodeSource, aliyun and Liara/Runflare; raw/codeload, apt/download.postgresql.org, registry.npmjs.org, binaries.prisma.sh, Let's Encrypt and Docker Hub are blocked.

**Source changes**

- `platform.sh`:
  - PGDG from `mirrors.aliyun.com/postgresql` when the official host is unreachable;
  - the apt key is accepted only with fingerprint `B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8`;
  - yum repo rewrite on AlmaLinux;
  - `reachable` takes two tries;
  - `retry` wraps the code and root-asset clones.
- `npm-registry.sh` (service user, before every `npm ci` in install, `update.sh` and `package-update.sh`):
  - keeps a mirror that answers;
  - otherwise takes the first of Runflare, Liara and Huawei that does;
  - drops the setting when the official registry answers again;
  - adds npm retries.
- `prisma-engines.sh` plus `prisma-engines.txt`:
  - the engines come from the `prisma-engines` branch (Prisma's own 5.22 files; `debian-` and `rhel-openssl-3.0.x` unpack to the same bytes);
  - they are checked against pinned SHA-256 values and written to `~/.cache/prisma/master/<hash>/<platform>/` with the `.sha256` and `.gz.sha256` files Prisma requires (without them Prisma downloads anyway);
  - `installer.test.cjs` fails when `package-lock.json` moves to an engine version that is not pinned.
- The installer runs its own copy of both scripts (on stdin) when the site code predates them.
- The wrapper clone retries three times.
- Let's Encrypt unreachable: the installer says to use PEM.
- The entry where raw is blocked is `git clone` from github.com.

**Evidence**

- **Real Ubuntu 24.04.5 systemd container behind a loopback proxy blocking the owner's hosts.** The container first got its OS packages from the aliyun Ubuntu mirror.
  - Run 1 got past PostgreSQL from the mirror with the pinned key, then stopped at npm: Runflare was down.
  - Run 2 was a rerun over code from run 1, which predates `npm-registry.sh`. The installer skipped the step and `npm ci` failed against the blocked registry; this defect is now fixed. The Prisma engines came from GitHub.
  - Run 3, the same command again: **10/10**. The wrapper clone failed twice and succeeded on the third try. Liara was chosen automatically and `npm ci` added 545 packages. The engines were in the cache and the built client used the same engine. The real Next build, migrations and health passed, the 8443 wizard answered 200, `mobocom status` reported healthy, and the Let's Encrypt note was printed.
- **Prisma offline evidence:** with the engines plus both `.sha256` files in the cache, Prisma copied them with 0 network attempts. Without the `.sha256` files it tried to download.
- **Checks:** `npm run check` 821+53+4+13/0; installer/updater 48/48 (new: pins cover the lockfile engine, tampered/valid/cached engine fetch, npm mirror choice with a stub network, mirror decision and key pin; one test caught `set -o pipefail` stopping on a missing `~/.npmrc`). Gates green. Host-operations Semgrep: 7 files, 0 findings. Gitleaks: 0.

**Not run:** a fresh run where every step succeeds in one go (run 3 completed over the state of runs 1–2), Debian/AlmaLinux behind these blocks, the owner's real VPS, and PEM import end to end.

## One-line install, Debian and AlmaLinux, versions and downgrade — 2026-11-03

Branch `feat/one-line-install-2026-11-03` from main `0c17cbf9`. The owner asked for one command that installs on Ubuntu 22.04/24.04/26.04, Debian 12/13 and AlmaLinux 9/10, with update and downgrade just as easy. The existing installer is extended: no second installer, schema, permission or data change.

**Source changes**

- `deploy/ubuntu/platform.sh` holds what differs per system:
  - admission (anything else is refused before changes) and apt/dnf;
  - EPEL+CRB, NodeSource or the AppStream `nodejs:22` module;
  - PGDG PostgreSQL 17, with peer/scram initdb and `psql`/`pg_dump`/`pg_restore` on sudo's path on AlmaLinux;
  - Redis or Valkey, ufw or firewalld;
  - the nginx `sites-*` layout through `conf.d` plus the `httpd_can_network_connect` boolean;
  - swap on XFS and a `/usr/bin/mobocom` link.
- The signed `.run` bundle carries `platform.sh`.
- The root `install.sh` is the one-line entry:
  - its whole body runs only once downloaded, over HTTPS from github.com into a private root folder;
  - prompts go to `/dev/tty`;
  - `update`/`downgrade`/`versions`/`status` act on an installed site;
  - it replaces the root helper only when the new copy's `HELPER_VERSION` is higher.
- `mobocom versions`, `update VERSION` and `downgrade VERSION` work from tags `vX.Y.Z` on the existing `update.sh` exact-commit path. `UPDATE_TO` is new; older checkouts get `UPDATE_ROLLBACK_TO`.
- certbot's `certbot-renew.timer` name is accepted.

**Two defects found by these runs and fixed**

- With the code already present (a second run), `install.sh` read `git remote get-url origin` from the caller's folder and stopped. It now uses `-C "$APP_DIR"` and starts from `/`.
- The wrapper's exit cleanup read a variable local to `main`.

**Evidence**

Isolated privileged systemd containers ran the actual one-line command from the pushed branch, piped without a keyboard, against official images: **Debian 12 (32/32 checks), AlmaLinux 9.8 (34/34) and Ubuntu 24.04.5 (32/32)**.

Real in these runs:
- packages, Node 22, PostgreSQL 17, Redis, nginx, the 8443 listener and its 404 boundary, ufw/firewalld;
- the sudoers rules (restart mobocom only), the private env and password login over TCP, `sudo mobocom`;
- backup plus `pg_restore --list`;
- `versions`, a refused downgrade without confirmation, `downgrade 9.0.0`, `update 9.1.0`, refused missing/same/newer targets;
- a `downgrade 1.6.1` that cannot start, and its automatic return with health;
- a second one-line run that kept env/DB/code, and the one-line `status`.

Limits of that evidence:
- The built site was a stand-in that answers health and `/install`: no Next build or Prisma engine was fetchable for AlmaLinux on this network. The build is OS-independent Node 22 and verified earlier on Ubuntu.
- Container networking went through a loopback test proxy. Mirrors (Aliyun for AlmaLinux/EPEL/PGDG, PGDG apt preinstalled on Debian) were used only in the harness; product source keeps the official repositories.
- SELinux is disabled inside containers, so the boolean was not exercised.
- Debian 13 and AlmaLinux 10 were not run (no local images); their admission, Valkey fallback and EL10 paths are code plus unit tests only.

**Checks**

- `npm run check`: 816+53+4+13 passing, 0 failing. Installer/updater/release: 49/49. Gates green.
- Host-operations Semgrep: 8 targets, 0 findings. The repository's TS/JS Semgrep config has no shell rules. Gitleaks: 0.

**Remaining:** a real VPS per OS with DNS/SSL, AlmaLinux with SELinux enforcing, and Debian 13/AlmaLinux 10. Versions appear only when the publisher pushes `vX.Y.Z` tags.

## Browser host setup follow-up — 2026-11-01

Authoritative checkout: `.mobocom/autonomous-foundation`, branch `feat/browser-host-setup-2026-11-01`, from Ubuntu26 fix1231d9e5. Version1.6.1 changes package metadata only; dependencies/schema are unchanged. Owner requests domain/email/SSL entirely in the browser. Continue existing Installer/Server Panel/Updater; do not recreate a setup service, identity, database manager or queue.

Default no-argument signed bootstrap prepares the app/DB and private temporary HTTPS8443 with a root-owned14-day self-signed certificate, console fingerprint and existing installation code. Only installer API/assets/fonts are proxied; other paths404. The operator verifies the fingerprint before entering secrets. Domain/www/ACME email/consent and HTTP-webroot, Cloudflare DNS or validated private PEM compose canonical Server Panel services through a narrow installation facade. No Nginx stop, external-TLS bypass or credential URL. Canonical site URL changes restart the app; the browser polls the same private origin and reloads persisted settings. Fresh state/origin/strict rate/bounded JSON/exclusive operation guards precede writes. First-owner creation requires the matching configured HTTPS URL, uses canonical identity and closes the temporary listener. Existing installed/disabled/outage refusal and Admin password/TOTP controls remain. Standalone and externally managed TLS remain existing Admin/operator flows.

Root changes: reviewed bootstrap assets only; exact webctl sudo and systemd writable paths, mutation flock, private nofollow/nonblocking bounded Cloudflare snapshot for Certbot renewal, existing512MiB streamed package location in generated app vhosts. App-writable DNS input is never retained as Certbot's root renewal path. Legacy helper capability handshake preserves older deployments. Pre-owner operations use existing safe system journal; there is no fake human audit identity.

Old unfinished1.6.0 code requires explicit `--resume-uninstalled`; normal retry never silently replaces it. A trusted read-only PG probe rejects Admin/installed.lock/INSTALL_DISABLED/unreadable database before backup, after build and after service stop; the existing signed worker builds separately, requires backup, preserves DB/env/storage/var/legacy uploads and refuses downgrade/local edits after explicit baseline adoption. Existing installed sites use normal updates. No delete/reset/reopen of owner or lock.

Executed local evidence (owned isolated labs, no owner data/source.env): full `npm run check` **837 passes,0fail,0skip** on actual Ubuntu26 UID1000; production build and production env preflight passed. Native empty-PG `installer-host-setup` and `web-operations` passed, including credential secrecy, claims/concurrency, TLS/origin/body limits, provider failure, PEM and canonical owner. Two deliberate guard omissions were detected and restored. Actual sudo/CF probe verified root600 snapshot and rejected symlink/FIFO/oversize without replacing it. Host package/restore **14/14** used real local PostgreSQL/non-superuser backup and code adoption; service/build boundaries are fixtures. Full installer-controller **1/1** on Ubuntu26 used real signed fixture extraction/old-version adoption with OS/package/DB/service command doubles. Initial early root-tool-path defect was detected and fixed by this controller test.

Actual production Next + real Nginx/OpenSSL TLS + PostgreSQL + Redis browser flow passed in Edge: token/origin refusal, ACME failure/retry, private PEM import, actual process restart, persisted refresh, canonical owner/final URL and closed listener/API404. Four light/dark1440/390 captures were inspected; no overflow/pageerror, axe0. A real dark-button contrast failure was fixed, then the workflow reran successfully. Independent HTTPS probe verified the fixture CA/hostname without disabling TLS validation. ACME/systemd are explicit local boundary fixtures: no real CA issuance or VM boot is claimed. UI is plain JS/CSS, with no affected React component; React Doctor is not a substitute for this browser evidence.

Scoped final Semgrep:19 production targets,0 findings/errors; redacted Gitleaks:40 changed files,0 findings. No telemetry/cloud scan or hosted workflow dispatch. Signed1.6.1 artifact smoke verified publisher signature/SHA256/source commit, bounded extraction, all new assets, no runtime/agent/private-key payload, self-extracting help and actual Ubuntu26 argument admission. The publisher key remains outside Git. The existing localhost3000 app was restarted and readiness returned200; owner data preserved. Local Graphify refreshed incrementally in code-only mode (no semantic tokens), then source status was current.

Remaining destination gates: real VPS/systemd/UFW/NodeSource, public DNS and actual issuance/renewal, live operator retry and installed-site upgrade combinations. Existing installation reported inactive service/missing BUILD_ID; no remote SSH/deploy or claim that the live404 is repaired. Operator guide: [INSTALL-FA](../../INSTALL-FA.md); current source contract: [spec](../../specs/web-package-updates/SPEC.md#browser-host-setup--owner-decision2026-11-01). Rollback before adoption is source revert; after adoption use retained code/safety backup under existing recovery guidance; never automatically rewind schema/data. Owner merges/deploys; no hosted workflow dispatch.

## Ubuntu 26.04 follow-up — 2026-11-01

Authoritative continuation: `fix/ubuntu-26-installer-2026-10-31` from merged PR292/current main. Extend the existing bootstrap; no new installer, schema, permissions, runtime identity or data reset. The old packaged installer refused Ubuntu26.04 before apt. `deploy/ubuntu/install.sh` now admits exactly Ubuntu22.04/24.04/26.04 LTS, keeps the unsupported-release refusal (including26.10) and explains that compilation/TypeScript precede the final `Installed` message and service/Nginx setup. Operator guides and Server Panel header agree. Keep the same publisher key outside Git; rebuild the signed `.run` from the committed source, rather than altering `/etc/os-release` or bypassing signatures.

Executed in an isolated official `ubuntu:26.04` container (reported26.04.1, libc2.43):

- Existing installer/updater/release suites: **47/47**, UID1000, source without.env. Includes the actual shell admission branch for22.04/24.04/26.04 and refusal of unsupported/missing/foreign systems. An initial run lacked Git/Prisma test dependencies; after installing them the complete run passed. No assertion was removed.
- Actual PostgreSQL17.11 from the signed `resolute-pgdg` repository; package-update and host-restore rehearsals **10/10**, including real non-superuser database backup/data preservation and worker root refusal. Build/service lifecycle remains a fixture, not a full Next/systemd rollout.
- Python3.14 archive/adoption **3/3** and Ubuntu shell syntax checks passed. Actual Nginx1.28.3 accepted the existing complete reverse-proxy template via `nginx -t`; Redis8.0.5 and Certbot4.0.0 version commands passed.
- 109 official Ubuntu dependency packages were fetched through the Windows host and SHA256-checked against apt metadata after the container network failed HTTP downloads/TLS. Native apt installed them; no signature/TLS bypass or network workaround was added to product source. Git test dependencies used the same checked route. The subsequent existing package-install block completed, including native PGDG installation. Node22.23.3 was preinstalled from the official cached Node22 image; this proves its execution on26.04, **not** a fresh NodeSource download. The installer supports a preinstalled Node22 already. [PGDG distribution](https://apt.postgresql.org/pub/repos/apt/dists/resolute-pgdg/Release).
- Scoped Semgrep and redacted secrets checks recorded locally; fresh signed artifact verification/checksum/bootstrap smoke is performed when publishing the local installer. Do not substitute previous full-app check/build/browser evidence for a new run; this follow-up changes shell admission/messages and documentation only.

Owner-server diagnosis: a public GET to the supplied IP and the same GET with `Host: mobocom.net` returned Nginx's own404 HTML. Owner then confirmed inactive service and missing `.next/BUILD_ID`; the appended curl in their combined command did **not** execute. This is an incomplete installation, not evidence that the application's install guard is broken. No SSH/session access or mutation of the server was performed. [Safe diagnostic/retry guidance](../../INSTALL-FA.md) is under the Persian404 subsection; preserve existing env/DB/files, wait for an active build, otherwise inspect its final error and retry the trusted installer. DNS/HTTPS still belongs to the operator. Never reopen a working site's wizard by deleting its owner/lock.

Remaining: complete fresh VPS/systemd/UFW, NodeSource provisioning, real DNS/SSL and destination build validation. This extends admission/runtime evidence to26.04 without claiming those rollout gates. Rollback is the previous reviewed installer for its supported OS; existing application/data are untouched by this admission change. The old1.6.0 installer file does not acquire the fix automatically; deliver the rebuilt file/checksum.

## Source and bounded contract

Authoritative checkout: `.mobocom/autonomous-foundation`, branch `feat/secure-host-install-upgrade-2026-10-31`, based on main `4b8bc95a` and final import evidence `b5e44437`. Continues Claude's `docs/install-upgrade-guide-2026-10-31`/`1af215e1` plus a SHA-256 snapshot of its ten dirty documentation/test files. The source worktree was preserved. Do not rebuild the already merged web wizard, server panel, Media, Imports or updater API.

Owners: existing `deploy/ubuntu`, Updater, Installer, Server Panel and `scripts/backup-core.cjs`. No schema, public URL, permission, identity, module state or public visual change. Operator-facing guides are [INSTALL-FA](../../INSTALL-FA.md) and [UPGRADE-FA](../../UPGRADE-FA.md). [Web operations](WEB_OPERATIONS.md) remains the application-side handoff.

Acceptance for this slice: supported Ubuntu bootstrap with existing state retained; root-owned CLI; mandatory successful backup before code replacement/restore; no forced discard of local work; serialized update/restore; low-privilege archive/DB handling; bounded archive extraction; DB failure compensates file changes; accurate operator instructions and executed local evidence. Production rollout is a separate operator action.

## Implementation

- `deploy/ubuntu/install.sh`: Ubuntu22.04/24.04, Node22, PG17, Redis, Nginx, optional Certbot/UFW; exclusive install lock, validated arguments/default unit paths, private secrets, resume without replacing existing env/DB/code. Existing custom DB URLs are not interpolated into local SQL. Root assets come from a separate private clone of the explicitly trusted GitHub repository, never root execution of the app-writable installer. GitHub SSH host key is pinned from its official documentation; HTTPS remains required even with `--no-ssl`.
- `deploy/ubuntu/mobocom`: status/update/backup/backups/code rollback/explicit confirmed data restore. Root only controls service lifecycle and delegates operations to `mobocom`. Source/extraction/DB processes run as the service user. Root does not source runtime env or unpack tar files.
- `update.sh` and `self-update.sh`: parsed into a function before checkout can replace the executing script; immutable target, no forced checkout/hard reset, clean preflight and post-backup recheck, no discard of new work during failed build. Branch path uses fast-forward and safe `reset --keep` for eligible rollback. History records previous/current commits. DB migrations are never automatically rewound.
- `backup.sh`, `scripts/host-backup-db.cjs`: external host archive directory distinct from encrypted app backups; shared libpq adapter keeps credentials out of argv/logs. Backup publication/pruning lock, retention validation, private temporary files and verified pair publication.
- `restore-files.py`: standard-library streaming extraction accepts only regular files/directories under `storage`; rejects traversal, links, special/sparse files, duplicate entries and bounded entry/disk overflow. Staging is private. Adoption keeps the live storage root and `config`, `backups`, `update`, `clean-cache`. Existing shared update lock remains in place. On ordinary adoption failure files are compensated; recovery failure leaves service stopped.
- Restore order: claim shared lock → private copied archives → DB-list/extract preflight → stop app → mandatory current safety backup → adopt files → single-transaction DB restore → restart/health. DB failure undoes adopted files before restart. Current runtime secrets/config remain local. Staging and old files are retained for operator recovery.
- `updater-install.sh`: narrow existing sudo commands; only `NoNewPrivileges` is overridden for sudo, other systemd sandbox settings stay. Privileged adoption requires trusted/reviewed operator sources. The public app gets no general root shell or restore command.

## Executed evidence

- Isolated container `mobocom-hostops-20261031`, no published ports/network, Node22, actual PostgreSQL17, Python3, real sudo transition from root to service UID1000. This is Linux host-script rehearsal, **not** a full Ubuntu/systemd/DNS deployment. `systemctl` is a fixture that records lifecycle commands; health uses a local file.
- `node --test scripts/updater.test.cjs`: **30 passed, 0 failed, 0 skipped**. Real disposable Git repositories cover success, health/build rollback, manual downgrade followed by update, failed backup, tracked/untracked/late owner edits, divergent commits, locks, disk preflight, credential-free dump argv, backup permissions/retention and invalid backup publication.
- `MOBOCOM_HOST_REHEARSAL=1 PGHOST=127.0.0.1 node --test scripts/host-restore.test.cjs` (root inside isolated lab only): **5 passed, 0 failed, 0 skipped**. Actual non-superuser PostgreSQL dump/restore and upload adoption; extra dependent view forces transaction failure and proves old DB/files retained; traversal archive and corrupt DB fail before service stop; concurrent update refused; safety-backup failure restarts unchanged site. All current MoboCom migrations were also applied to an owned empty PostgreSQL database, dumped, and imported into the lab with `MOBOCOM_HOST_SCHEMA_DUMP=/opt/hostops/schema.dump`: the same **5 tests passed again against the full application schema**, retaining `_prisma_migrations` and empty canonical User data. Each owned DB/role and fixture directory is removed by teardown.
- `python3 scripts/host-restore-files.test.py`: **3 passed** with traversal/absolute/backslash/dot paths, symlink/hardlink/FIFO/device entries, duplicate/disk limits and injected rename failure compensation.
- `npm run check`: **828 passed, 0 failed, 1 Python-only skip** across site/connected/backup/billing suites; architecture/source/schema/migration/money/security/i18n/type gates all exited0. Ran as UID1000, no source `.env`, against a separately owned empty PostgreSQL database. Subsequent host-only guard changes were rechecked with the affected updater30 and real host/PG/archive suites. Earlier full152 PG/build/browser proofs belong to main4b8bc95a, not this host-only delta. No UI changed, so no new UI/browser proof is claimed for this slice.
- Scoped local Semgrep: **9 production targets, 0 findings, 0 errors**, covering forced Git replacement, DB credentials in argv, unauthenticated SSH keyscan and arbitrary Python archive extraction. **4/4 deliberately unsafe samples caught**. Redacted Gitleaks: **28 changed files, 0 findings**. No finding baseline was silently refreshed; no cloud scan or hosted workflow dispatch.

Tests do not use production data, source `.env`, real domains/certificates or real payment providers. The isolated root test must never be run on a live server. Invoke it only in a disposable container/VM with a local PG server and a `mobocom` service account; it deliberately exercises replacement and compensating recovery.

## Remaining deployment evidence and recovery limits

- Complete Ubuntu22.04/24.04 bootstrap/retry on a fresh VM with real systemd/UFW, private read-only deploy key, external HTTPS and real cert issuance/renewal remains operator validation. No such result is claimed from Docker command fixtures. Keep OS/PG packages updated; archives are trusted operator backups, not arbitrary uploaded SQL.
- Builds replace `.next` in place; this is not a zero-downtime release system. Migration backwards compatibility is checked per release, not guaranteed by code checkout alone. Health retry duration includes request timeout as well as sleeps.
- DB transactions do not include the filesystem. Power loss/SIGKILL/storage failure during adoption or immediately after DB commit requires operator review of the retained `.restore.*`/`moves.json`/`before` and safety backup before restart. Do not steal a lock by age. External DB writers/workers must be stopped separately for consistent restore.
- Restoring an older schema is not a schema downgrade: `pg_restore --clean` replaces objects present in the archive and may leave objects introduced later. Reapplying newer migrations can conflict with them. Rehearse an old-version restore/migration in an isolated database before choosing it on a live site; this slice proves current-schema recovery, not every historical version combination. No automatic schema purge is introduced.
- Host dumps/tar are private but unencrypted; preserve root env/keys off-server separately. Restore deliberately preserves current `storage/config` rather than replacing DB destination/encryption keys. New-host disaster recovery must install matching secrets explicitly.
- Failed health after a successful DB restore retains restored DB/files for diagnosis; it never silently rewinds newer production records. Code rollback changes only app code. To undo a data restore, explicitly select the current-state safety backup after review.
- Optional Server Panel SSL/helper activation is still the existing operator step in [WEB_SETUP_AND_SERVER](../../WEB_SETUP_AND_SERVER.md), not unrestricted automatic server administration.

Rollback of this development slice: revert its host scripts/docs before adoption, leaving application data untouched. An already installed root helper is updated only by explicit trusted operator installation. Owner merges and deploys; no hosted workflow dispatch.
