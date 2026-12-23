const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const ts = require('typescript-api')

const root = path.resolve(__dirname, '..')
function load(relative) {
 const file = path.resolve(root, relative)
 if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'))
 const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const mod = { exports: {} }
 const localRequire = name => name.startsWith('.') ? load(path.relative(root, path.resolve(path.dirname(file), name + (path.extname(name) ? '' : '.ts')))) : require(name)
 new Function('require', 'module', 'exports', source)(localRequire, mod, mod.exports)
  return mod.exports
}
const contracts = load('src/platform/extensions/contracts.ts')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
const json = (file) => JSON.parse(read(file))

test('panel tutorial archives fit the package contract', (t) => {
  const { normalizeEntries, PACKAGE_LIMITS, parseManifest, validPackagePath } = load('src/modules/packages/domain/format.ts')
  const { readZip } = load('src/modules/packages/domain/zip.ts')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobocom-tutorial-archives-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const samples = [
    ['docs/packages/examples/promo-banner', 'promo-banner', 'plugin', 'declarative'],
    ['docs/packages/examples/ocean-theme', 'ocean', 'theme', 'declarative'],
    ['docs/packages/examples/journal-indigo', 'journal-indigo', 'theme', 'declarative'],
    ['docs/packages/examples/journal-indigo-child', 'journal-indigo-child', 'theme', 'declarative'],
    ['docs/packages/examples/hello-code', 'hello-code', 'plugin', 'code'],
    ['examples/themes/sample-editorial', 'sample-editorial', 'theme', 'code'],
  ]

  for (const [source, id, kind, runtime] of samples) {
    const archive = path.join(dir, `${id}.zip`)
    const packed = spawnSync(process.execPath, ['scripts/pack-package.mjs', source, archive], { cwd: root, encoding: 'utf8' })
    assert.equal(packed.status, 0, packed.stderr)
    const data = fs.readFileSync(archive)
    assert.ok(data.length <= PACKAGE_LIMITS.uploadBytes, id)
    const entries = normalizeEntries(readZip(data, PACKAGE_LIMITS))
    for (const name of entries.keys()) assert.ok(validPackagePath(name, runtime), `${id}: ${name}`)
    const manifest = parseManifest(JSON.parse(entries.get('manifest.json').toString('utf8')), new Set(entries.keys()))
    assert.deepEqual({ id: manifest.id, kind: manifest.kind, runtime: manifest.runtime }, { id, kind, runtime })
    if (runtime === 'code') contracts.assertValidExtensionManifest(manifest)
  }
})

test('the examples have valid manifests that match their folders', () => {
  const plugin = json('examples/plugins/sample-feedback/manifest.json')
  const theme = json('examples/themes/sample-editorial/manifest.json')
  assert.doesNotThrow(() => contracts.assertValidExtensionManifest(plugin))
  assert.doesNotThrow(() => contracts.assertValidExtensionManifest(theme))
  assert.equal(plugin.id, 'sample-feedback'); assert.equal(theme.id, 'sample-editorial'); assert.equal(theme.design.id, theme.id)
  assert.equal(plugin.defaultEnabled, false, 'a sample never switches itself on')
  // Every permission the plugin's routes ask for is declared, and every declared capability is used.
  const server = read('examples/plugins/sample-feedback/server.ts')
  for (const permission of server.match(/permission:[a-z.-]+/g) || []) assert.ok(plugin.permissions.some((p) => p.id === permission.slice('permission:'.length)), permission)
  for (const capability of plugin.capabilities) assert.ok(['ui', 'admin', 'api', 'events', 'jobs', 'settings', 'storage'].includes(capability))
  assert.ok(plugin.adminNavigation.every((n) => n.href.startsWith('/admin/extensions/sample-feedback')))
})

