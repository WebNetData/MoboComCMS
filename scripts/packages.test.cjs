const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')

// Uploaded packages are admin-supplied but rendered for every visitor, so the
// pure format/sanitizer/zip code is tested against hostile input directly.
const cache = new Map()
function load(relative) {
  const file = path.resolve(__dirname, '..', relative)
  if (cache.has(file)) return cache.get(file)
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText
  const mod = { exports: {} }
  const localRequire = name => name.startsWith('.') ? load(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(file), `${name}.ts`))) : require(name)
  new Function('require', 'module', 'exports', source)(localRequire, mod, mod.exports)
  cache.set(file, mod.exports)
  return mod.exports
}
const { parseManifest, isSectionPalette, validPackagePath, normalizeEntries, PACKAGE_LIMITS } = load('src/modules/packages/domain/format.ts')
const { sanitizePackageHtml, sanitizePackageCss, renderPlaceholders } = load('src/modules/packages/domain/sanitize.ts')
const { archiveTrial } = load('src/modules/packages/domain/archive-trial.ts')
const { readZip, writeZip } = load('src/modules/packages/domain/zip.ts')
const { sourceMatches, replaceSourceMatches } = load('src/modules/packages/domain/editor-search.ts')
const { comparePackageText } = load('src/modules/packages/domain/editor-diff.ts')
const { fileFingerprint, reviewToken } = load('src/modules/packages/domain/code-snapshot.ts')

test('compiled extension API registrations reject duplicate addresses inside one plugin namespace', async () => {
  const { assertUniquePluginRoutes } = load('src/extensions/server/route-contract.ts')
  const route = (method, path, access = 'public') => ({ method, path, access, handler: () => { throw Error('registration must never execute a handler') } })
  const same = route('GET', '/status')
  assert.throws(() => assertUniquePluginRoutes({ first: { api: [same, route('GET', '/status', 'permission:first.manage')] } }),
    /Duplicate extension API route: first GET \/status/)
  const first = { api: [same, route('POST', '/status')], events: { 'user.created': () => {} }, jobs: { refresh: () => {} } }
  const second = { api: [same], events: { 'user.created': () => {} }, jobs: { refresh: () => {} } }
  assert.doesNotThrow(() => assertUniquePluginRoutes({ first, second }))

  const mocks = { '@/platform/health/readiness': { databaseReady: async () => true } }
  Object.defineProperty(mocks, '@/extensions/generated/server-registry', { get() {
    assertUniquePluginRoutes({ first: { api: [same, same] } })
    return { serverPlugins: {} }
  } })
  const rejected = await require('./connected-source-loader.cjs')(mocks)('src/app/api/health/ready/route.ts').GET()
  assert.equal(rejected.status, 503)
  assert.deepEqual(await rejected.json(), { ok: false, database: 'ready' })
  const accepted = await require('./connected-source-loader.cjs')({ ...mocks, '@/extensions/generated/server-registry': { serverPlugins: { first, second } } })('src/app/api/health/ready/route.ts').GET()
  assert.equal(accepted.status, 200)
  assert.deepEqual(await accepted.json(), { ok: true, database: 'ready' })

  const dispatch = require('./connected-source-loader.cjs')({
    '@/extensions/generated/server-registry': { serverPlugins: { first: { api: [same, same] }, second: {
      api: [{ ...same, handler: (_req, context) => Response.json({ pluginId: context.pluginId }) }],
    } } },
    '@/extensions/server/state': { isExtensionEnabled: async () => true },
    '@/modules/identity/server/access': { requirePerm: async () => null, requireUser: async () => null },
    '@/extensions/sdk/server': { extensionStorage: () => ({}), enqueueExtensionJob: async () => {} },
  })('src/extensions/server/api.ts').dispatchExtensionApi
  const request = new Request('http://localhost/api/extensions/first/status')
  assert.equal((await dispatch(request, 'first', ['status'])).status, 503)
  assert.equal((await dispatch(request, 'constructor', ['status'])).status, 404)
  assert.deepEqual(await (await dispatch(request, 'second', ['status'])).json(), { pluginId: 'second' })
})
test('extension subscribers receive isolated event data and failures stay within the affected plugin', async t => {
  const firstFailure = Error('synthetic handler failed')
  const stateFailure = Error('synthetic state read failed')
  const disabled = () => assert.fail('inactive subscriber was invoked')
  const delivered = []
  const subscriptions = {
    first: { events: { 'ticket.created': async (event, context) => {
      assert.equal(context.pluginId, 'first')
      event.priority = 'changed by first'
      await context.enqueueJob('notify', { priority: event.priority }, 'same-ticket')
      throw firstFailure
    } } },
    unavailable: { events: { 'ticket.created': disabled } },
    inactive: { events: { 'ticket.created': disabled } },
    second: { events: { 'ticket.created': async (event, context) => {
      delivered.push([context.pluginId, event])
      await context.enqueueJob('notify', { priority: event.priority }, 'same-ticket')
    } } },
  }
  const enqueued = []
  const log = t.mock.method(console, 'error', () => {})
  const { emitExtensionEvent } = require('./connected-source-loader.cjs')({
    '@/extensions/generated/server-registry': { serverPlugins: subscriptions },
    './state': { isExtensionEnabled: async id => {
      if (id === 'unavailable') throw stateFailure
      return id !== 'inactive'
    } },
    '@/extensions/sdk/server': { extensionStorage: () => ({}), enqueueExtensionJob: async (...args) => { enqueued.push(args) } },
  })('src/extensions/server/runtime.ts')
  const original = { ticketId: 31, userId: 27, priority: 'NORMAL' }
  const reported = await emitExtensionEvent('ticket.created', original)
  assert.deepEqual(original, { ticketId: 31, userId: 27, priority: 'NORMAL' })
  assert.deepEqual(delivered, [['second', original]])
  assert.notEqual(delivered[0][1], original)
  assert.deepEqual(enqueued, [
    ['first', 'notify', { priority: 'changed by first' }, 'same-ticket'],
    ['second', 'notify', { priority: 'NORMAL' }, 'same-ticket'],
  ])
  assert.deepEqual(reported, [{ pluginId: 'first', error: firstFailure }, { pluginId: 'unavailable', error: stateFailure }])
  assert.equal(log.mock.callCount(), 2)
})

const { readBuildInputBundle } = load('src/modules/packages/domain/build-input.ts')

