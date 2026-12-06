const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const { materializePackage, verifyMaterializedPackage } = require('./materialize-package.cjs')

async function fixture(t, id = 'build-fixture', kind = 'plugin') {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'mobocom-materialize-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const work = path.join(root, 'work')
  const input = path.join(root, 'package')
  const dir = (kind === 'plugin' ? 'src/plugins/' : 'src/themes/code/') + id
  await Promise.all([fs.mkdir(input), fs.mkdir(path.join(work, path.dirname(dir)), { recursive: true })])
  await fs.writeFile(path.join(input, 'manifest.json'), JSON.stringify({ id, name: 'Fixture', version: '1.0.0', kind, runtime: 'code', apiVersion: 1 }))
  await fs.writeFile(path.join(input, 'index.ts'), 'export const greeting = "موبوکام"\r\n')
  return { root, work, input, dir, target: path.join(work, dir) }
}

test('materializes a replacement without altering adjacent source directories', async t => {
  const f = await fixture(t)
  await fs.mkdir(f.target)
  await fs.writeFile(path.join(f.target, 'obsolete.ts'), 'old')
  const neighbor = path.join(path.dirname(f.target), 'untouched')
  await fs.mkdir(neighbor)
  await fs.writeFile(path.join(neighbor, 'index.ts'), 'untouched')
  await materializePackage(f.work, f.input, f.dir)
  assert.deepEqual((await fs.readdir(f.target)).sort(), ['index.ts', 'manifest.json'])
  assert.deepEqual(await fs.readFile(path.join(f.target, 'index.ts')), await fs.readFile(path.join(f.input, 'index.ts')))
  assert.equal(await fs.readFile(path.join(neighbor, 'index.ts'), 'utf8'), 'untouched')
})

test('pre-seal verification catches package bytes changed or removed during build', async t => {
  const f = await fixture(t)
  materializePackage(f.work, f.input, f.dir)
  assert.doesNotThrow(() => verifyMaterializedPackage(f.work, f.input, f.dir))
  const source = path.join(f.target, 'index.ts')
  await fs.writeFile(source, 'export const greeting = "موبوکام"\n')
  assert.throws(() => verifyMaterializedPackage(f.work, f.input, f.dir), /differs/)
  await fs.unlink(source)
  assert.throws(() => verifyMaterializedPackage(f.work, f.input, f.dir), /missing/)
  await fs.writeFile(path.join(f.target, 'extra.ts'), 'new')
  assert.throws(() => verifyMaterializedPackage(f.work, f.input, f.dir), /differs/)
})

test('allows an independently validated theme path and rejects identity mismatch and escapes', async t => {
  const f = await fixture(t, 'build-theme', 'theme')
  for (const dir of ['src/plugins/../build-theme', 'src/plugins/build-theme', f.dir + '/nested', '/manifest/package']) {
    await assert.rejects(async () => materializePackage(f.work, f.input, dir))
  }
  await assert.rejects(fs.access(f.target))
  await materializePackage(f.work, f.input, f.dir)
  assert.equal(await fs.readFile(path.join(f.target, 'index.ts'), 'utf8'), 'export const greeting = "موبوکام"\r\n')
})

test('refuses symlinks in existing targets and incoming files before changing the target', async t => {
  const f = await fixture(t)
  const outside = path.join(f.root, 'outside')
  await fs.mkdir(outside)
  await fs.writeFile(path.join(outside, 'index.ts'), 'protected')
  const type = process.platform === 'win32' ? 'junction' : 'dir'
  await fs.mkdir(f.target)
  const old = path.join(f.target, 'old.ts')
  await fs.writeFile(old, 'older')
  const existingLink = path.join(f.target, 'existing-link')
  await fs.symlink(outside, existingLink, type)
  await assert.rejects(async () => materializePackage(f.work, f.input, f.dir))
  assert.equal(await fs.readFile(old, 'utf8'), 'older')
  await fs.unlink(existingLink)
  await fs.symlink(outside, path.join(f.input, 'incoming-link'), type)
  await assert.rejects(async () => materializePackage(f.work, f.input, f.dir))
  assert.equal(await fs.readFile(old, 'utf8'), 'older')
  assert.equal(await fs.readFile(path.join(outside, 'index.ts'), 'utf8'), 'protected')
})

test('refuses a linked destination ancestor', async t => {
  const f = await fixture(t, 'build-theme', 'theme')
  const ancestor = path.dirname(f.target)
  await fs.rmdir(ancestor)
  const outside = path.join(f.root, 'outside')
  await fs.mkdir(outside)
  await fs.symlink(outside, ancestor, process.platform === 'win32' ? 'junction' : 'dir')
  await assert.rejects(async () => materializePackage(f.work, f.input, f.dir))
  assert.deepEqual(await fs.readdir(outside), [])
})
