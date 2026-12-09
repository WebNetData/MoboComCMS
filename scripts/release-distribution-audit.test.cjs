const assert = require('node:assert/strict')
const { test } = require('node:test')
const { buildDependencyInventory, identifyAssets } = require('./release-distribution-audit.cjs')

function lock(packages) {
  return {
    name: 'synthetic-release',
    lockfileVersion: 3,
    packages: {
      '': { name: 'synthetic-release', version: '1.0.0' },
      ...packages,
    },
  }
}

function byPath(entries) {
  return new Map(entries.map(entry => [entry.path, entry]))
}

test('the lockfile inventory preserves production, build-only and optional-platform entries', () => {
  const { lockedDependencies, installedDependencies } = buildDependencyInventory(lock({
    'node_modules/editor': { version: '1.2.3', license: 'MIT' },
    'node_modules/editor/node_modules/@scope/parser': { version: '2.0.0', license: 'ISC' },
    'node_modules/compiler': { version: '3.0.1', dev: true, license: 'MIT' },
    'node_modules/native-linux': { version: '4.0.0', optional: true, os: ['linux'], license: 'Apache-2.0' },
  }))
  const entries = byPath(lockedDependencies)
  assert.equal(lockedDependencies.length, 4)
  assert.equal(installedDependencies, null, 'a lockfile alone is not evidence of installed packages')
  assert.equal(entries.get('node_modules/compiler').scope, 'build-only')
  assert.equal(entries.get('node_modules/native-linux').scope, 'production')
  assert.equal(entries.get('node_modules/editor').version, '1.2.3')
  assert.equal(entries.get('node_modules/editor/node_modules/@scope/parser').name, '@scope/parser')
})

test('license triage keeps unresolved or copyleft declarations visible for review', () => {
  const declarations = [
    ['clear', '(MIT OR Apache-2.0)', null],
    ['notice', 'SEE LICENSE IN license.txt', 'license-reference'],
    ['private', 'UNLICENSED', 'license-reference'],
    ['mixed', '(MIT AND GPL-2.0-or-later)', 'copyleft-review'],
    ['weak', 'LGPL-3.0-only', 'copyleft-review'],
    ['network', 'AGPL-3.0-only', 'copyleft-review'],
    ['mozilla', 'MPL-2.0', 'copyleft-review'],
    ['europe', 'EUPL-1.2', 'copyleft-review'],
    ['open-software', 'OSL-3.0', 'copyleft-review'],
    ['missing', undefined, 'missing-license'],
  ]
  const { lockedDependencies } = buildDependencyInventory(lock(Object.fromEntries(
    declarations.map(([name, license]) => ['node_modules/' + name, { version: '1.0.0', license }]),
  )))
  const entries = byPath(lockedDependencies)
  for (const [name, license, review] of declarations) {
    assert.equal(entries.get('node_modules/' + name).license, license ?? null, name)
    assert.equal(entries.get('node_modules/' + name).review, review, name)
  }
})

test('installed evidence records presence and lock disagreements without assuming optional packages are installed', () => {
  const { lockedDependencies, installedDependencies } = buildDependencyInventory(lock({
    'node_modules/observed': { version: '1.2.3', license: 'MIT' },
    'node_modules/editor': { version: '1.0.0', license: 'MIT' },
    'node_modules/other-platform': { version: '1.0.0', optional: true, os: ['linux'], license: 'ISC' },
  }), [
    { path: 'node_modules/observed', name: 'observed', version: '1.2.3', license: 'MIT', notices: ['LICENSE'] },
    { path: 'node_modules/editor', name: 'editor', version: '2.0.0', license: 'SEE LICENSE IN COPYING', notices: ['COPYING'] },
    { path: 'node_modules/unexpected', name: 'unexpected', version: '1.0.0', license: null, notices: [] },
  ])
  const entries = byPath(installedDependencies)
  assert.equal(entries.size, 3)
  assert.equal(byPath(lockedDependencies).has('node_modules/other-platform'), true)
  assert.equal(entries.has('node_modules/other-platform'), false)
  assert.equal(entries.get('node_modules/observed').lockStatus, 'matched')
  assert.deepEqual(entries.get('node_modules/observed').notices, ['LICENSE'])
  assert.equal(entries.get('node_modules/editor').lockStatus, 'version-mismatch')
  assert.equal(entries.get('node_modules/editor').license, 'SEE LICENSE IN COPYING')
  assert.equal(entries.get('node_modules/editor').review, 'license-reference')
  assert.equal(entries.get('node_modules/unexpected').lockStatus, 'missing')
  assert.equal(entries.get('node_modules/unexpected').review, 'missing-license')
})