test('archive trial localizes pages and slots, and sanitizes each shared template only once', () => {
  const manifest = parseManifest({
    id: 'preview-example', name: 'Preview example', version: '1.0.0', kind: 'plugin',
    pages: [{ slug: 'offer', title: { fa: 'پیشنهاد', en: 'Offer' }, file: { fa: 'fa.html', en: 'en.html' } }],
    slots: { 'home.before-main': 'fa.html' }, styles: ['layout.css'],
    settings: [{ key: 'offer', label: 'Offer', type: 'text', default: '<b>test</b>' }],
  }, new Set(['fa.html', 'en.html', 'layout.css']))
  const files = {
    'fa.html': '<h1>{{settings.offer}}</h1><script>bad()</script><a href="/private">Link</a>',
    'en.html': '<h1>Offer</h1>',
    'layout.css': '@import "https://fixture.invalid/style.css"; h1 { color: teal }',
  }
  const fa = archiveTrial(manifest, path => files[path], 'fa')
  assert.deepEqual(fa.targets.map(target => [target.kind, target.label]), [['page', 'پیشنهاد'], ['slot', 'home.before-main']])
  assert.deepEqual(Object.keys(fa.html), ['fa.html'])
  assert.match(fa.html['fa.html'], /&lt;b&gt;test&lt;\/b&gt;/)
  assert.doesNotMatch(fa.html['fa.html'], /<script|href=/)
  assert.match(fa.css, /color: teal/)
  assert.doesNotMatch(fa.css, /@import/)
  const en = archiveTrial(manifest, path => files[path], 'en')
  assert.equal(en.html['en.html'], '<h1>Offer</h1>')
  assert.equal(archiveTrial(manifest, path => path === 'fa.html' ? 'x'.repeat(32_001) : '', 'fa'), 'too-large')
  assert.equal(archiveTrial({ ...manifest, runtime: 'code' }, () => assert.fail('code file read during trial'), 'fa'), null)
})

test('isolated build input checks the trusted destination and exact staged bytes', () => {
  const files = new Map([
    ['manifest.json', Buffer.from(JSON.stringify({ id: 'build-input-fixture', name: 'Package', version: '1.0.0', kind: 'plugin', runtime: 'code', apiVersion: 1 }))],
    ['index.ts', Buffer.from('export const label = "موبوکام"\r\n')],
  ])
  const pinned = { repo: 'owned/fixture', branch: 'main', target: 'a'.repeat(64) }
  const directory = 'src/plugins/build-input-fixture'
  const fingerprint = fileFingerprint(files)
  const descriptor = { profile: 'mobocom.package-build-input.v1', packageId: 'build-input-fixture',
    kind: 'plugin', version: '1.0.0', target: pinned.target, reviewed: reviewToken('build-input-fixture', fingerprint, pinned.target),
    destination: { repo: pinned.repo, branch: pinned.branch, directory },
  }
  const encode = (items, details = descriptor) => ({ descriptor: Buffer.from(JSON.stringify(details)).toString('base64url'), archive: writeZip(items).toString('base64') })
  const accepted = readBuildInputBundle(encode(files), pinned)
  assert.equal(accepted.directory, directory)
  assert.equal(accepted.fingerprint, fingerprint)
  assert.deepEqual(accepted.files, files)
  assert.throws(() => readBuildInputBundle(encode(files), { ...pinned, branch: 'other' }), /pinned destination/)
  assert.throws(() => readBuildInputBundle(encode(files), { ...pinned, target: 'b'.repeat(64) }), /pinned destination/)
  const edited = new Map(files).set('index.ts', Buffer.from('export const label = "موبوکام"\n'))
  assert.throws(() => readBuildInputBundle(encode(edited), pinned), /reviewed bytes/)
  assert.throws(() => readBuildInputBundle(encode(files, { ...descriptor, destination: { ...descriptor.destination, directory: 'src/plugins/other' } }), pinned), /reviewed input/)
  assert.throws(() => readBuildInputBundle(encode(new Map(files).set('../index.ts', Buffer.from('fixture'))), pinned), /build path/)
})

