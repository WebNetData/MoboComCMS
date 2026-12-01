# Release1.7.38 — preparation2026-12-01

Owner requested publication of1.7.38 after merging PR550. Preparation stays
on `dev` in `.mobocom/pay-sms-fee-share`, based on main `bbecad0a` and PRs546–550.
Package/lock versions and the four previously unreleased migrations are sealed
as1.7.38; migration SQL is unchanged. [Operator notes](../../releases/1.7.38.md)
record the wallet conversion, coordinated financial-writer pause, compatible
runtime switch and rollback restriction. Optional heartbeat/recovery remains
opt-in. Original live SMS rejection and the security audit's medium-priority
ingress/production-evidence gaps are disclosed.

Published [v1.7.38](https://github.com/WebNetData/MoboComCMS/releases/tag/v1.7.38)
at2026-12-01T14:48:17Z after the owner merged [PR551](https://github.com/WebNetData/MoboComCMS/pull/551).
Tag and signed manifest target main `784bb22c1e3380cc0009eb19bc88c77560a8f7e5`;
its tree matches approved version-PR head00150b7f. The final package was rebuilt
from an isolated checkout of that main revision, not the dirty development tree.
All10 assets were downloaded from the draft and again after public publication;
every SHA256 and the package signature/manifest commit passed. The release is
stable/latest, not draft/pre-release. Published source/tag/assets are immutable.
No production deployment was performed. The later LRE/PDF SMS correction is a
separate development slice and is NOT included in1.7.38.

## Executed release evidence

- Committed source4c0aeea3 plus refreshed canonical AI knowledge2146805c;
  subsequent version-PR edits are operator/evidence documents only. All4705
  application/script/Prisma/config/package files in the tested stage match
  the refreshed committed source with line endings normalized.
- Clean `npm ci`:544 packages installed in39s, PostgreSQL Prisma5.22 generated.
  Installed production npm audit reports0 advisories. No private env file.
- Complete `npm run release:check` passed under Linux UID1000 with a sanitized
  environment and no DATABASE_URL: architecture/source/schema/migration/money/
  security/audit/i18n,1172 site cases (one existing Linux certificate-helper
  skip),53 connected units, TypeScript,4 backup and14 billing cases.
- Full258 default PostgreSQL suites and all18 dedicated Pay suites passed
  with non-superuser fixtures. Optional scenarios other than Pay and the
  explicitly run historical upgrade were not selected. Both owned test
  databases/roles were removed; final SQL verified absence.
- Populated historical settlement upgrade through all260 migrations passed,
  preserving historical financial rows. Empty release database also applied
  all260 migrations. SQL/migration files were not edited by this release.
- `npm run build:postgres` passed with6144MiB Node heap, including TypeScript,
  124 static pages and runtime tracing:998 manifests/454032 entries checked,
  runtime storage excluded. Initial4096MiB attempt failed with V8 heap OOM;
  no product assertions/settings were weakened. Configure BUILD_MEMORY_MB6144
  on the destination before upgrading. Build used an unreachable dummy DB;
  its expected runtime-unavailable warning is not live DB/provider validation.
- Actual Edge at localhost3000: Home and hydrated Login200, PNG icon200,
  guest Admin403 and foreign-Origin account write403; screenshots inspected.
  This is a dev-server guest smoke, not a compiled production-server or live
  login/provider certification. Previous feature browser receipts remain in
  the Pay/security handoffs.
- Candidate package/installer verified with the same Ed25519 public key as
  v1.7.37 (fingerprint70ccde101ede265fc88789302b1a3303692883defc030593ddcc6672b67a1f93).
  All5560 payload files match the LF committed-source archive; installer
  embeds the same package. Four sealed migrations,14 current canonical AI
  documents and exclusion of private runtime data/local CSS were verified.
  An initially stale knowledge snapshot was regenerated with the canonical
  tool and checked before the final candidate. Ten assets have SHA256 receipts.

Ignored logs, candidates and proofs are in the parent checkout's
`.mobocom/security-release-evidence`. Final public assets were rebuilt from
the owner-merged main revision and verified/downloaded after publication;
candidate signatures did not authorize a different commit. Existing publisher
private key remains outside the source and is never shipped.

No production database/deploy/provider/hosted-workflow action. Existing medium
ingress-hardening findings and unavailable Trivy vulnerability DB remain
disclosed, not a zero-vulnerability assurance. Preserve the unrelated
PayLanding.module.css change. Rollback restrictions are in the operator notes;
do not reactivate old separate-toman writers after conversion.