test('asset evidence links shipped font and flag notices and leaves unknown provenance open', () => {
  const files = [
    'public/fonts/Vazirmatn-Regular.ttf',
    'public/fonts/Vazirmatn-LICENSE.txt',
    'public/fonts/editor/amiri-arabic-400-normal.woff2',
    'public/fonts/editor/LICENSES.md',
    'public/fonts/unidentified.woff2',
    'public/flags/ir.svg',
    'public/flags/LICENSE.txt',
    'public/core/licenses/source-editor.txt',
    'public/cover.webp',
    'src/server.ts',
  ].map((path, index) => ({ path, bytes: 100 + index, sha256: String(index).repeat(64) }))
  const { notices, fonts, flags, otherAssets } = identifyAssets(files)
  const fontByPath = byPath(fonts)
  const flagsByPath = byPath(flags)
  assert.equal(fonts.length, 3)
  assert.equal(fontByPath.get(files[0].path).notice, files[1].path)
  assert.equal(fontByPath.get(files[2].path).notice, files[3].path)
  assert.equal(fontByPath.get(files[4].path).notice, null)
  assert.equal(flagsByPath.get(files[5].path).notice, files[6].path)
  assert.deepEqual(byPath(notices).get(files[7].path), files[7])
  assert.deepEqual(byPath(otherAssets).get(files[8].path), files[8])
  assert.equal(byPath(otherAssets).has(files[9].path), false)
  assert.equal(fontByPath.get(files[0].path).sha256, files[0].sha256)
  assert.equal(fontByPath.get(files[0].path).bytes, files[0].bytes)
})

test('notice inventory excludes similarly named implementation files', () => {
  const documents = [
    'LICENSE-MIT',
    'docs/NOTICE.md',
    'docs/map-data.md',
    'public/core/licenses/source-editor.txt',
    'vendor/COPYING.LIB',
    'vendor/LICENSE-MPL-2.0',
    'vendor/THIRD-PARTY-NOTICES.html',
    'vendor/NOTICE.xml',
  ]
  const implementation = [
    'scripts/copyright-decision.connected.cjs',
    'src/modules/copyright/domain/copyright.ts',
    'src/modules/copyright/server/copyright.ts',
    'src/modules/repository/server/client/license-commit.ts',
    'src/modules/repository/server/vendor/license-command.ts',
    'src/modules/repository/server/vendor/notice.tsx',
    'vendor/license.js.map',
  ]
  const files = [...documents, ...implementation].map(path => ({ path }))
  assert.deepEqual(identifyAssets(files).notices.map(file => file.path), documents)
})

test('commercial validation reports remain archive evidence, not license notices', () => {
  const pattern = 'docs/specs/core-magazine-commercial/'
  const files = [
    { path: pattern + 'license-state-validation-2026-12-09.json' },
    { path: pattern + 'NOTICE.json' },
    { path: 'vendor/LICENSE.json' },
  ]
  assert.deepEqual(identifyAssets(files).notices, files.slice(1))
})

test('known content-hashed subsets link to their family notices and unknown hashes stay unresolved', () => {
  const interNotice = 'public/fonts/Inter-LICENSE.txt'
  const vazirmatnNotice = 'public/fonts/Vazirmatn-LICENSE.txt'
  const interSubset = 'public/fonts/21350d82a1f187e9-s.woff2'
  const vazirmatnSubset = 'public/fonts/1abbc144918f74fd-s.p.woff2'
  const unknownSubset = 'public/fonts/0123456789abcdef-s.woff2'
  const { fonts } = identifyAssets([
    { path: interNotice, bytes: 100, sha256: 'a'.repeat(64) },
    { path: vazirmatnNotice, bytes: 100, sha256: 'b'.repeat(64) },
    { path: interSubset, bytes: 200, sha256: 'c'.repeat(64) },
    { path: vazirmatnSubset, bytes: 300, sha256: 'd'.repeat(64) },
    { path: unknownSubset, bytes: 400, sha256: 'e'.repeat(64) },
  ])
  assert.equal(fonts.length, 3)
  const entries = byPath(fonts)
  assert.equal(entries.get(interSubset).notice, interNotice)
  assert.equal(entries.get(vazirmatnSubset).notice, vazirmatnNotice)
  assert.equal(entries.get(unknownSubset).notice, null)
})

test('an absent notice is not inferred just because the font and flag filenames are recognized', () => {
  const { fonts, flags } = identifyAssets([
    { path: 'public/fonts/Vazirmatn-Bold.ttf', bytes: 100, sha256: 'a'.repeat(64) },
    { path: 'public/flags/ir.svg', bytes: 99, sha256: 'b'.repeat(64) },
  ])
  assert.equal(fonts[0].notice, null)
  assert.equal(flags[0].notice, null)
})