test('a sealed package source candidate matches the branch, exact files, base and lock', (t) => {
  const { tmpdir } = require('node:os')
  const { createHash, generateKeyPairSync, sign } = require('node:crypto')
  const { pinnedGit } = require('./engineering/package-host-input.cjs')
  const { verifyPackageSource } = require('./engineering/verify-package-candidate.cjs')
  const repositoryPath = fs.mkdtempSync(path.join(tmpdir(), 'mobocom-candidate-'))
  t.after(() => fs.rmSync(repositoryPath, { recursive: true, force: true }))
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const config = { repositoryPath, repo: 'owned/fixture', branch: 'main', target: '4'.repeat(64),
    publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('base64') }
  const git = (...args) => pinnedGit(config, ['-c', 'user.name=Candidate Fixture', '-c', 'user.email=fixture@example.test',
    '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args])
  const head = () => git('rev-parse', 'HEAD').toString('ascii').trim()
  git('init', '-q')
  const lock = Buffer.from('{"lockfileVersion":3}\n')
  fs.writeFileSync(path.join(repositoryPath, 'package-lock.json'), lock)
  fs.writeFileSync(path.join(repositoryPath, 'README.md'), 'Base\n')
  git('add', '.')
  git('commit', '-qm', 'Baseline')
  const base = head()
  const id = 'deployment-candidate'
  const kind = 'plugin'
  const version = '1.0.0'
  const directory = `src/plugins/${id}`
  fs.mkdirSync(path.join(repositoryPath, directory, 'components'), { recursive: true })
  const files = new Map([
    ['manifest.json', Buffer.from(JSON.stringify({ id, name: 'Candidate', version, kind, runtime: 'code', apiVersion: 1 }))],
    ['components/label.ts', Buffer.from('export const label = "موبوکام"\r\n')],
  ])
  for (const [name, bytes] of files) fs.writeFileSync(path.join(repositoryPath, directory, name), bytes)
  git('add', '.')
  git('commit', '-qm', 'Reviewed files')
  const commit = head()
  const reviewed = reviewToken(id, fileFingerprint(files), config.target)
  const descriptor = { profile: 'mobocom.package-build-input.v1', reviewed, packageId: id, kind, version, target: config.target,
    destination: { repo: config.repo, branch: config.branch, directory } }
  const bundle = { descriptor: Buffer.from(JSON.stringify(descriptor)).toString('base64url'), archive: writeZip(files).toString('base64') }
  const claims = { profile: 'mobocom.package-isolated-build.v1', reviewed, base, artifact: 'a'.repeat(64),
    dependencies: createHash('sha256').update(lock).digest('hex'), validatedAt: new Date().toISOString() }
  const receipt = overrides => {
    const payload = Buffer.from(JSON.stringify({ ...claims, ...overrides })).toString('base64url')
    return payload + '.' + sign(null, Buffer.from(payload, 'ascii'), privateKey).toString('base64url')
  }
  const request = { bundle, commit, receipt: receipt() }
  const proof = verifyPackageSource(config, request)
  assert.equal(proof.base, base)
  assert.equal(proof.commit, commit)
  assert.equal(proof.artifact, claims.artifact)
  assert.equal(proof.tree, git('rev-parse', 'HEAD^{tree}').toString('ascii').trim())
  assert.equal(verifyPackageSource(config, { ...request, receipt: receipt({ base: commit }) }).base, commit)
  assert.throws(() => verifyPackageSource(config, { ...request, receipt: receipt({ dependencies: 'b'.repeat(64) }) }), /dependency lock/)
  assert.throws(() => verifyPackageSource(config, { ...request, receipt: receipt({ reviewed: 'f'.repeat(64) }) }))

  const file = path.join(repositoryPath, directory, 'components/label.ts')
  fs.writeFileSync(file, 'export const label = "Changed"\n')
  git('commit', '--amend', '-aq', '--no-edit')
  assert.throws(() => verifyPackageSource(config, request), /current pinned branch/)
  assert.throws(() => verifyPackageSource(config, { ...request, commit: head() }), /bytes differ/)

  fs.writeFileSync(file, files.get('components/label.ts'))
  fs.writeFileSync(path.join(repositoryPath, 'README.md'), 'Outside the package\n')
  git('commit', '--amend', '-aq', '--no-edit')
  assert.throws(() => verifyPackageSource(config, { ...request, commit: head() }), /outside the reviewed package/)

  fs.writeFileSync(path.join(repositoryPath, 'README.md'), 'Base\n')
  git('add', '.')
  git('update-index', '--chmod=+x', `${directory}/components/label.ts`)
  git('commit', '--amend', '-q', '--no-edit')
  assert.throws(() => verifyPackageSource(config, { ...request, commit: head() }), /unsupported package entries/)
  git('update-index', '--chmod=-x', `${directory}/components/label.ts`)
  git('commit', '-qm', 'Gained an untested parent')
  assert.throws(() => verifyPackageSource(config, { ...request, commit: head() }), /directly follow the tested base/)
})

test('host-side owner approval is specific to the candidate, action and expiry', () => {
  const { randomUUID } = require('node:crypto')
  const { assertPackageApproval } = require('./engineering/package-activation-host.cjs')
  const candidate = { id: randomUUID(), packageId: 'approved-package', target: '1'.repeat(64),
    artifact: '2'.repeat(64), dependencies: '3'.repeat(64), reviewed: '4'.repeat(64), base: '5'.repeat(40), headSha: '6'.repeat(40) }
  const now = 1761000000000
  const approval = { ...candidate, operation: 'promote', expiresAt: now + 60_000 }
  assert.deepEqual(assertPackageApproval(candidate, 'promote', approval, now), approval)
  for (const field of Object.keys(candidate)) {
    assert.throws(() => assertPackageApproval(candidate, 'promote', { ...approval, [field]: 'mismatch' }, now), /Fresh owner approval/)
  }
  assert.throws(() => assertPackageApproval(candidate, 'rollback', approval, now), /Fresh owner approval/)
  assert.throws(() => assertPackageApproval(candidate, 'promote', approval, approval.expiresAt), /Fresh owner approval/)
})

test('package host switching keeps the old route on failure and reconciles a verified cutover once', async () => {
  const { settlePackageSwitch, switchPackageRuntime } = require('./engineering/package-runtime-switch.cjs')
  const native = { id: 'native', port: 3000, previous: null }
  const candidate = { id: 'fixture' }
  const release = { id: candidate.id, port: 3101, previous: native }
  const observed = []
  let active = native, proxy = native.port, pending = null
  let deny = false, denyAfterReady = false, unhealthy = false, failCandidateRoute = false, failRestore = false, auditUnavailable = false, tamperNative = false
  const host = {
    pending: () => pending, active: () => active, proxyPort: () => proxy,
    save: value => { pending = value }, clear: () => { pending = null }, mark: value => { active = value },
    updatePhases: () => {},
    authorize() { assert.equal(deny, false, 'owner approval expired') },
    verify(value) { assert.ok(!tamperNative || value !== native, 'retained code changed') },
    ready(value) {
      assert.ok(!unhealthy || value !== release, 'candidate is unhealthy')
      if (denyAfterReady) deny = true
    },
    publicReady(value) {
      assert.equal(value.port, proxy)
      assert.ok(!failCandidateRoute || value !== release, 'proxy hit the wrong runtime')
      assert.ok(!failRestore || value !== native, 'previous routing could not be verified')
    },
    switchProxy(port) { proxy = port },
    observe(value, operation) {
      assert.ok(!auditUnavailable, 'audit store unavailable')
      assert.equal(value, candidate)
      observed.push(operation)
      return { state: operation === 'promote' ? 'active' : 'rolled-back' }
    },
  }
  const promote = () => switchPackageRuntime(host, candidate, 'promote', async () => release)
  const rollback = () => switchPackageRuntime(host, candidate, 'rollback', async current => current.previous)
  tamperNative = true
  await assert.rejects(promote, /retained code changed/)
  tamperNative = false
  unhealthy = true
  await assert.rejects(promote, /candidate is unhealthy/)
  unhealthy = false
  denyAfterReady = true
  await assert.rejects(promote, /owner approval expired/)
  denyAfterReady = deny = false
  assert.equal(proxy, native.port)
  assert.equal(pending, null)

  failCandidateRoute = failRestore = true
  await assert.rejects(promote, /previous routing could not be verified/)
  assert.equal(pending.phase, 'switching')
  await assert.rejects(promote, /needs reconciliation/)
  failRestore = failCandidateRoute = false
  assert.deepEqual(await settlePackageSwitch(host, pending), { state: 'restored', active: native.id })
  assert.deepEqual(observed, [])
  assert.equal(pending, null)

  auditUnavailable = true
  await assert.rejects(promote, /audit store unavailable/)
  assert.equal(pending.phase, 'routed')
  assert.equal(active, release)
  auditUnavailable = false
  assert.deepEqual(await settlePackageSwitch(host, pending), { state: 'active', active: release.id })
  assert.equal(pending, null)
  tamperNative = true
  await assert.rejects(rollback, /retained code changed/)
  assert.equal(proxy, release.port)
  tamperNative = false
  assert.deepEqual(await rollback(), { state: 'rolled-back', active: native.id })
  assert.equal(proxy, native.port)
  assert.deepEqual(observed, ['promote', 'rollback'])
})

test('editor compares independent line changes and retains both original text sequences', () => {
  const first = 'عنوان\r\nنسخهٔ قبلی\r\nثابت\nپایان'
  const second = 'عنوان\r\nنسخهٔ تازه\r\nثابت\nبخش افزوده\nپایان'
  const { before, after } = comparePackageText(first, second)
  assert.equal(before.lines.map(line => line.text).join(''), first)
  assert.equal(after.lines.map(line => line.text).join(''), second)
  assert.deepEqual(before.lines.filter(line => line.changed).map(line => line.text), ['نسخهٔ قبلی\r\n'])
  assert.deepEqual(after.lines.filter(line => line.changed).map(line => line.text), ['نسخهٔ تازه\r\n', 'بخش افزوده\n'])
})

test('editor comparison bounds large excerpts near the first change', () => {
  const header = 'قبلی\n'.repeat(10_000)
  const tail = 'پایان\n'.repeat(10_000)
  const { before, after } = comparePackageText(header + 'کهنه\n' + tail, header + 'تازه\n' + tail)
  for (const view of [before, after]) {
    assert.ok(view.excerpt)
    assert.ok(view.lines.length <= 400)
  }
  assert.deepEqual(before.lines.filter(line => line.changed).map(line => line.text), ['کهنه\n'])
  assert.deepEqual(after.lines.filter(line => line.changed).map(line => line.text), ['تازه\n'])
})

test('editor comparison handles identical, empty and missing files', () => {
  const same = comparePackageText('a\nb', 'a\nb')
  assert.ok([...same.before.lines, ...same.after.lines].every(line => !line.changed))
  assert.deepEqual(comparePackageText(null, 'a\n').after.lines, [{ text: 'a\n', changed: true }])
  assert.deepEqual(comparePackageText('', null).before.lines, [])
})

test('editor finds literal Persian text and punctuation using textarea offsets', () => {
  const text = '🎵 متن.* و متن.*'
  assert.deepEqual(sourceMatches(text, 'متن.*'), [3, 11])
  assert.deepEqual(sourceMatches(text, '.*'), [6, 14])
  assert.deepEqual(sourceMatches(text, 'ندارد'), [])
  assert.deepEqual(sourceMatches(text, ''), [])
  assert.deepEqual(sourceMatches('aaaaa', 'aa'), [0, 2])
})

test('editor replaces one match or all matches without expanding replacement syntax', () => {
  const text = 'X[name] Y[name]'
  const query = '[name]'
  const offsets = sourceMatches(text, query)
  assert.equal(replaceSourceMatches(text, query, '$&', offsets.slice(1)), 'X[name] Y$&')
  assert.equal(replaceSourceMatches(text, query, '', offsets), 'X Y')
})

test('editor checks the resulting character cap before replacing', () => {
  const text = 'x'.repeat(PACKAGE_LIMITS.maxTextFileChars)
  assert.equal(replaceSourceMatches(text, 'x', 'xx', [0]), null)
  assert.equal(replaceSourceMatches(text, 'x', '', [0]).length, text.length - 1)
})

test('linked section palettes accept bounded overrides and retain a direct parent', () => {
  const design = { sectionTarget: 'music', sectionParent: 'music-jade', overrides: { lightColors: { accent: '#285767' }, radius: 0 } }
  const child = { id: 'my-child', name: 'فرزند', version: '1.0.0', kind: 'theme', design }
  const files = new Set(['manifest.json'])
  assert.deepEqual(parseManifest(child, files).design, design)
  for (const invalid of [
    { ...design, sectionParent: child.id },
    { ...design, distribution: 'repository' },
    { ...design, overrides: { radius: -1 } },
    { ...design, overrides: { colors: { accent: 'red' } } },
    { ...design, overrides: { colors: { unknown: '#285767' } } },
    { ...design, overrides: { surface: '#285767' } },
  ]) assert.throws(() => parseManifest({ ...child, design: invalid }, files), /child section palette/)
  assert.throws(() => parseManifest({ ...child, design: { ...design, sectionTarget: undefined } }, files), /section target/)
  assert.throws(() => parseManifest(child, new Set(['manifest.json', 'child.css'])), /root README.md/)
})

test('section palettes are scoped, accessible, and strictly declarative', () => {
  const dark = { background: '#101D1B', surface: '#1B2B28', accent: '#91DBB7', text: '#F0FAF4', muted: '#BED1C6', border: '#50695E' }
  const light = { background: '#F0F8F3', surface: '#FFFFFF', accent: '#176943', text: '#1C3027', muted: '#4C6658', border: '#BED1C4' }
  const manifest = { id: 'my-music', name: 'Music', version: '1.0.0', kind: 'theme', requiresCore: '^1.0.0', design: { sectionTarget: 'music', radius: 16, colors: dark, lightColors: light } }
  const files = new Set(['manifest.json', 'ReadMe.Md'])
  assert.equal(parseManifest(manifest, files).design.sectionTarget, 'music')
  assert.equal(isSectionPalette(dark), true)
  assert.equal(isSectionPalette({ ...dark, extra: '#000000' }), false)
  assert.equal(isSectionPalette({ ...dark, muted: '#222222' }), false)
  const inherited = Object.assign(Object.create({ border: '#50695E' }), { ...dark }); delete inherited.border; inherited.extra = '#000000'
  assert.equal(isSectionPalette(inherited), false)
  for (const design of [{ ...manifest.design, sectionTarget: null }, { ...manifest.design, sectionTarget: 'unknown' }, { ...manifest.design, extends: 'clean' }, { ...manifest.design, lightColors: undefined }, { ...manifest.design, colors: { ...dark, text: '#111111' } }, { ...manifest.design, extra: true }]) assert.throws(() => parseManifest({ ...manifest, design }, files))
  for (const key of ['slots', 'styles', 'pages', 'components', 'settings', 'requires', 'dependencyVersions', 'requiresCapabilities', 'solutionPack', 'unknown']) assert.throws(() => parseManifest({ ...manifest, [key]: [] }, files))
  for (const invalidFiles of [['manifest.json', 'src/x.ts'], ['manifest.json', 'nested/README.md'], ['manifest.json', 'README.md', 'readme.md'], ['MANIFEST.json']]) assert.throws(() => parseManifest(manifest, new Set(invalidFiles)))
  assert.throws(() => parseManifest({ ...manifest, runtime: 'code' }, files))
  assert.throws(() => parseManifest({ ...manifest, kind: 'plugin' }, files))
  const { sectionTarget, ...legacyDesign } = manifest.design
  assert.equal(parseManifest({ ...manifest, design: legacyDesign, styles: [] }, files).design.sectionTarget, undefined)
})

test('customer Solution Pack examples retain their configuration across the distributable ZIP', () => {
  for (const id of ['solution-editorial', 'solution-shop-services', 'solution-business-starter']) {
    const folder = path.resolve(__dirname, '../examples/packages', id)
    const manifest = Buffer.from(fs.readFileSync(path.join(folder, 'manifest.json')))
    const archive = writeZip(new Map([['manifest.json', manifest], ['README.md', fs.readFileSync(path.join(folder, 'README.md'))]]))
    const entries = normalizeEntries(readZip(archive, PACKAGE_LIMITS))
    const parsed = parseManifest(JSON.parse(entries.get('manifest.json').toString()), new Set(entries.keys()))
    assert.equal(parsed.id, id)
    assert.equal(parsed.solutionPack.apiVersion, id === 'solution-business-starter' ? 2 : 1)
    assert.equal(parsed.runtime, 'declarative')
    assert.deepEqual(parsed.solutionPack, JSON.parse(manifest.toString()).solutionPack)
    if (id === 'solution-business-starter') {
      assert.equal(parsed.solutionPack.starterContent[0].key, 'services-intro')
      assert.deepEqual(parsed.solutionPack.roles, ['form-specialist'])
    } else assert.ok(parsed.solutionPack.modules.length >= 2)
  }
})

test('bounded JSON keeps strict empty defaults and explicitly supports legacy empty apply requests', async () => {
  const { readJsonObject } = load('src/platform/http/read-json.ts')
  const request = body => new Request('http://owned.invalid/apply', { method: 'POST', ...(body !== undefined ? { body } : {}) })
  await assert.rejects(() => readJsonObject(request()), /خالی/)
  assert.deepEqual(await readJsonObject(request(), 1024, { allowEmpty: true }), {})
  assert.deepEqual(await readJsonObject(request(''), 1024, { allowEmpty: true }), {})
  await assert.rejects(() => readJsonObject(request('{'), 1024, { allowEmpty: true }), /JSON/)
  await assert.rejects(() => readJsonObject(request('x'.repeat(1025)), 1024, { allowEmpty: true }), error => error.status === 413)
})

const BASE = '/api/public/packages/demo/files'
const example = dir => {
  const root = path.join(__dirname, '..', 'docs/packages/examples', dir)
  const walk = folder => fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(folder, entry.name)) : [path.relative(root, path.join(folder, entry.name)).split(path.sep).join('/')])
  return { manifest: JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')), files: new Set(walk(root)) }
}

test('solution packs are bounded declarative configuration without rendered contributions', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../examples/packages/solution-editorial/manifest.json'), 'utf8'))
  const files = new Set(['manifest.json'])
  const parsed = parseManifest(manifest, files)
  assert.deepEqual(parsed.solutionPack.modules.map(module => module.id), ['journal', 'block-editor'])
  assert.deepEqual(parsed.solutionPack.recommendations, ['promo-banner'])
  const pack = manifest.solutionPack
  const withPack = solutionPack => ({ ...manifest, solutionPack })
  for (const invalid of [
    null, { ...pack, apiVersion: 2 }, { ...pack, role: 'admin' }, { ...pack, modules: [] },
    { ...pack, modules: Array(31).fill(pack.modules[0]) },
    { ...pack, modules: [pack.modules[0], pack.modules[0]] },
    { ...pack, modules: [{ id: 'journal', version: '^1.0.0-beta' }] },
    { ...pack, modules: [{ id: 'journal', secret: 'x' }] },
    { ...pack, modules: [{ id: 'journal', defaults: { 'seo.title': 'x'.repeat(2001) } }] },
    { ...pack, modules: [{ id: 'journal', defaults: { 'seo.title': { value: 'x' } } }] },
    { ...pack, modules: [{ id: 'journal', defaults: { 'seo.title': Infinity } }] },
    { ...pack, modules: [{ id: 'journal', defaults: JSON.parse('{"__proto__":true}') }] },
    { ...pack, modules: [{ id: 'journal', defaults: { constructor: true } }] },
    { ...pack, recommendations: ['same', 'same'] },
    { ...pack, recommendations: ['Bad_ID'] },
  ]) assert.throws(() => parseManifest(withPack(invalid), files), /solutionPack/)
  for (const key of ['slots', 'styles', 'pages', 'settings', 'components', 'design']) {
    assert.throws(() => parseManifest({ ...manifest, [key]: [] }, files), /solutionPack/)
  }
  assert.throws(() => parseManifest({ ...manifest, kind: 'theme' }, files), /solutionPack/)
  assert.throws(() => parseManifest({ ...manifest, runtime: 'code' }, files), /solutionPack/)
  const defaults = { 'seo.title': 'مجله', 'posts.enabled': true, 'posts.max-length': 500 }
  assert.deepEqual({ ...parseManifest(withPack({ apiVersion: 1, modules: [{ id: 'journal', defaults }] }), files).solutionPack.modules[0].defaults }, defaults)
})

