# Direct package Admin command integrity

Extend the existing package owner, current Identity guard and strict Audit owner to upload/install/upgrade, file write/delete, revision restore and package delete. Revalidate the admitted actor using the transaction reader on every serializable attempt; use current actor in revision/audit. Package, index, theme/Site Config and successful canonical audit commit together. Existing trusted internal/repository/code callers keep their signatures; no new permission, schema, URL or parallel subsystem.

Acceptance: actual post-admission revocation denies before persistence; audit failure leaves package/index/history/theme/Site Config unchanged; authorized commands emit exactly one existing action; prior PATCH authority/atomicity and store overlap still pass; compiled editor upload/write/delete/restore works. A controlled params/body boundary is not a streamed HTTP timing claim. Snapshot authority does not prevent every later external effect.

Verified: [bounded local evidence](../../agent/audits/2026-10-11-package-crud.md).

## Developer Studio revision comparison and stale editor guards

The package editor compares an unsaved file with the exact content it
opened. A package history row also offers a read-only comparison with its
stored previous content. Render both as text inside the existing editor
and bound the visible regions on narrow screens. The existing permission
and package scope control every preview.

The editor sends a file fingerprint with writes and deletes and sends
the selected revision fingerprint when restoring. Resolve and match the
fingerprints inside the existing fresh package transaction. A file changed
in a second editor or a new revision prepended before rollback returns a
visible conflict with the draft retained. Existing Admin API clients may
continue to omit these additive fields. Comparison covers editable text
history, including package-created and deleted text files. Signed releases
keep their existing editor lock.

Verify two stale tabs, an intervening history entry, compare and restore
of a removed file, missing and corrupt data, current authorization,
transactional audit and keyboard use of the Persian desktop and mobile
editor. Avoid executing package sources or changing public designs.

## Draft manifest validation and palette preview

From `manifest.json`, offer a validation and preview action for an editable
package. The guarded Admin request runs the same manifest, package-scope and
compatibility rules as a write. It returns validation and, for a local Section
palette, only the normalized visual tokens. The selected file fingerprint
identifies the installation the draft was opened from. Validation leaves the
stored manifest, installed version, theme assignment, revision and audit
history at their existing values.

Display the normalized palette in a closed sample containing host-authored
text and status elements. Provide light and dark views with the existing
section semantic tokens. A change to the editor invalidates the displayed
validation. Code packages remain in the existing staged build flow. Signed
Section palettes are immutable. Preview displays no imported markup, CSS,
remote media or real customer records and performs no commercial action.

Verify missing origin and authorization, invalid JSON, immutable target, a
changed file fingerprint and a valid draft. Demonstrate that public rendering
and package history retain their installed values after the preview. Exercise
keyboard focus, the responsive sample and both appearances in the browser.

## Search and replace in the open file

Find literal text in the current editable file, including Persian text and
punctuation in source. Report the occurrence index and wrap at either end.
Replace the selected occurrence or all occurrences with literal text.
Replacement changes the open draft and remains subject to regular file-size,
manifest and conflict checks when the editor saves it. The field keeps
ordinary Tab navigation and preserves file selection when the tool closes.

Verify missing and repeated matches, empty replacements, literal regular
expression characters, text size limits and a concurrent save. Exercise
keyboard focus, RTL labels and the responsive controls in the browser.

## Mark changed lines in the comparison

Mark added and removed or edited lines inside the two existing read-only
comparison panes. Keep the scope centered on the first change in long files.
Compute a bounded line comparison and preserve the original text for copying.
Keep absent, empty and identical files distinct. Use labels and a change count
alongside the two colors so the difference also reads without color.

## Private draft recovery acceptance

The operator can save and recover an editable file draft from the Developer
Studio. Identify the draft by the current canonical user, installed package
and file path. Keep the opened file fingerprint alongside the draft. A new
window can review a saved draft against the current file before making it
active in the editor. Saving a draft and applying it to the installed package
are distinct actions. A confirmed application uses the existing package write
validation, fingerprint and audit transaction.

Use the Packages owner and its aggregate size limits. Keep private draft text
out of public rendering, package downloads and successful audit payloads. Scope
read, overwrite and discard to the current user. Compare the draft version
before replacing it or clearing it after a successful package write. A
concurrent draft survives another window's save of an earlier version.

Verify two identities, multiple windows, a changed installed file, discard and
publish, package withdrawal, and reinstall with the same package ID. Exercise
reload and keyboard recovery on desktop and mobile in Persian.

## Code package review before source apply

Packages already hashes the staged files and binds its durable apply
operation to a configured target. Expose a private review of the staged
manifest and file inventory under the existing code permission. Identify
both the staged files and configured destination in the review. An explicit
apply must assert the reviewed snapshot in the same transaction that claims
the operation, before any Git, filesystem or deployment effect. Continue
an admitted interrupted operation through its stored fingerprint and target.

Keep the review distinct from full build validation. The separate isolated
build stage should reuse the repository's existing non-root, network-off
validation and release controls. It should record what ran against the
same reviewed source before a production publication is approved.
For integration, the broker should accept a closed Package input with the
package ID, type, admitted relative paths and exact bytes from the owner.
Bind the receipt to the reviewed staging fingerprint, the checkout base and
the dependency image. Only the trusted host records the check exit codes.
The existing AI job approval and publication states stay with their AI
owner. A Package build must have no access to those actions or their
credentials. A later source or destination change invalidates approval.

