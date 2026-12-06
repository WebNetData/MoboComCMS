// Connected recovery acceptance: real package owner, Identity, strict Audit and PostgreSQL.
// Run only against a disposable database whose name contains "_test_".
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const { randomUUID, createHash, generateKeyPairSync, sign } = require('node:crypto'), ts = require('typescript-api')
const { hostname } = require('node:os'), { spawnSync } = require('node:child_process')
const { PrismaClient } = require('@prisma/client'), { NextRequest } = require('next/server')

const dbUrl = new URL(process.env.DATABASE_URL || 'invalid:')
assert.ok(decodeURIComponent(dbUrl.pathname.slice(1)).includes('_test_'), 'DATABASE_URL must name a disposable _test_ database')
assert.ok(!process.getuid || process.getuid() !== 0, 'run as a non-root user')
const prisma = new PrismaClient(), cache = new Map(), authAt = Date.now() - 5000
const id = `owned-apply-${randomUUID().replaceAll('-', '').slice(0, 16)}`
const themeId = `${id}-theme`, themeKey = `package.${themeId}.v1`, siteKey = 'site.config.v1'
const packageKey = `package.${id}.v1`, indexKey = 'packages.index.v1', policyKey = 'security.policy.v1', lockKey = 'packages.code-apply.v1'
const source = path.resolve('src/plugins', id), workspaceRoot = path.resolve('var/package-code-apply')
const generated = ['src/extensions/generated/catalog.ts', 'src/extensions/generated/client-registry.ts', 'src/extensions/generated/server-registry.ts', 'src/themes/generated/catalog.ts', 'src/themes/generated/client-registry.ts', 'src/themes/generated/server-registry.ts', 'src/themes/generated.css']
const savedGenerated = new Map(generated.map(name => [name, fs.readFileSync(name)]))
const savedEnv = Object.fromEntries(['PACKAGE_APPLY_MODE','PACKAGE_GIT_TOKEN','PACKAGE_GIT_REPO','PACKAGE_GIT_BRANCH','PACKAGE_GIT_API','PACKAGE_DEPLOY_WEBHOOK','PACKAGE_DEPLOY_TOKEN'].map(key => [key, process.env[key]]))
let actor, role, faultAction, fsHook, indexBefore, policyBefore, lockBefore, siteBefore, dependencyBefore, dependencyKey, sourceOwned = false, outsideReadHook
const operations = new Set()