test('solution pack v2 strictly bounds portable composition while retaining v1', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../examples/packages/solution-editorial/manifest.json'), 'utf8'))
  const files = new Set(['manifest.json'])
  const document = { version: 1, blocks: [{ id: 'text-1', type: 'core.paragraph', version: 1, props: { text: 'متن نمونه' } }] }
  const v2 = { apiVersion: 2, modules: [], theme: { id: 'clean' }, navigation: [{ label: 'خانه', href: '/', children: [{ label: 'درباره', href: '/about' }] }], roles: ['cashier'], starterContent: [{ key: 'about-page', slug: 'about-us', title: 'درباره ما', document }] }
  const parse = solutionPack => parseManifest({ ...manifest, solutionPack }, files).solutionPack
  assert.deepEqual(parse(v2), v2)
  assert.equal(parse(manifest.solutionPack).apiVersion, 1)
  assert.throws(() => parse({ ...manifest.solutionPack, theme: { id: 'clean' } }), /solutionPack/)
  assert.throws(() => parse({ apiVersion: 2, modules: [] }), /solutionPack/)
  const page = v2.starterContent[0], menu = v2.navigation[0]
  const nested = { label: 'one', href: '/', children: [{ label: 'two', href: '/', children: [{ label: 'three', href: '/', children: [{ label: 'four', href: '/', children: [{ label: 'five', href: '/' }] }] }] }] }
  for (const invalid of [
    { ...v2, extra: true }, { ...v2, theme: { id: 'clean', raw: true } }, { ...v2, theme: { id: 'Bad_ID' } },
    { ...v2, navigation: [{ ...menu, id: 'foreign-id' }] }, { ...v2, navigation: [nested] },
    { ...v2, navigation: Array(21).fill({ label: 'x', href: '/' }) },
    { ...v2, navigation: [{ label: '', href: '/' }] }, { ...v2, navigation: [{ label: 'x', href: 'x'.repeat(501) }] },
    { ...v2, roles: ['cashier', 'cashier'] }, { ...v2, roles: ['admin'] }, { ...v2, roles: ['site-deputy'] },
    { ...v2, starterContent: [{ ...page, slug: 'a'.repeat(101) }] },
    { ...v2, starterContent: [page, { ...page, slug: 'other-page' }] }, { ...v2, starterContent: [page, { ...page, key: 'other-page' }] },
    { ...v2, starterContent: [{ ...page, html: '<script>bad()</script>' }] },
    { ...v2, starterContent: [{ ...page, document: '<p>raw HTML</p>' }] },
    { ...v2, starterContent: [{ ...page, document: { version: 1, blocks: [] } }] },
    { ...v2, starterContent: [{ ...page, document: { ...document, html: '<p>x</p>' } }] },
    { ...v2, starterContent: [{ ...page, document: { version: 2, blocks: document.blocks } }] },
    { ...v2, starterContent: [{ ...page, document: JSON.parse('{"version":1,"blocks":[{"props":{"__proto__":"bad"}}]}') }] },
    { ...v2, starterContent: [{ ...page, document: { version: 1, blocks: [{ props: { text: 'x'.repeat(200001) } }] } }] },
  ]) assert.throws(() => parse(invalid), /solutionPack/)
})

