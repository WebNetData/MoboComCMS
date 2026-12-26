#!/usr/bin/env bash
set -euo pipefail

version=$(node -p "require('./package.json').version")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
tag="v$version"
head=$(git rev-parse HEAD)
test "$head" = "${GITHUB_SHA:?}"
git check-ref-format "refs/tags/$tag"

draft=$(gh release view "$tag" --json isDraft,targetCommitish,assets)
test "$(jq -r '.isDraft and (.targetCommitish == $head)' --arg head "$head" <<<"$draft")" = true
expected=(
  "mobocom-$version.mbrelease" "mobocom-setup-$version.run" "mobocom-setup-$version.run.sha256"
  release-public.pem INSTALL-FA.md UPGRADE-FA.md RELEASES-FA.md ARCHITECTURE.md AI-ARCHITECTURE-FA.md
)
diff -u <(printf '%s\n' "${expected[@]}" SHA256SUMS | sort) <(jq -r '.assets[].name' <<<"$draft" | sort)

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
for asset in "${expected[@]}" SHA256SUMS; do
  gh release download "$tag" --pattern "$asset" --dir "$work"
done
(
  cd "$work"
  sha256sum -- "${expected[@]}" | sort > expected-sums
  sort SHA256SUMS | diff -u expected-sums -
  sha256sum --check --strict "mobocom-setup-$version.run.sha256"
  line=$(awk '/^__MOBOCOM_BUNDLE__$/ { print NR+1; exit }' "mobocom-setup-$version.run")
  test -n "$line"
  tail -n "+$line" "mobocom-setup-$version.run" | base64 --decode |
    tar -xzO release.mbrelease | cmp - "mobocom-$version.mbrelease"
)

test "$(node scripts/release-package.cjs fingerprint "$work/release-public.pem")" = "${MOBOCOM_PUBLIC_SPKI_SHA256:?}"
node scripts/release-distribution-audit.cjs "$work/mobocom-$version.mbrelease" "$work/release-public.pem" > "$work/audit.json"
test "$(jq -r '.release.version' "$work/audit.json")" = "$version"
# The audit verifies the manifest signature. The public audit result omits the commit.
node - "$work/mobocom-$version.mbrelease" "$head" <<'NODE'
const fs = require('node:fs')
const assert = require('node:assert/strict')
const [, , file, head] = process.argv
const fd = fs.openSync(file, 'r')
try {
  const header = Buffer.alloc(12)
  assert.equal(fs.readSync(fd, header), header.length)
  const manifest = Buffer.alloc(header.readUInt32BE(8))
  assert.equal(fs.readSync(fd, manifest), manifest.length)
  assert.equal(JSON.parse(manifest).commit, head)
} finally {
  fs.closeSync(fd)
}
NODE

# A draft uses targetCommitish to create its tag on publication. Refuse a pre-existing tag.
response=$(gh api --include "repos/$GH_REPO/git/ref/tags/$tag" 2>/dev/null || true)
grep -qE '^HTTP/[^ ]+ 404([[:space:]]|$)' <<<"$response"
gh release edit "$tag" --draft=false --latest
test "$(gh api "repos/$GH_REPO/git/ref/tags/$tag" --jq .object.sha)" = "$head"
gh release view "$tag" --json url --jq .url