function wrap(target) {
  return new Proxy(target, { get(t, name) {
    if (name === '$transaction') return (work, options) => t.$transaction(tx => work(wrap(tx)), options)
    if (name === 'setting' && t === prisma) return new Proxy(t.setting, { get(model, method) {
      if (method === 'findUnique') return async args => {
        const row = await model.findUnique(args)
        if (outsideReadHook && args.where?.key === packageKey) { const hook = outsideReadHook; outsideReadHook = undefined; await hook(row) }
        return row
      }
      return typeof model[method] === 'function' ? model[method].bind(model) : model[method]
    } })
    if (name === 'auditLog') return new Proxy(t.auditLog, { get(model, method) {
      if (method === 'create') return args => { if (args.data.action === faultAction) throw Error('injected strict audit failure'); return model.create(args) }
      return typeof model[method] === 'function' ? model[method].bind(model) : model[method]
    } })
    return typeof t[name] === 'function' ? t[name].bind(t) : t[name]
  } })
}
const db = wrap(prisma)
const fileProxy = new Proxy(fs.promises, { get(target, name) {
  if (['writeFile','rename'].includes(name)) return async (...args) => { if (fsHook) await fsHook(name, ...args); return target[name](...args) }
  return typeof target[name] === 'function' ? target[name].bind(target) : target[name]
} })
function resolveLocal(base) {
  for (const candidate of [base, base + '.ts', base + '.tsx', base + '.json', path.join(base, 'index.ts')]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate
  }
  throw Error(`Cannot resolve ${base}`)
}
function load(filename) {
  const file = resolveLocal(path.resolve(filename))
  if (file.endsWith('.json')) return require(file)
  if (cache.has(file)) return cache.get(file).exports
  const mod = { exports: {} }; cache.set(file, mod)
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, resolveJsonModule: true } }).outputText
  const localRequire = name => {
    if (name === '@/platform/database/prisma') return { db }
    if (name === 'next-auth/jwt') return { getToken: async () => ({ uid: actor.id, authAt }) }
    if (name === '@/platform/config/env') return { authSecret: () => 'owned-fixture' }
    if (name === '@/platform/observability/logger') return { logEvent: () => {}, requestIdFrom: () => id }
    if (name === 'node:fs/promises') return fileProxy
    if (name === 'react') return { ...require('react'), cache: fn => fn }
    if (name.startsWith('@/')) return load(path.resolve('src', name.slice(2)))
    if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name))
    return require(name)
  }
  try { new Function('require', 'module', 'exports', '__filename', '__dirname', compiled)(localRequire, mod, mod.exports, file, path.dirname(file)) }
  catch (error) { cache.delete(file); throw error }
  return mod.exports
}
function safeRemove(target, parent, expected) {
  const absolute = path.resolve(target)
  assert.equal(path.dirname(absolute), parent)
  assert.equal(path.basename(absolute), expected)
  fs.rmSync(absolute, { recursive: true, force: true })
}
async function restoreSetting(key, before) {
  if (before) await prisma.setting.upsert({ where: { key }, create: before, update: { value: before.value } })
  else await prisma.setting.deleteMany({ where: { key } })
}
async function main() {
  try {
    assert.equal(path.dirname(source), path.resolve('src/plugins'))
    assert.equal(fs.existsSync(source), false)
    indexBefore = await prisma.setting.findUnique({ where: { key: indexKey } })
    policyBefore = await prisma.setting.findUnique({ where: { key: policyKey } })
    lockBefore = await prisma.setting.findUnique({ where: { key: lockKey } })
    siteBefore = await prisma.setting.findUnique({ where: { key: siteKey } })
    assert.ok(!lockBefore || lockBefore.value === 'null', 'disposable DB must not contain an active apply lock')
    await prisma.setting.upsert({ where: { key: policyKey }, create: { key: policyKey, value: '{"requireAdmin2fa":false}' }, update: { value: '{"requireAdmin2fa":false}' } })
    role = await prisma.role.create({ data: { name: id, permissions: 'extensions.code' } })
    actor = await prisma.user.create({ data: { email: `${id}@example.invalid`, passwordHash: 'owned fixture', role: 'ADMIN', roleId: role.id } })
    const identity = load('src/modules/identity/server/access.ts'), store = load('src/modules/packages/server/store.ts')
    const apply = load('src/modules/packages/server/code-apply.ts')
    const req = new NextRequest(`http://owned.invalid/api/admin/packages/${id}/apply`, { method: 'POST', headers: { origin: 'http://owned.invalid' } })
    const currentActor = await identity.requirePerm(req, 'extensions.code')
    assert.ok(currentActor); assert.equal(await identity.requirePerm(req, 'settings.manage'), null)
    const context = { req, actor: currentActor }
    const manifest = { id, name: id, version: '1.0.0', kind: 'plugin', runtime: 'code', apiVersion: 1 }
    const entries = new Map([['manifest.json', Buffer.from(JSON.stringify(manifest))], ['index.ts', Buffer.from('export const updated = true\n')]])
    await store.installEntries(entries, actor.email)
    fs.mkdirSync(source); sourceOwned = true
    fs.writeFileSync(path.join(source, 'manifest.json'), JSON.stringify(manifest))
    fs.writeFileSync(path.join(source, 'index.ts'), 'export const original = true\n')
    process.env.PACKAGE_APPLY_MODE = 'local'; delete process.env.PACKAGE_DEPLOY_WEBHOOK
    const run = () => apply.applyCodePackage(id, actor.email, undefined, context)
    const track = async () => { const pkg = await store.loadPackage(id); if (pkg.codeApply) operations.add(pkg.codeApply.id); return pkg }
    const audits = action => prisma.auditLog.count({ where: { targetType: 'package', targetId: id, action } })
    const assertUnlocked = async () => assert.equal(JSON.parse((await prisma.setting.findUniqueOrThrow({ where: { key: lockKey } })).value), null)
    const cancel = () => apply.cancelCodeApply(id, actor.email, undefined, context)

    const { PackageEditConflict } = load('src/modules/packages/server/store/revision-tokens.ts')
    const firstReview = await apply.reviewCodePackage(id, context)
    assert.match(firstReview.token, /^[a-f0-9]{64}$/)
    assert.deepEqual(firstReview.destination, { mode: 'local', ready: true, repo: undefined, branch: undefined, directory: `src/plugins/${id}`, requestsDeployment: false, buildProofRequired: false })
    assert.deepEqual(firstReview.files.map(file => file.path), ['index.ts', 'manifest.json'])
    assert.ok(!JSON.stringify(firstReview).includes('export const updated'))
    assert.equal((await store.loadPackage(id)).codeApply, undefined)
    await store.writePackageFile(id, 'index.ts', 'export const afterReview = true\n', actor.email)
    await assert.rejects(() => apply.applyCodePackage(id, actor.email, undefined, context, firstReview.token), PackageEditConflict)
    const secondReview = await apply.reviewCodePackage(id, context)
    process.env.PACKAGE_DEPLOY_WEBHOOK = 'https://review-target.example.invalid'
    try {
      await assert.rejects(() => apply.applyCodePackage(id, actor.email, undefined, context, secondReview.token), PackageEditConflict)
    } finally { delete process.env.PACKAGE_DEPLOY_WEBHOOK }
    assert.equal((await store.loadPackage(id)).codeApply, undefined)
    assert.equal(await audits('package.code.prepare'), 0)
    assert.match(fs.readFileSync(path.join(source, 'index.ts'), 'utf8'), /original/)
    await store.writePackageFile(id, 'index.ts', entries.get('index.ts').toString('utf8'), actor.email)
    console.log('ok staged code review is read-only and rejects changed source or destination before apply admission')

    const restoredReview = await apply.reviewCodePackage(id, context)
    const runReviewed = () => apply.applyCodePackage(id, actor.email, undefined, context, restoredReview.token)
    faultAction = 'package.code.prepare'
    await assert.rejects(runReviewed, /injected strict audit failure/); faultAction = undefined
    assert.equal((await store.loadPackage(id)).codeApply, undefined)
    assert.deepEqual(await prisma.setting.findUnique({ where: { key: lockKey } }), lockBefore)
    assert.match(fs.readFileSync(path.join(source, 'index.ts'), 'utf8'), /original/)
    console.log('ok prepare audit rollback')

    let revoked = false
    fsHook = async (name, file) => { if (!revoked && name === 'writeFile' && String(file).includes(`${path.sep}staged${path.sep}`)) { revoked = true; await prisma.user.update({ where: { id: actor.id }, data: { status: 'SUSPENDED' } }) } }
    await assert.rejects(run); fsHook = undefined; assert.ok(revoked)
    let pending = await track(); assert.notEqual(pending.codeApply.phase, 'applied')
    assert.match(fs.readFileSync(path.join(source, 'index.ts'), 'utf8'), /original/)
    await prisma.user.update({ where: { id: actor.id }, data: { status: 'ACTIVE' } }); identity.clearAdminPolicyCache()
    console.log('ok staging authority revocation')

    const namespace = createHash('sha256').update(fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8') + fs.readlinkSync('/proc/self/ns/pid')).digest('hex')
    const staleLock = { packageId: id, operationId: pending.codeApply.id, runner: randomUUID(), until: Date.now() - 1000, namespace }
    const setLock = value => prisma.setting.update({ where: { key: lockKey }, data: { value: JSON.stringify(value) } })
    await setLock({ ...staleLock, host: hostname(), pid: process.pid })
    await assert.rejects(run, undefined, 'expired local runner belonging to live process cannot be stolen')
    await setLock({ ...staleLock, host: 'unverified-other-host.invalid', pid: process.pid })
    await assert.rejects(run, undefined, 'expired local runner on unknown host cannot be stolen')
    const child = spawnSync(process.execPath, ['-e', ''], { stdio: 'ignore' })
    assert.equal(child.status, 0); assert.ok(child.pid > 0)
    assert.throws(() => process.kill(child.pid, 0), error => error.code === 'ESRCH', 'fixture process must be proven dead')
    await setLock({ ...staleLock, host: hostname(), pid: child.pid, namespace: 'unverified-container' })
    await assert.rejects(run, undefined, 'same hostname does not prove the same process namespace')
    await setLock({ ...staleLock, host: hostname(), pid: child.pid })
    let crashed = false
    fsHook = async (name, from, to) => { if (!crashed && name === 'rename' && path.resolve(from) === source) { crashed = true; await fs.promises.rename(from, to); throw Error('injected rename crash') } }
    await assert.rejects(run, /injected rename crash/); fsHook = undefined; assert.ok(crashed)
    pending = await track(); const operationId = pending.codeApply.id
    assert.equal(fs.existsSync(source), false)
    assert.match(fs.readFileSync(path.join(workspaceRoot, operationId, 'previous', 'index.ts'), 'utf8'), /original/)
    await assert.rejects(() => store.writePackageFile(id, 'index.ts', 'edit', actor.email))
    await assert.rejects(() => store.installEntries(entries, actor.email))
    await assert.rejects(() => store.deletePackage(id))
    await runReviewed(); assert.equal((await track()).codeApply.id, operationId)
    await assertUnlocked()
    assert.match(fs.readFileSync(path.join(source, 'index.ts'), 'utf8'), /updated/)
    assert.equal(await audits('package.code.apply'), 1)
    assert.equal((await store.loadPackage(id)).revisions.filter(rev => rev.note.includes(`code apply ${operationId}`)).length, 1)
    await run(); assert.equal(await audits('package.code.apply'), 1)
    console.log('ok local crash recovery and replay')
    console.log('ok expired local lease live, unknown and dead process fencing')

    await store.writePackageFile(id, 'index.ts', 'export const second = true\n', actor.email)
    faultAction = 'package.code.apply'; await assert.rejects(run, /injected strict audit failure/); faultAction = undefined
    pending = await track(); assert.equal(pending.codeApply.phase, 'effect')
    assert.match(fs.readFileSync(path.join(source, 'index.ts'), 'utf8'), /second/)
    await run(); await run(); assert.equal(await audits('package.code.apply'), 2)
    await assertUnlocked()
    console.log('ok final audit recovery')

    await store.writePackageFile(id, 'index.ts', 'export const staleCancel = true\n', actor.email)
    const operationOwner = load('src/modules/packages/server/code-apply/operation.ts')
    const localTarget = createHash('sha256').update(JSON.stringify({ mode: 'local', destination: process.cwd(), webhook: '' })).digest('hex')
    const prepared = await operationOwner.beginApply(id, localTarget, 'local', actor.email, context)
    assert.equal(prepared.codeApply.phase, 'prepared'); assert.equal(prepared.codeApply.local, undefined)
    let raced = false
    outsideReadHook = async row => {
      assert.equal(JSON.parse(row.value).codeApply.id, prepared.codeApply.id)
      assert.equal(JSON.parse(row.value).codeApply.local, undefined)
      faultAction = 'package.code.apply'
      try { await assert.rejects(run, /injected strict audit failure/) } finally { faultAction = undefined }
      raced = true
      assert.equal((await track()).codeApply.phase, 'effect')
      assert.match(fs.readFileSync(path.join(source, 'index.ts'), 'utf8'), /staleCancel/)
    }
    await cancel(); assert.ok(raced)
    pending = await track(); assert.equal(pending.codeApply.id, prepared.codeApply.id); assert.equal(pending.codeApply.phase, 'cancelled')
    assert.match(fs.readFileSync(path.join(source, 'index.ts'), 'utf8'), /second/); await assertUnlocked()
    console.log('ok cancellation reloads receipt after concurrent apply')

    await store.writePackageFile(id, 'index.ts', 'export const cancelAudit = true\n', actor.email)
    faultAction = 'package.code.apply'; await assert.rejects(run, /injected strict audit failure/); faultAction = undefined
    const cancelOperation = (await track()).codeApply
    const reviewBeforeCancel = await apply.reviewCodePackage(id, context)
    assert.match(fs.readFileSync(path.join(source, 'index.ts'), 'utf8'), /cancelAudit/)
    faultAction = 'package.code.cancel'; await assert.rejects(cancel, /injected strict audit failure/); faultAction = undefined
    pending = await track(); assert.equal(pending.codeApply.id, cancelOperation.id); assert.equal(pending.codeApply.intent, 'cancel')
    assert.notEqual(pending.codeApply.phase, 'cancelled')
    assert.match(fs.readFileSync(path.join(source, 'index.ts'), 'utf8'), /second/)
    await assert.rejects(() => apply.reviewCodePackage(id, context), PackageEditConflict)
    await assert.rejects(() => apply.applyCodePackage(id, actor.email, undefined, context, reviewBeforeCancel.token), PackageEditConflict)
    await run(); pending = await track(); assert.equal(pending.codeApply.id, cancelOperation.id); assert.equal(pending.codeApply.phase, 'cancelled')
    await assertUnlocked(); assert.equal(await audits('package.code.cancel'), 2)
    assert.match(fs.readFileSync(path.join(source, 'index.ts'), 'utf8'), /second/)
    const step = load('src/modules/packages/server/code-apply/operation.ts').applyStep
    await assert.rejects(() => step(id, cancelOperation, context, staleLock.runner, (_pkg, op) => { op.phase = 'effect'; return true }))
    assert.equal((await store.loadPackage(id)).codeApply.phase, 'cancelled')
    console.log('ok cancellation audit recovery and stale runner refusal')

    await store.writePackageFile(id, 'index.ts', 'export const cancelCrash = true\n', actor.email)
    faultAction = 'package.code.apply'; await assert.rejects(run, /injected strict audit failure/); faultAction = undefined
    const crashCancelId = (await track()).codeApply.id
    let cancelCrash = false
    fsHook = async (name, from, to) => {
      if (!cancelCrash && name === 'rename' && path.resolve(from) === source && path.basename(to) === 'withdrawn') {
        cancelCrash = true; await fs.promises.rename(from, to); throw Error('injected cancellation crash')
      }
    }
    await assert.rejects(cancel, /injected cancellation crash/); fsHook = undefined; assert.ok(cancelCrash)
    assert.equal(fs.existsSync(source), false)
    assert.match(fs.readFileSync(path.join(workspaceRoot, crashCancelId, 'withdrawn', 'index.ts'), 'utf8'), /cancelCrash/)
    assert.match(fs.readFileSync(path.join(workspaceRoot, crashCancelId, 'previous', 'index.ts'), 'utf8'), /second/)
    await run(); pending = await track(); assert.equal(pending.codeApply.id, crashCancelId); assert.equal(pending.codeApply.phase, 'cancelled')
    assert.match(fs.readFileSync(path.join(source, 'index.ts'), 'utf8'), /second/); await assertUnlocked()
    console.log('ok cancellation rename crash recovery')

    await store.writePackageFile(id, 'index.ts', 'export const third = true\n', actor.email)
    let release, entered
    const held = new Promise(resolve => { release = resolve }), reached = new Promise(resolve => { entered = resolve })
    fsHook = async (name, file) => { if (name === 'writeFile' && String(file).includes(`${path.sep}staged${path.sep}`)) { fsHook = undefined; entered(); await held } }
    const running = run(); await Promise.race([reached, running.then(() => { throw Error('apply finished before the concurrency barrier') })])
    try { await assert.rejects(run) } finally { release() }
    await running; await track()
    await assertUnlocked()
    console.log('ok concurrent apply refused')

    await store.writePackageFile(id, 'index.ts', 'export const git = true\n', actor.email)
    Object.assign(process.env, { PACKAGE_APPLY_MODE: 'git', PACKAGE_GIT_TOKEN: 'fixture-token', PACKAGE_GIT_REPO: 'owned/fixture', PACKAGE_GIT_BRANCH: 'main', PACKAGE_GIT_API: 'https://git.invalid', PACKAGE_DEPLOY_WEBHOOK: 'https://deploy.invalid/hook' })
    const signer = generateKeyPairSync('ed25519')
    process.env.PACKAGE_BUILD_PROOF_PUBLIC_KEY = signer.publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
    const gitReview = await apply.reviewCodePackage(id, context)
    assert.deepEqual(gitReview.destination, { mode: 'git', ready: true, repo: 'owned/fixture', branch: 'main', directory: `src/plugins/${id}`, requestsDeployment: false, buildProofRequired: true })
    assert.doesNotMatch(JSON.stringify(gitReview), /fixture-token|deploy\.invalid/)
    const { exportCodeBuildInput } = load('src/modules/packages/server/code-apply/build-input.ts')
    const { packageFiles, fileFingerprint, reviewToken } = load('src/modules/packages/server/code-apply/operation.ts')
    const { readZip } = load('src/modules/packages/domain/zip.ts')
    const buildInput = await exportCodeBuildInput(id, gitReview.token, context)
    const checkedFiles = readZip(buildInput.data, { maxEntries: 200, maxEntryBytes: 1024 * 1024, maxTotalBytes: 4 * 1024 * 1024 })
    assert.deepEqual(checkedFiles, packageFiles(await store.loadPackage(id)))
    assert.equal(reviewToken(id, fileFingerprint(checkedFiles), buildInput.descriptor.target), gitReview.token)
    assert.doesNotMatch(JSON.stringify(buildInput.descriptor), /fixture-token|deploy\.invalid|git\.invalid/)
    const oldHead = '1'.repeat(40), appliedCommit = '2'.repeat(40)
    let head = oldHead, commits = 0, patches = 0, hooks = 0, lost = true, diverged = false, refusePatch = false
    const response = value => ({ ok: true, status: 200, json: async () => value, text: async () => '' })
    const fetcher = async (url, init = {}) => {
      if (url === 'https://deploy.invalid/hook') { hooks++; throw Error('unknown webhook outcome') }
      assert.ok(url.startsWith('https://git.invalid/repos/owned/fixture/'), 'unexpected network target')
      const p = url.slice('https://git.invalid/repos/owned/fixture'.length), method = init.method
      if (method === 'GET' && p.startsWith('/git/ref/heads/')) return response({ object: { sha: head } })
      if (method === 'GET' && p.startsWith('/git/commits/')) return response({ tree: { sha: 'tree1' } })
      if (method === 'GET' && p.startsWith('/git/trees/')) return response({ tree: [] })
      if (method === 'POST' && p === '/git/blobs') return response({ sha: 'blob1' })
      if (method === 'POST' && p === '/git/trees') return response({ sha: 'tree2' })
      if (method === 'POST' && p === '/git/commits') { commits++; return response({ sha: commits === 1 ? appliedCommit : String(commits + 3).repeat(40) }) }
      if (method === 'GET' && p.startsWith('/compare/')) return response({ status: diverged ? 'diverged' : 'ahead' })
      if (method === 'PATCH' && p.startsWith('/git/refs/heads/')) {
        patches++; const body = JSON.parse(init.body); assert.equal(body.force, false)
        if (refusePatch) throw Error('PATCH failed before response')
        head = body.sha
        if (lost) { lost = false; throw Error('lost PATCH response') }
        return response({})
      }
      throw Error(`unexpected fake Git request ${method} ${p}`)
    }
    const gitRun = () => apply.applyCodePackage(id, actor.email, fetcher, context)
    const claims = { profile: 'mobocom.package-isolated-build.v1', reviewed: gitReview.token, base: oldHead,
      artifact: 'a'.repeat(64), dependencies: 'b'.repeat(64), validatedAt: new Date().toISOString() }
    const proofFor = (claims) => {
      const payload = Buffer.from(JSON.stringify(claims)).toString('base64url')
      return payload + '.' + sign(null, Buffer.from(payload, 'ascii'), signer.privateKey).toString('base64url')
    }
    const proof = proofFor(claims)
    const sendProof = receipt => apply.applyCodePackage(id, actor.email, fetcher, context, gitReview.token, receipt)
    const baselinePrepare = await audits('package.code.prepare')
    await assert.rejects(gitRun, PackageEditConflict)
    await assert.rejects(() => sendProof(proof.slice(0, -2) + (proof.endsWith('AA') ? 'BB' : 'AA')))
    await assert.rejects(() => sendProof(proofFor({ ...claims, reviewed: 'f'.repeat(64) })), PackageEditConflict)
    await assert.rejects(() => sendProof(proofFor({ ...claims, validatedAt: new Date(Date.now() - 90_000_000).toISOString() })), PackageEditConflict)
    await assert.rejects(() => sendProof(proofFor({ ...claims, artifact: [claims.artifact] })))
    assert.equal((await apply.inspectPackageBuildProof(id, proof, context)).build.artifact, claims.artifact)
    const installedKey = process.env.PACKAGE_BUILD_PROOF_PUBLIC_KEY
    process.env.PACKAGE_BUILD_PROOF_PUBLIC_KEY = 'invalid-key'
    try { await assert.rejects(() => sendProof(proof)) }
    finally { process.env.PACKAGE_BUILD_PROOF_PUBLIC_KEY = installedKey }
    process.env.PACKAGE_GIT_BRANCH = 'other'
    try { await assert.rejects(() => exportCodeBuildInput(id, gitReview.token, context), PackageEditConflict) }
    finally { process.env.PACKAGE_GIT_BRANCH = 'main' }
    assert.equal(await audits('package.code.prepare'), baselinePrepare)
    head = 'f'.repeat(40)
    await assert.rejects(() => sendProof(proof), PackageEditConflict)
    assert.deepEqual([commits, patches, hooks], [0, 0, 0])
    await track()
    const gitCancel = () => apply.cancelCodeApply(id, actor.email, fetcher, context)
    await gitCancel()
    await assertUnlocked()
    head = oldHead
    await assert.rejects(() => sendProof(proof), /lost PATCH response/)
    const gitPending = await track()
    assert.deepEqual(gitPending.codeApply.build, { base: claims.base, artifact: claims.artifact, dependencies: claims.dependencies, validatedAt: claims.validatedAt })
    assert.equal(commits, 1); assert.equal(patches, 1); assert.equal(head, appliedCommit)
    await assert.rejects(gitCancel, undefined, 'published commit cannot be cancelled')
    process.env.PACKAGE_GIT_BRANCH = 'other'; await assert.rejects(gitRun); process.env.PACKAGE_GIT_BRANCH = 'main'
    const baselineDeployRequests = await audits('package.code.deploy.request')
    const admittedReview = await apply.reviewCodePackage(id, context)
    assert.equal(admittedReview.destination.buildProofRequired, false)
    assert.equal(admittedReview.destination.requestsDeployment, false)
    delete process.env.PACKAGE_BUILD_PROOF_PUBLIC_KEY
    assert.equal((await apply.reviewCodePackage(id, context)).destination.requestsDeployment, false)
    faultAction = 'package.code.apply'; await assert.rejects(gitRun, /injected strict audit failure/); faultAction = undefined
    assert.equal((await track()).codeApply.deploy, undefined); assert.equal(hooks, 0)
    const gitResult = await gitRun(); assert.equal(gitResult.deploy, null)
    assert.equal((await track()).codeApply.id, gitPending.codeApply.id)
    process.env.PACKAGE_BUILD_PROOF_PUBLIC_KEY = installedKey
    await gitRun(); assert.equal(commits, 1); assert.equal(patches, 1); assert.equal(hooks, 0)
    assert.equal(await audits('package.code.deploy.request'), baselineDeployRequests)
    await assertUnlocked()
    console.log('ok signed Git lost response, drift and replay without the legacy webhook')
    console.log('ok strict isolated build receipt signature, expiry, snapshot, Git base and durable resume')

    const activation = load('src/modules/packages/server/code-apply/activation.ts')
    const action = { operationId: gitPending.codeApply.id, action: 'promote', headSha: appliedCommit, artifact: claims.artifact }
    const approvalKey = `packages.activation.${action.operationId}.v1`
    const activate = (input = action) => activation.approvePackageActivation(id, input, context)
    const inspectActivation = () => activation.inspectPackageActivation(id, context)
    const authorize = (command = 'promote') => activation.packageActivationAuthority(id, action.operationId, command)
    const observe = (command = 'promote', candidate = action) => activation.recordPackageActivationOutcome(id, action.operationId, command, candidate)
    await assert.rejects(activate, { name: 'PackageAuthorityError' })
    await assert.rejects(inspectActivation, { name: 'PackageAuthorityError' })
    await prisma.user.update({ where: { id: actor.id }, data: { roleId: null } })
    assert.deepEqual(await inspectActivation(), { freshSession: true, items: [{ operationId: action.operationId,
      headSha: appliedCommit, artifact: claims.artifact, state: 'ready', action: 'promote', approvedAction: null, expiresAt: null }] })
    await assert.rejects(() => activate({ ...action, action: 'rollback' }), PackageEditConflict)
    await assert.rejects(() => activate({ ...action, artifact: '3'.repeat(64) }), PackageEditConflict)
    await assert.rejects(() => activate({ ...action, headSha: '3'.repeat(40) }), PackageEditConflict)
    faultAction = 'package.activation.promote.approve'
    await assert.rejects(activate, /injected strict audit failure/)
    faultAction = undefined
    assert.equal(await prisma.setting.findUnique({ where: { key: approvalKey } }), null)
    const grant = await activate()
    assert.deepEqual((await inspectActivation()).items[0], { operationId: action.operationId,
      headSha: appliedCommit, artifact: claims.artifact, state: 'pending', action: 'promote', approvedAction: 'promote', expiresAt: grant.expiresAt })
    assert.deepEqual(await authorize(), { id: action.operationId, operation: 'promote', packageId: id,
      target: buildInput.descriptor.target, base: claims.base, headSha: appliedCommit, dependencies: claims.dependencies,
      artifact: claims.artifact, reviewed: gitReview.token, expiresAt: grant.expiresAt })
    const storedGrant = await prisma.setting.findUniqueOrThrow({ where: { key: approvalKey } })
    const expired = JSON.parse(storedGrant.value)
    expired.approval.expiresAt = Date.now() - 1
    await prisma.setting.update({ where: { key: approvalKey }, data: { value: JSON.stringify(expired) } })
    await assert.rejects(authorize, PackageEditConflict)
    await activate()
    await prisma.user.update({ where: { id: actor.id }, data: { roleId: role.id } })
    await assert.rejects(authorize, { name: 'PackageAuthorityError' })
    await prisma.user.update({ where: { id: actor.id }, data: { roleId: null } })
    await prisma.setting.update({ where: { key: policyKey }, data: { value: '{"requireAdmin2fa":true}' } })
    await assert.rejects(authorize, { name: 'PackageAuthorityError' })
    await prisma.setting.update({ where: { key: policyKey }, data: { value: '{"requireAdmin2fa":false}' } })
    await prisma.user.update({ where: { id: actor.id }, data: { sessionsRevokedAt: new Date() } })
    await assert.rejects(authorize, { name: 'PackageAuthorityError' })
    await prisma.user.update({ where: { id: actor.id }, data: { sessionsRevokedAt: null } })
    process.env.PACKAGE_GIT_BRANCH = 'other'
    try { await assert.rejects(authorize, PackageEditConflict) }
    finally { process.env.PACKAGE_GIT_BRANCH = 'main' }
    await assert.rejects(() => activation.packageActivationAuthority(themeId, action.operationId, 'promote'), PackageEditConflict)
    await assert.rejects(() => observe('promote', { ...action, artifact: '3'.repeat(64) }), PackageEditConflict)
    assert.deepEqual(await observe(), { state: 'active' })
    assert.deepEqual(await observe(), { state: 'active' })
    assert.equal(await audits('package.activation.promote.observed'), 1)
    assert.equal((await inspectActivation()).items[0].state, 'active')
    await assert.rejects(authorize, PackageEditConflict)
    console.log('ok package owner activation pins the signed Git receipt, rejects stale authority and audits once')

    await store.writePackageFile(id, 'index.ts', 'export const gitCancel = true\n', actor.email)
    assert.equal((await inspectActivation()).items[0].action, 'rollback')
    await activate({ ...action, action: 'rollback' })
    assert.equal((await authorize('rollback')).headSha, appliedCommit)
    await observe('rollback')
    await observe('rollback')
    assert.equal(await audits('package.activation.rollback.observed'), 1)
    assert.equal((await inspectActivation()).items[0].state, 'rolled-back')
    await assert.rejects(() => authorize('rollback'), PackageEditConflict)
    await prisma.user.update({ where: { id: actor.id }, data: { roleId: role.id } })
    console.log('ok observed activation can be rolled back after a newer draft without a second outcome')
    await assert.rejects(() => sendProof(proof), PackageEditConflict)
    await assert.rejects(() => exportCodeBuildInput(id, gitReview.token, context), PackageEditConflict)
    assert.equal((await apply.reviewCodePackage(id, context)).destination.buildProofRequired, true)
    delete process.env.PACKAGE_BUILD_PROOF_PUBLIC_KEY
    assert.equal((await apply.reviewCodePackage(id, context)).destination.requestsDeployment, true)
    refusePatch = true
    await assert.rejects(gitRun, /PATCH failed before response/)
    const unconfirmed = (await track()).codeApply
    assert.equal(unconfirmed.git.head, head)
    await assert.rejects(gitCancel, undefined, 'old head cannot prove an uncertain publication never happened')
    assert.notEqual((await track()).codeApply.intent, 'cancel')
    head = '3'.repeat(40); diverged = true
    const patchesBeforeDivergence = patches
    await assert.rejects(gitRun); assert.equal(patches, patchesBeforeDivergence)
    await gitCancel(); pending = await track()
    assert.equal(pending.codeApply.id, unconfirmed.id); assert.equal(pending.codeApply.phase, 'cancelled'); await assertUnlocked()
    await store.writePackageFile(id, 'index.ts', 'export const gitAfterCancel = true\n', actor.email)
    refusePatch = false; diverged = false
    faultAction = 'package.code.deploy.request'; await assert.rejects(gitRun, /injected strict audit failure/); faultAction = undefined
    pending = await track(); assert.equal(pending.codeApply.phase, 'effect'); assert.equal(pending.codeApply.deploy, undefined)
    assert.equal(hooks, 0, 'failed deploy claim cannot send webhook')
    process.env.PACKAGE_BUILD_PROOF_PUBLIC_KEY = installedKey
    const classicReview = await apply.reviewCodePackage(id, context)
    assert.equal(classicReview.destination.buildProofRequired, false)
    assert.equal(classicReview.destination.requestsDeployment, true)
    const classicResult = await gitRun(); pending = await track(); assert.equal(hooks, 1)
    assert.equal(classicResult.deploy, 'unknown')
    assert.equal((await gitRun()).deploy, 'unknown'); assert.equal(hooks, 1)
    assert.notEqual(pending.codeApply.id, unconfirmed.id); assert.equal(pending.codeApply.phase, 'applied'); await assertUnlocked()
    await prisma.user.update({ where: { id: actor.id }, data: { roleId: null } })
    assert.deepEqual((await inspectActivation()).items.map(item => [item.operationId, item.state]), [[action.operationId, 'rolled-back']])
    await prisma.user.update({ where: { id: actor.id }, data: { roleId: role.id } })
    console.log('ok owner activation status keeps the observed operation after newer source is applied')
    console.log('ok Git ambiguous, published and diverged cancellation')
    const github = load('src/modules/packages/domain/github.ts'), patchesBeforeNoChange = patches
    await github.publishDirectoryCommit({ token: 'fixture-token', repo: 'owned/fixture', branch: 'main', apiBase: 'https://git.invalid' },
      { head: oldHead, commit: oldHead, changed: false }, fetcher)
    assert.equal(patches, patchesBeforeNoChange, 'no-change ancestor reconciliation never updates ref')
    console.log('ok unchanged Git plan ancestor reconciliation')

    const originalPackage = await prisma.setting.findUniqueOrThrow({ where: { key: packageKey } })
    const originalIndex = await prisma.setting.findUniqueOrThrow({ where: { key: indexKey } })
    const catalog = load('src/extensions/generated/catalog.ts').extensionCatalog
    const module = catalog.find(item => item.kind === 'module')
    assert.ok(module, 'actual catalog must contain a module')
    const absentCapability = ['ui','admin','api','events','jobs','settings','storage'].find(value => !(module.capabilities || []).includes(value))
    assert.ok(absentCapability, 'fixture needs a capability absent from a real module')
    const incompatible = [
      { requiresCore: '^999999.0.0' },
      { requires: [module.id], dependencyVersions: { [module.id]: '^999999.0.0' } },
      { requires: [module.id], requiresCapabilities: { [module.id]: [absentCapability] } },
    ]
    for (const extra of incompatible) {
      const bad = new Map(entries); bad.set('manifest.json', Buffer.from(JSON.stringify({ ...manifest, ...extra })))
      await assert.rejects(() => store.installEntries(bad, actor.email))
      assert.deepEqual(await prisma.setting.findUniqueOrThrow({ where: { key: packageKey } }), originalPackage)
      assert.deepEqual(await prisma.setting.findUniqueOrThrow({ where: { key: indexKey } }), originalIndex)
    }
    // Simulate an older stored package whose requirements are now incompatible.
    // Restore the exact original row even if an activation assertion fails.
    await prisma.role.update({ where: { id: role.id }, data: { permissions: 'extensions.code,settings.manage' } })
    identity.clearAdminPolicyCache()
    const settingsActor = await identity.requirePerm(req, 'settings.manage'); assert.ok(settingsActor)
    try {
      for (const extra of incompatible) {
        const stored = JSON.parse(originalPackage.value); stored.manifest = { ...stored.manifest, runtime: 'declarative', ...extra }; delete stored.codeStatus; delete stored.codeApply
        await prisma.setting.update({ where: { key: packageKey }, data: { value: JSON.stringify(stored) } })
        const before = await prisma.setting.findUniqueOrThrow({ where: { key: packageKey } })
        await assert.rejects(() => store.patchPackage(id, { enabled: true }, { req, actor: settingsActor }))
        assert.deepEqual(await prisma.setting.findUniqueOrThrow({ where: { key: packageKey } }), before)
        assert.deepEqual(await prisma.setting.findUniqueOrThrow({ where: { key: indexKey } }), originalIndex)
      }
    } finally { await prisma.setting.update({ where: { key: packageKey }, data: { value: originalPackage.value } }) }
    console.log('ok actual core, module version and capability compatibility')

    const dependency = catalog.find(item => item.kind === 'module' && !item.stateSetting)
    assert.ok(dependency, 'actual catalog must contain a module without a mirrored state')
    dependencyKey = `extension.${dependency.id}.state.v1`
    dependencyBefore = await prisma.setting.findUnique({ where: { key: dependencyKey } })
    await prisma.setting.upsert({ where: { key: dependencyKey }, create: { key: dependencyKey, value: '{"enabled":false,"settings":{}}' }, update: { value: '{"enabled":false,"settings":{}}' } })
    const state = load('src/extensions/server/state.ts')
    assert.equal((await state.getExtensionState(dependency.id)).enabled, false)
    const defaultSite = load('src/modules/site/config/defaults.ts').defaultSite
    await prisma.setting.upsert({ where: { key: siteKey }, create: { key: siteKey, value: JSON.stringify(defaultSite) }, update: { value: JSON.stringify(defaultSite) } })
    const theme = { ...JSON.parse(fs.readFileSync('docs/packages/examples/ocean-theme/manifest.json', 'utf8')), id: themeId }
    const themeEntries = new Map([['manifest.json', Buffer.from(JSON.stringify(theme))], ['theme.css', fs.readFileSync('docs/packages/examples/ocean-theme/theme.css')]])
    await store.installEntries(themeEntries, actor.email)
    await store.activateTheme(themeId)
    const themeBefore = await prisma.setting.findUniqueOrThrow({ where: { key: themeKey } })
    const themeIndexBefore = await prisma.setting.findUniqueOrThrow({ where: { key: indexKey } })
    const activeSiteBefore = await prisma.setting.findUniqueOrThrow({ where: { key: siteKey } })
    assert.equal(JSON.parse(themeBefore.value).enabled, false)
    assert.equal(JSON.parse(activeSiteBefore.value).themeId, themeId)
    await assert.rejects(() => store.writePackageFile(themeId, 'manifest.json', JSON.stringify({ ...theme, requires: [dependency.id] }), actor.email))
    assert.deepEqual(await prisma.setting.findUniqueOrThrow({ where: { key: themeKey } }), themeBefore)
    assert.deepEqual(await prisma.setting.findUniqueOrThrow({ where: { key: indexKey } }), themeIndexBefore)
    assert.deepEqual(await prisma.setting.findUniqueOrThrow({ where: { key: siteKey } }), activeSiteBefore)
    console.log('ok active theme refuses newly disabled dependency')
  } finally {
    fsHook = undefined; faultAction = undefined; outsideReadHook = undefined
    if (actor) {
      const row = await prisma.setting.findUnique({ where: { key: packageKey } })
      if (row) { const operation = JSON.parse(row.value).codeApply; if (operation?.id) operations.add(operation.id) }
    }
    if (actor) await prisma.auditLog.deleteMany({ where: { actorUserId: actor.id } })
    await prisma.setting.deleteMany({ where: { key: { in: [packageKey, themeKey] } } })
    await prisma.setting.deleteMany({ where: { key: { in: [...operations].map(op => `packages.activation.${op}.v1`) } } })
    await prisma.setting.deleteMany({ where: { key: `packages.activation.latest.${id}.v1` } })
    if (indexBefore !== undefined) await restoreSetting(indexKey, indexBefore)
    if (policyBefore !== undefined) await restoreSetting(policyKey, policyBefore)
    if (lockBefore !== undefined) await restoreSetting(lockKey, lockBefore)
    if (siteBefore !== undefined) await restoreSetting(siteKey, siteBefore)
    if (dependencyKey && dependencyBefore !== undefined) await restoreSetting(dependencyKey, dependencyBefore)
    if (actor) await prisma.user.deleteMany({ where: { id: actor.id } })
    if (role) await prisma.role.deleteMany({ where: { id: role.id } })
    if (sourceOwned) safeRemove(source, path.resolve('src/plugins'), id)
    for (const op of operations) { assert.match(op, /^[0-9a-f-]{36}$/); safeRemove(path.join(workspaceRoot, op), workspaceRoot, op) }
    for (const [file, bytes] of savedGenerated) fs.writeFileSync(file, bytes)
    for (const [key, value] of Object.entries(savedEnv)) { if (value === undefined) delete process.env[key]; else process.env[key] = value }
    await prisma.$disconnect()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