test('bundled example packages are valid', () => {
  for (const dir of ['promo-banner', 'ocean-theme']) {
    const { manifest, files } = example(dir)
    assert.equal(parseManifest(manifest, files).id, manifest.id)
    for (const file of files) assert.equal(validPackagePath(file), true, file)
  }
  const sample = example('promo-banner')
  const directory = path.resolve(__dirname, '../docs/packages/examples/promo-banner')
  const trial = archiveTrial(parseManifest(sample.manifest, sample.files), file => fs.readFileSync(path.join(directory, file), 'utf8'), 'fa')
  assert.deepEqual(trial.targets.map(target => target.id), ['campaign', 'home.before-main', 'miniapp.home'])
  assert.match(trial.html['slots/banner.fa.html'], /جزئیات کمپین/)
  assert.doesNotMatch(trial.html['slots/banner.fa.html'], /href=/)
})

test('package components: validated templates and styles, stable ids, no script', () => {
  const { manifest, files } = example('promo-banner')
  const card = manifest.components[0]
  assert.equal(parseManifest(manifest, files).components.length, 1)
  assert.throws(() => parseManifest({ ...manifest, components: [{ ...card, template: 'missing.html' }] }, files), /missing file/)
  assert.throws(() => parseManifest({ ...manifest, components: [{ ...card, template: 'components/promo-card.css' }] }, files), /.html templates/)
  assert.throws(() => parseManifest({ ...manifest, components: [card, card] }, files), /duplicate component/)
  assert.throws(() => parseManifest({ ...manifest, components: [{ ...card, name: 'Bad Name' }] }, files), /kebab-case/)
  assert.throws(() => parseManifest({ ...manifest, components: [{ ...card, title: { fa: 'x' } }] }, files), /title/)
  const c = load('src/modules/site/domain/components.ts')
  assert.equal(c.packageComponentId('promo-banner', 'promo-card'), c.packageComponentId('promo-banner', 'promo-card'))
  assert.match(c.packageComponentId('promo-banner', 'promo-card'), c.COMPONENT_ID)
  assert.notEqual(c.packageComponentId('promo-banner', 'promo-card'), c.packageComponentId('other', 'promo-card'))
})