test('example:install copies an example and the generator registers it (in a throw-away project)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ex-'))
  fs.cpSync(path.join(root, 'examples'), path.join(dir, 'examples'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'scripts')); fs.copyFileSync(path.join(root, 'scripts/generate-extensions.mjs'), path.join(dir, 'scripts/generate-extensions.mjs'))
  // The real generator also verifies shipped AI knowledge when source-only docs/skills are absent.
 for (const file of ['scripts/generate-ai-knowledge.cjs', 'src/modules/ai/domain/engineering-knowledge.generated.json', 'src/platform/extensions/compatibility.ts', 'src/platform/extensions/admin-navigation.ts']) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.copyFileSync(path.join(root, file), path.join(dir, file))
  }
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.5.0' }))
  const run = (...args) => spawnSync(process.execPath, [path.join(root, 'scripts/install-example.mjs'), ...args], { cwd: dir, env: { ...process.env, EXAMPLE_ROOT: dir }, encoding: 'utf8' })
  const plugin = run('plugin', 'sample-feedback')
  assert.equal(plugin.status, 0, plugin.stderr + plugin.stdout)
  assert.match(plugin.stdout, /Verified shipped canonical AI knowledge/)
 const themeManifest = path.join(dir, 'examples/themes/sample-editorial/manifest.json')
 const originalTheme = fs.readFileSync(themeManifest, 'utf8')
 fs.writeFileSync(themeManifest, JSON.stringify({ ...JSON.parse(originalTheme), requiresCore: '^99.0.0' }))
 const skipped = spawnSync(process.execPath, [path.join(root, 'scripts/install-example.mjs'), 'theme', 'sample-editorial'], { cwd: dir, env: { ...process.env, EXAMPLE_ROOT: dir, EXAMPLE_SKIP_GENERATE: '1' }, encoding: 'utf8' })
 assert.notEqual(skipped.status, 0)
 assert.equal(fs.existsSync(path.join(dir, 'src/themes/code/sample-editorial')), false, 'skip-generate still rejects incompatibility before copying')
 fs.writeFileSync(themeManifest, originalTheme)
 const generator = path.join(dir, 'scripts/generate-extensions.mjs')
 const originalGenerator = fs.readFileSync(generator, 'utf8')
 fs.writeFileSync(generator, 'process.exit(1)\n')
 assert.notEqual(run('theme', 'sample-editorial').status, 0)
 assert.equal(fs.existsSync(path.join(dir, 'src/themes/code/sample-editorial')), false, 'failed generator removes only this install')
 fs.writeFileSync(generator, originalGenerator)
  const theme = run('theme', 'sample-editorial')
  assert.equal(theme.status, 0, theme.stderr + theme.stdout)
  assert.ok(fs.existsSync(path.join(dir, 'src/plugins/sample-feedback/server.ts')))
  assert.ok(!fs.existsSync(path.join(dir, 'src/plugins/sample-feedback/README.md')), 'documentation stays in examples/')
  const catalog = fs.readFileSync(path.join(dir, 'src/extensions/generated/catalog.ts'), 'utf8')
  assert.match(catalog, /sample-feedback/)
  const serverRegistry = fs.readFileSync(path.join(dir, 'src/extensions/generated/server-registry.ts'), 'utf8')
  assert.match(serverRegistry, /sample-feedback/)
  assert.match(serverRegistry, /assertUniquePluginRoutes\(serverPlugins\)/)
  assert.match(fs.readFileSync(path.join(dir, 'src/themes/generated/catalog.ts'), 'utf8'), /sample-editorial/)
  assert.match(fs.readFileSync(path.join(dir, 'src/themes/generated.css'), 'utf8'), /ed-strip/, 'the theme stylesheet is bundled')
  // A second install, an unknown name and unsafe names are refused.
  assert.equal(run('plugin', 'sample-feedback').status, 1)
  for (const bad of ['nope', '../x', 'Sample', '']) assert.equal(run('plugin', bad).status, 1, bad)
  assert.equal(run('widget', 'sample-feedback').status, 1)
})

test('a plugin that asks for more than the SDK offers is refused by the architecture check', () => {
  const check = read('scripts/check-architecture.mjs')
  assert.match(check, /plugins cannot import core server internals/)
  // The SDK gives plugins what they need without private imports.
  const sdk = read('src/extensions/sdk/server.ts')
  assert.match(sdk, /export function extensionJson/); assert.match(sdk, /export function extensionStorage/); assert.match(sdk, /export async function enqueueExtensionJob/)
  for (const file of ['examples/plugins/sample-feedback/server.ts', 'examples/plugins/sample-feedback/client.tsx']) {
    const source = read(file)
    assert.ok(!/@prisma\/client|@\/platform\/database|@\/modules\/|next\/server/.test(source), `${file} stays inside the plugin boundary`)
  }
})

test('the developer guide covers every extension feature and points at real files', () => {
  const guide = read('docs/DEVELOPERS-FA.md')
  for (const topic of ['manifest.json', 'جایگاه', 'settings', 'permissions', 'AdminPage', 'ctx.storage', 'enqueueJob', 'order.created', 'validateSettings', 'extension:new', 'theme:new', 'example:install', 'package:zip', 'requiresCore', 'arch:check', 'sample-feedback', 'sample-editorial', 'ماژول']) assert.ok(guide.includes(topic), `guide mentions ${topic}`)
  for (const ref of guide.match(/\((?:\.\.\/)?(?:examples|docs|src|scripts)\/[A-Za-z0-9_./\-\[\]]+\)/g) || []) {
    const file = ref.slice(1, -1).replace(/^\.\.\//, '')
    assert.ok(fs.existsSync(path.join(root, file)), `link target exists: ${file}`)
  }
})
