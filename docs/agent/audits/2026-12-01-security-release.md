# Pre-release security audit — 2026-12-01

## Scope and verdict

The owner clarified that the whole-project review is a **security** review.
Authoritative checkout: `.mobocom/pay-sms-fee-share`, `dev`, based on merged
main `71bee0ed` (PR549). PR546 is also verified merged (`1b7f228e`). The
package/released baseline remains1.7.37. Development and checks used the
existing `mobocom-app` and localhost3000; PostgreSQL checks used an owned
disposable database with a non-superuser role in `mobocom-postgres`.
Implementation/evidence `11448d4b`; [PR550](https://github.com/WebNetData/MoboComCMS/pull/550), dev → main.

Two bounded corrections are implemented: affected dependency versions and the
public Forms multipart admission limit. This is not whole-site security
certification or final release approval. The remaining ingress/resource
findings below should be completed before the next release. Deployment host,
final production image and real provider configuration remain unverified.

## Confirmed dependency findings and correction

`npm audit --omit=dev --json` initially reported eight affected package entries:
two high (`sharp`, `source-map-js`) and six moderate (`sanitize-html`,
`nodemailer`, `mailparser`, `next-auth`, `basic-ftp`, `ip-address`). Some entries
are affected-parent chains, not eight independent application vulnerabilities.

| Finding | Application evidence | Correction |
| --- | --- | --- |
| High: [sharp / librsvg](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) | Direct sharp0.35.4 loaded librsvg2.62.91 on Linux/glibc2.36. Authorized section authors can reach SVG decoding through `POST_localize` → `importDataImage`; PDF/social image consumers also decode remote bytes. Exploit/RCE was not attempted or demonstrated; upstream's RCE condition is conditional. | sharp0.35.6 loads librsvg2.63.4. Normal SVG→PNG→metadata passes. Next's duplicate sharp is deduplicated to the patched package. |
| High: [source-map-js indexed-map DoS](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) | Transitive via WordPress/PostCSS; installed1.2.1. A direct untrusted request-to-source-map-consumer path was not established. | Lock resolves1.3.0 within the existing dependency range. |
| Moderate parser/sanitizer/transport advisories | Rich text, package/email HTML, SMTP/IMAP and trusted FTP connectors consume these packages. Current HTML allowlists do not allow SVG animation or meta refresh; the alerts alone do not prove application XSS. | sanitize-html2.18.2, nodemailer10.1.4, mailparser3.15.1, basic-ftp6.2.6, transitive ip-address10.7.7. |

Both production-only and development-inclusive installed audits now report
**zero known advisories**. NextAuth4.24.15 is retained; the existing Nodemailer
override fixes its affected dependency chain. The audit tool's suggested
NextAuth downgrade to1.12.1 was rejected. No forced peer/major auth upgrade.
The lock's additional mailparser dependencies and removed duplicate native
sharp packages were reviewed; Next/React/Prisma/TypeScript versions stay fixed.

## Confirmed request-admission finding and correction

**P2 / resource exhaustion risk:** the public Forms upload handler checked only
Content-Length before `req.formData()`. A caller could omit or understate it;
the service's later5MiB file validation did not bound multipart parsing.
No process crash or sustained denial of service was attempted. The deployment
Nginx example has a25MiB request cap, but that is not the handler's own cap.

`src/modules/site/server/http/forms/[slug]/upload/route.ts` now uses the existing
`readMultipart` with the existing6MiB request allowance, preserving the5MiB
file rule and storage/service owner. The new maintained case in
`scripts/forms.test.cjs` failed against the original route: a valid oversized
multipart reached the recording upload service. After correction, absent and
false Content-Length both return413, cancel the stream and never call that
service; a normal small upload still returns201. No new upload system/schema.

## Remaining findings and ordered continuation

These are source-confirmed missing application bounds, not proven crashes,
payment forgery or authorization bypass. Keep the existing service owners.

| Priority / owner | Exact current boundary | Next acceptance evidence |
| --- | --- | --- |
| P2 — Identity/Forum | `community/server/http/routes.ts:POST_media` calls unbounded formData after authentication; `forum/server/http/public.ts:POST_upload` checks declared length before formData. | Existing bounded multipart reader; missing/false header, cancellation, ordinary upload and foreign-user/guest denial. |
| P2 — Billing ingress | `billing/server/http/payment/frenzyex/webhook/route.ts:POST` reads raw arrayBuffer before signature verification; Plisio POST and Mellat/installment callbacks parse JSON/forms without streaming caps. | Bounded exact-byte reads preserving signatures and JSON/urlencoded/multipart compatibility; oversized rejection before DB/provider calls; normal provider fixtures and all Pay suites. Do not weaken existing signature, invoice binding or state claims. |
| P2 — Mail ingress | `mail/server/http/newsletter.ts:POST_unsubscribe` parses multipart without a body cap, including when a query token is supplied. | Bounded compatible form parsing or avoid reading unused body; preserve signed one-click unsubscribe contract. |
| P2 — Site images | `app/pwa-icon/[size]/route.ts:GET` buffers the configured logo response without byte or private-network checks. The URL comes from privileged site configuration, not the public query; remote-logo/provider compromise is the prerequisite. | Reuse the public image reader/guard, bounded logo fixture and ordinary local/remote logo output; retain the monogram fallback. |
| Evidence gap — operations | Final production image/OS vulnerability report, deployed proxy/TLS/CSP and secret configuration, restore drill and live-provider behavior. | Separate authorized release rehearsal; no live data/provider action in this audit. |

Do not treat every `arrayBuffer`/`formData` scan match as vulnerable: receipt,
Support, package and Admin image paths often bound the stream first, while
several matches are client-side files or already size-checked upload objects.
Other JSON endpoints and integration-specific trust boundaries were not all
manually traced in this pass. The table is a prioritized continuation, not a
claim that every possible security issue has been enumerated.

## Executed evidence

- `npm run check` executed as Linux UID1000 without `.env` or DATABASE_URL.
  Final run passed all architecture/source/schema/migration/money/security/
  audit/i18n gates, **1172 site cases (the pre-existing Linux certificate-helper
  case skipped)** and53 connected
  unit cases, then stopped because a root-owned tsbuildinfo denied writing.
  After correcting only that fixture file's ownership, TypeScript, four backup
  and14 billing cases passed separately. The aggregate gates passed; a single
  uninterrupted final check command is not claimed.
- All **18 connected Pay suites** passed on a new non-superuser disposable
  PostgreSQL database after all260 migrations. No historical upgrade rerun:
  this slice changes no schema or migration; the prior Pay upgrade receipt
  remains in its handoff.
- **14 PostgreSQL suites** passed: global-authentication,
  current-account-consumers, identity-otp, google-login, admin-2fa-policy,
  admin-users, global-restriction-admin, human-check, package-authority,
  masked-file-authority, telegram-authority, editor-media, content-pdf,
  invoice-logo. Synthetic providers only; no real authentication exchange or
  message delivery.
- Native patched dependencies passed SVG/image decode and email multipart
  compose/parse with HTML, text, recipient envelope and attachment assertions,
  without network delivery.
- Actual Edge on localhost3000 loaded Home and hydrated Login at1440px;
  screenshots were inspected. PWA PNG returned200, guest Admin security403,
  foreign-Origin account write403. This is a guest smoke check, not successful
  login, mobile/a11y coverage or visual approval of every sanitizer consumer.
- Gitleaks8.30.1 scanned a local snapshot of **5813 tracked text files**, with
  redacted reports. Ten candidates were reviewed: synthetic fixtures,
  notification setting keys and skill-lock hashes; no confirmed live secret.
  No baseline suppression added. Git history, private untracked environment
  files and live secrets were not scanned or printed.
- Opengrep1.30.0: four local triage rules on **3495 source files**,42 candidates,
  **17 parsing errors**. Findings were used for boundary review, not counted as
  vulnerabilities. Coverage is limited by the small rule set and parsing gaps.
  Four host-operation rules scanned712 deploy/script files with zero parse
  errors; four extraction matches invoke canonical validated extractors in
  tests, not Python tar extraction. No unsafe host extractor was established.
- Trivy configuration scan: production Dockerfile27 checks, zero failures;
  development Dockerfile has root-user and absent-healthcheck alerts. The
  local compose binds3000 to127.0.0.1. This does not certify its production
  deployment. Dependency/OS Trivy scan **could not run**: no local vulnerability
  DB, and its first download returned HTTP403. npm advisory evidence above is
  separate; no clean Trivy vulnerability result is claimed.

Initial broad test failures were traced to the development container's partial
source copy: missing/stale deploy files, nested script helpers, examples and
Dockerfile. Exact unchanged git archive files were copied into `/app`; the
Forms regression was overlaid afterwards. Assertions were not relaxed.
No product startup-script rewrite was included. Tests and fixtures ran as
UID1000; dependency installation needed the existing root-owned volume's
owner. Two delegated review attempts failed at the agent service; a separate
lead diff/source review was performed, but no successful independent-agent
security review is claimed.

Ignored logs, redacted reports and screenshots live in the parent checkout's
`.mobocom/security-release-evidence`. The owned database/role is removed at
handoff. No production, external callbacks, hosted Actions, release build,
merge or deployment. The owner merges the PR to main. PayLanding.module.css
remains excluded.

Rollback: revert this dependency/Forms slice and reinstall its lock; no data
rollback. Reverting would reintroduce the documented security exposure, so
prefer a forward compatibility correction. This slice does not change the
existing requirement to roll out unreleased wallet/Pay migrations with their
compatible runtime.