test('manifests reject unknown slots, missing files, bad ids and code-only fields', () => {
  const { manifest, files } = example('promo-banner')
  assert.throws(() => parseManifest({ ...manifest, id: 'Bad_ID' }, files), /id/)
  assert.throws(() => parseManifest({ ...manifest, slots: { 'admin.secret': 'slots/banner.fa.html' } }, files), /unknown slot/)
  assert.throws(() => parseManifest({ ...manifest, styles: ['missing.css'] }, files), /missing file/)
  assert.equal(parseManifest({ ...manifest, requiresCore: '^2.0.0', requires: ['store'] }, files).requiresCore, '^2.0.0')
  assert.deepEqual(parseManifest({ ...manifest, requires: ['store'] }, files).requires, ['store'])
  for (const range of ['^01.0.0', '1.0', '^1.0.0-beta', '9007199254740992.0.0']) assert.throws(() => parseManifest({ ...manifest, requiresCore: range }, files), /requiresCore/)
  assert.throws(() => parseManifest({ ...manifest, requires: ['Bad_ID'] }, files), /requires/)
  assert.throws(() => parseManifest({ ...manifest, design: { radius: 4 } }, files), /only allowed for themes/)
  const theme = example('ocean-theme')
  assert.throws(() => parseManifest({ ...theme.manifest, design: { ...theme.manifest.design, colors: { ...theme.manifest.design.colors, accent: 'red;x:y' } } }, theme.files), /colors/)
})

test('package paths refuse traversal, hidden files, executables and sources in declarative packages', () => {
  for (const bad of ['../x.html', 'a/../../x.css', '/etc/passwd', 'a\\b.css', '.env', 'x/.git/config', 'run.js', 'x.php', 'server.ts', 'a'.repeat(200) + '.css']) assert.equal(validPackagePath(bad), false, bad)
  assert.equal(validPackagePath('src/server.ts', 'code'), true)
  assert.equal(validPackagePath('assets/logo.webp'), true)
})

