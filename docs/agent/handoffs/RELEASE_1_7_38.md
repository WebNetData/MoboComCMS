# Release1.7.38 — preparation2026-12-01

Owner requested publication of1.7.38 after merging PR550. Preparation stays
on `dev` in `.mobocom/pay-sms-fee-share`, based on main `bbecad0a` and PRs546–550.
Package/lock versions and the four previously unreleased migrations are sealed
as1.7.38; migration SQL is unchanged. [Operator notes](../../releases/1.7.38.md)
record the wallet conversion, coordinated financial-writer pause, compatible
runtime switch and rollback restriction. Optional heartbeat/recovery remains
opt-in. Original live SMS rejection and the security audit's medium-priority
ingress/production-evidence gaps are disclosed.

Status: preparing local clean-install/build and signed artifacts; not published.
The18 Pay +14 auth/access/media PostgreSQL results and security checks from
PR550 remain prior executed evidence, not newly repeated release checks.
No production database/deploy/provider action. The owner merges the version PR
to main; publication must use that merged revision and the existing publisher
key. Preserve the unrelated PayLanding.module.css change.