The Git apply admission can require an Ed25519 receipt through
`PACKAGE_BUILD_PROOF_PUBLIC_KEY`. The app holds only the verification key.
The receipt format is `BASE64URL(JSON).BASE64URL(signature)`, with the
signature over the first segment's ASCII bytes. The JSON has exactly six
fields. The `profile` is `mobocom.package-isolated-build.v1`, `reviewed`
is the private review token, `base` is the tested 40-character Git commit,
`artifact` and `dependencies` are SHA-256 values for the sealed build and
dependency lock, and `validatedAt` is the UTC validation time. The gate
accepts new claims for up to 24 hours, with 60 seconds of clock tolerance.

The private inspect request uses `POST /api/admin/packages/:id/apply` with
`{ action: "inspect-build", buildReceipt }`. It verifies the signature and
current review and returns the build summary. Source apply checks the receipt
again before the serializable package admission. Git must prepare the commit
on the tested base, before creating any remote Git objects. An already claimed
operation resumes with its stored proof and target. The source receipt is a
pre-publication check. Artifact promotion and the independent issuer stay
with their own execution boundaries.

The private build-input download binds its archive and descriptor to one
snapshot from the same authorized read. It refuses a token from before an
edit or a destination change. The raw ZIP response carries the base64url
descriptor in `X-MoboCom-Build-Input`. Studio downloads a JSON bundle with
`descriptor` and standard base64 `archive` fields to keep both pieces together.
An independent issuer recomputes the token from the ZIP entry bytes, package
ID and opaque target digest after verifying the configured Git destination
against its own pinned configuration. The descriptor carries no credential
or remote API/deployment URL.

The standalone Package issuer resolves a pinned local Git branch once,
archives that commit and checks the dependency image's lock against it.
The host must keep its Ed25519 private key outside all container mounts.
The fixed validation entry point runs with an isolated fresh database.
A separate read-only process matches the final package bytes and seals the
result. Only then may the host create the signed admission receipt. On
failure preserve the bounded diagnostic privately, issue no signature, and
release the disposable containers and volumes owned by that run. Preserve
the sealed work volume for the later deployment handoff.

### Acceptance for deployment of a sealed package build

After the Git effect, a source operation that carries build proof is ineligible
for the legacy deployment webhook, including when retried after a key change.
The legacy source flow retains its existing callback and retry behavior.
The operator preflight matches the trusted branch's current commit and the
signed base. A changed candidate must be a direct child with differences
only inside the owned package directory. The regular Git file bytes and
the dependency lock must match the signed review. Recheck the retained
Docker volume with the fixed read-only sealer and verify the branch again
after the seal. The result is a preflight observation. Activation still
requires a fresh host approval and revalidation at use time.

`POST /api/admin/packages/{id}/activation` takes exactly `operationId`,
`action` (`promote` or `rollback`), `headSha` and `artifact`. It records
approval with the canonical full-access administrator, staff MFA policy
and a session started within 15 minutes. The approval is valid for up to
10 minutes and ends when the session freshness window ends. Promotion is
bound to the currently applied signed Git operation and exact destination.
Rollback requires an observed promotion and uses its stored identity when
a newer draft exists. The root-installed worker rechecks current identity
and exact approval separately for each operation. Its idempotent completion
command records a host observation and strict audit entry after the runtime
owner has confirmed the operation. The HTTP route cannot record an outcome.

`GET /api/admin/packages/{id}/activation` is private and non-cacheable.
It returns eligible signed source and the latest Package host observation,
deduplicated by operation ID. It omits approval actors, server paths and
credentials. The editor displays the observed states and the approval
deadline, requires confirmation of the exact operation, commit and build,
and disables approval when the session is too old. The host can still
refuse a stale action after the editor has loaded. A newer draft or source
apply does not erase the last observed operation.

Bind host approval to the existing Package apply operation, verified Git
commit, target and signed artifact digest. Match the retained bytes with
the existing runtime sealer before staging and again after the protected
copy. Reuse the host release slots and readiness checks. Keep deployment
and rollback in the host approval and audit flow, with the Package operation
recording the outcome. A failed stage, expired approval, changed artifact or
unhealthy candidate leaves the current runtime serving. Rollback checks
the previous retained runtime and restores its readiness before routing
traffic to it. Verify the failed candidate, tampered copy and previous
runtime recovery against disposable runtimes and PostgreSQL. Separate
Git's source-update receipt from the host's runtime activation receipt.

Before a Package runtime starts, the installed worker checks that the
completed PostgreSQL migration names exactly match the sealed build's
inventory and no failed unreverted migration is outstanding. The existing
native update owner remains responsible for database migrations.

## Syntax-aware Developer Studio source field

The editor uses CodeMirror 6 and lazy local language modules on its existing
admin route. Highlight the supported TS, TSX, HTML, CSS and JSON sources.
Keep ordinary text editable. Suggest code locally at the cursor on request
through keyboard and touch controls. Keep the document LTR inside the
Persian RTL editor and preserve layout at narrow widths.

Changing the source widget keeps the existing file permission, path admission,
revision token, draft and save APIs. Verify undo, search selection, reopening
an unsaved draft, exact Persian text persistence, stale-save refusal and
manifest preview through browser actions. Format and security validation
continue through their existing owners. Include the third-party notices that
ship with the browser editor.