test('package HTML cannot run script or escape its sandbox', () => {
  const html = sanitizePackageHtml('<div onclick="x()"><script>alert(1)</script><img src="x.png" onerror="alert(1)"><a href="javascript:alert(1)">a</a><iframe src="https://evil"></iframe><style>*{}</style><form action="/x"><input></form><p style="color:red">t</p><svg onload="x()"></svg></div>', BASE)
  for (const needle of ['onclick', '<script', 'onerror', 'javascript:', '<iframe', '<style', '<form', '<input', 'style=', '<svg']) assert.equal(html.includes(needle), false, needle)
  assert.match(html, new RegExp(`src="${BASE}/x.png"`))
  assert.match(sanitizePackageHtml('<a href="https://example.org">x</a>', BASE), /rel="noopener noreferrer"/)
  assert.match(sanitizePackageHtml('<a href="/plans">x</a>', BASE), /href="\/plans"/)
})

test('placeholders are escaped before sanitizing', () => {
  const out = renderPlaceholders('<b>{{settings.name}}</b> {{site.brand}} {{settings.missing}}', { brand: 'A&B', locale: 'fa', settings: { name: '<img src=x onerror=alert(1)>' } })
  assert.equal(out, '<b>&lt;img src=x onerror=alert(1)&gt;</b> A&amp;B ')
})

test('package CSS drops imports, markup and foreign url() while keeping package assets', () => {
  const css = sanitizePackageCss('@import url(https://evil/x.css); </style><script>x</script> a{background:url(javascript:alert(1))} b{background:url("img/bg.png")} c{background:url(http://tracker/x)} d{background:url(https://cdn.example/x.png)} e{background:url(../../secret)} f{x:expression(alert(1))}', BASE)
  for (const needle of ['@import', '</style', '<script', 'javascript', 'http://tracker', '../../', 'expression(']) assert.equal(css.includes(needle), false, needle)
  assert.match(css, new RegExp(`url\\("${BASE}/img/bg.png"\\)`))
  assert.match(css, /url\("https:\/\/cdn.example\/x.png"\)/)
})

test('zip reader round-trips, unwraps a top-level folder and refuses oversized entries', () => {
  const files = new Map([['pkg/manifest.json', Buffer.from('{"id":"x"}')], ['pkg/slots/a.html', Buffer.from('<p>hi</p>'.repeat(50))]])
  const zip = writeZip(files)
  const read = normalizeEntries(readZip(zip, PACKAGE_LIMITS))
  assert.deepEqual([...read.keys()].sort(), ['manifest.json', 'slots/a.html'])
  assert.equal(read.get('slots/a.html').toString(), '<p>hi</p>'.repeat(50))
  const bomb = writeZip(new Map([['manifest.json', Buffer.alloc(PACKAGE_LIMITS.maxEntryBytes + 1)]]))
  assert.throws(() => readZip(bomb, PACKAGE_LIMITS), /too large/)
  assert.throws(() => readZip(Buffer.from('not a zip at all, definitely not'), PACKAGE_LIMITS), /not a zip/)
})

test('git apply replaces the package directory in one fast-forward commit', async () => {
  const { commitDirectory, validGitTarget } = load('src/modules/packages/domain/github.ts')
  const target = { token: 't', repo: 'owner/repo', branch: 'main' }
  assert.equal(validGitTarget(target), true)
  for (const bad of [{ ...target, repo: 'no-slash' }, { ...target, branch: '../x' }, { ...target, token: '' }]) assert.equal(validGitTarget(bad), false)
  const calls = []
  const reply = body => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) })
  const fetcher = async (url, init = {}) => {
    const route = `${init.method || 'GET'} ${url.replace('https://api.github.com/repos/owner/repo', '')}`
    calls.push({ route, body: init.body ? JSON.parse(init.body) : undefined })
    if (route === 'GET /git/ref/heads/main') return reply({ object: { sha: 'head' } })
    if (route === 'GET /git/commits/head') return reply({ tree: { sha: 'base' } })
    if (route === 'GET /git/trees/base?recursive=1') return reply({ tree: [{ path: 'src/plugins/demo/old.tsx', type: 'blob', sha: 'o' }, { path: 'src/plugins/demo/manifest.json', type: 'blob', sha: 'm' }, { path: 'src/plugins/other/x.ts', type: 'blob', sha: 'x' }] })
    if (route === 'POST /git/blobs') return reply({ sha: `blob-${calls.length}` })
    if (route === 'POST /git/trees') return reply({ sha: 'tree2' })
    if (route === 'POST /git/commits') return reply({ sha: 'commit2' })
    if (route === 'PATCH /git/refs/heads/main') return reply({})
    throw new Error(`unexpected ${route}`)
  }
  const result = await commitDirectory(target, 'src/plugins/demo', [{ path: 'manifest.json', data: Buffer.from('{}') }, { path: 'client.tsx', data: Buffer.from('x') }], 'msg', fetcher)
  assert.equal(result.commit, 'commit2')
  const tree = calls.find(call => call.route === 'POST /git/trees').body
  assert.equal(tree.base_tree, 'base')
  assert.deepEqual(tree.tree.map(entry => [entry.path, entry.sha === null]).sort(), [['src/plugins/demo/client.tsx', false], ['src/plugins/demo/manifest.json', false], ['src/plugins/demo/old.tsx', true]])
  assert.equal(calls.find(call => call.route === 'PATCH /git/refs/heads/main').body.force, false)
})

test('code packages need apiVersion and may carry build-time settings', () => {
  const root = path.join(__dirname, '..', 'docs/packages/examples/hello-code')
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'))
  const files = new Set(['manifest.json', 'client.tsx'])
  assert.equal(parseManifest(manifest, files).runtime, 'code')
  assert.throws(() => parseManifest({ ...manifest, apiVersion: undefined }, files), /apiVersion/)
  assert.equal(validPackagePath('client.tsx', 'declarative'), false)
})

test('extension compatibility checks the declared module version and capabilities', () => {
  const { compatibilityIssue } = load('src/platform/extensions/compatibility.ts')
  const catalog = [{ id: 'store', kind: 'module', version: '0.2.4', capabilities: ['api', 'events'] }]
  const manifest = { id: 'example', requiresCore: '^1.0.0', requires: ['store'], dependencyVersions: { store: '^0.2.3' }, requiresCapabilities: { store: ['api'] } }
  assert.equal(compatibilityIssue(manifest, catalog, '1.7.0'), null)
  assert.match(compatibilityIssue(manifest, [], '1.7.0'), /missing/)
  assert.match(compatibilityIssue(manifest, [{ ...catalog[0], kind: 'plugin' }], '1.7.0'), /missing/)
  assert.match(compatibilityIssue(manifest, [{ ...catalog[0], version: '0.3.0' }], '1.7.0'), /requires store/)
  assert.match(compatibilityIssue(manifest, [{ ...catalog[0], capabilities: [] }], '1.7.0'), /lacks capabilities/)
  assert.match(compatibilityIssue(manifest, catalog, '2.0.0'), /requires core/)
  assert.match(compatibilityIssue({ id: 'example', dependencyVersions: { store: '^0.2.3' } }, catalog, '1.7.0'), /listed in requires/)
})

test('every migration belongs to exactly one release, and a shipped one is never edited', () => {
  const { verify, seal, readMigrations, compareVersions } = require('./release-migrations.cjs')
  const m = (name, sha256 = name) => ({ name, sha256 })
  const disk = [m('2026_a'), m('2026_b'), m('2026_c')]
  const manifest = { releases: { '1.0.0': { migrations: [m('2026_a'), m('2026_b')] } }, unreleased: ['2026_c'] }
  assert.deepEqual(verify(manifest, disk), [])
  const says = (changed, diskNow = disk) => verify(changed, diskNow).join(' | ')
  assert.match(says({ ...manifest, unreleased: [] }), /2026_c belongs to no release/)
  assert.match(says({ ...manifest, unreleased: ['2026_c', '2026_b'] }), /2026_b is listed twice/)
  assert.match(says(manifest, [m('2026_a', 'edited'), m('2026_b'), m('2026_c')]), /2026_a of release 1\.0\.0 was edited after it shipped/)
  assert.match(says(manifest, [m('2026_b'), m('2026_c')]), /2026_a of release 1\.0\.0 is missing/)
  assert.match(says({ ...manifest, unreleased: ['2026_c', '2026_d'] }), /2026_d is listed as unreleased but is not in prisma\/migrations/)
  assert.match(says({ releases: { '1.0.0': { migrations: [m('2026_b'), m('2026_c')] } }, unreleased: ['2026_a'] }), /2026_a is unreleased but sorts before 2026_c, which already shipped/)
  assert.match(says({ releases: { '1.0.0': { migrations: [m('2026_c')] }, '1.1.0': { migrations: [m('2026_a'), m('2026_b')] } }, unreleased: [] }), /release 1\.1\.0 holds 2026_a, which sorts before a migration of an earlier release/)
  assert.match(says({ releases: { next: { migrations: [m('2026_a'), m('2026_b')] } }, unreleased: ['2026_c'] }), /"next" is not a release version/)
  // An edit of an unreleased migration is allowed: it has not shipped.
  assert.deepEqual(verify(manifest, [m('2026_a'), m('2026_b'), m('2026_c', 'still being written')]), [])
  const closed = seal(manifest, disk, '1.1.0')
  assert.deepEqual([closed.unreleased, closed.releases['1.1.0'].migrations, verify(closed, disk)], [[], [m('2026_c')], []])
  assert.throws(() => seal(manifest, disk, '1.0.0'), /already closed/)
  assert.throws(() => seal(manifest, disk, '0.9.0'), /not newer/)
  assert.throws(() => seal(manifest, disk, 'soon'), /not a release version/)
  assert.ok(compareVersions('1.10.0', '1.9.0') > 0)
  // The repository's own manifest agrees with its migrations.
  assert.deepEqual(verify(JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'prisma/release-manifest.json'), 'utf8')), readMigrations()), [])
})

test('the states the database accepts are the states the code declares', () => {
  const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8')
  // Resolve the final installed constraint after additive migrations widen a vocabulary.
  const migrations = path.resolve(__dirname, '../prisma/migrations')
  const sql = fs.readdirSync(migrations).sort().filter(name => fs.existsSync(path.join(migrations, name, 'migration.sql'))).map(name => read(`prisma/migrations/${name}/migration.sql`)).join('\n')
  const allowed = (constraint) => { const m = [...sql.matchAll(new RegExp('"' + constraint + '" CHECK \\("\\w+" IN \\(([^)]*)\\)\\)', 'g'))].at(-1); assert.ok(m, constraint); return m[1].split(',').map((value) => value.trim().replace(/'/g, '')).sort() }
  const union = (source, name) => { const m = source.match(new RegExp('type ' + name + ' = ([^\\n]+)')); assert.ok(m, name); return [...m[1].matchAll(/'([A-Z_]*)'/g)].map((x) => x[1]).sort() }
  const list = (source, name) => { const m = source.match(new RegExp(name + ' = \\[([^\\]]+)\\]')); assert.ok(m, name); return [...m[1].matchAll(/'([A-Z_]*)'/g)].map((x) => x[1]).sort() }
  // A wallet row type or an invoice state added in code needs a migration that lets the database accept it.
  assert.deepEqual(allowed('WalletTx_type_check'), union(read('src/modules/wallet/server/wallet.ts'), 'WalletTxType'))
  assert.deepEqual(allowed('Invoice_status_check'), list(read('src/modules/billing/server/billing.ts'), 'INVOICE_STATUSES'))
  assert.deepEqual(allowed('ReturnRequest_status_check'), union(read('src/modules/store/domain/returns.ts'), 'ReturnStatus'))
  assert.deepEqual(allowed('Order_status_check'), ['CANCELLED', 'EXPIRED', 'FAILED', 'PAID', 'PENDING', 'REFUNDED'])
  // Every state the payment rail can report is a state an order may hold.
  const rail = read('src/modules/billing/infrastructure/plisio.ts').match(/mapPlisioStatus\(status: string\): ([^{]+)\{/)[1]
  for (const [, state] of rail.matchAll(/'([A-Z_]+)'/g)) assert.ok(allowed('Order_status_check').includes(state), state)
  // Code that closes or reopens money rows claims the state it decided on; the database refuses the rest.
  const unconditional = /\.(invoice|order)\.update\(\{ where: \{ id[^}]*\}, data: \{ status: /
  for (const file of ['src/modules/checkout/server/checkout.ts', 'src/modules/reseller/server/reseller.ts', 'src/modules/wallet/server/topup.ts', 'src/modules/store/server/returns.ts', 'src/modules/store/server/returns/refunds.ts', 'src/modules/orders/server/http/admin/orders/route.ts', 'src/modules/identity/server/http/admin/users/[id]/route.ts']) assert.doesNotMatch(read(file), unconditional, file)
})
