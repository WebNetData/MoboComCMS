const assert = require('node:assert/strict')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const createLoader = require('./connected-source-loader.cjs')

const prisma = new PrismaClient()
const id = `owned-draft-${Date.now()}`
const indexKey = 'packages.index.v1'
const rowKey = `package.${id}.v1`
const policyKey = 'security.policy.v1'
const origin = 'http://site.invalid'
const root = `/api/admin/packages/${id}`
const context = { params: Promise.resolve({ id }) }
const file = 'README.md'
let actor, failAudit = false

function transactionReader(tx) {
  return new Proxy(tx, { get(target, property) {
    if (property === 'auditLog' && failAudit) return { create: () => { throw new Error('owned draft audit fault') } }
    const value = target[property]
    return typeof value === 'function' ? value.bind(target) : value
  } })
}

const db = new Proxy(prisma, { get(target, property) {
  if (property === '$transaction') return (work, options) => target.$transaction(tx => work(transactionReader(tx)), options)
  const value = target[property]
  return typeof value === 'function' ? value.bind(target) : value
} })
const load = createLoader({
  '@/platform/database/prisma': { db },
  '@/modules/packages/server/code-apply': {},
  'next-auth/jwt': { getToken: async () => actor ? { uid: actor.id, authAt: Date.now() - 5000 } : null },
  react: { ...require('react'), cache: fn => fn },
})
const http = load('src/modules/packages/server/http/admin.ts')
const packages = load('src/modules/packages/server/store.ts')
const { readZip } = load('src/modules/packages/domain/zip.ts')
const { PACKAGE_LIMITS } = load('src/modules/packages/domain/format.ts')
const { clearAdminPolicyCache } = load('src/modules/identity/server/access.ts')

function request(path, method = 'GET', body) {
  return new NextRequest(`${origin}${root}${path}`, {
    method, headers: { origin, host: 'site.invalid', 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

async function status(response, code) {
  assert.equal(response.status, code, await response.clone().text())
  return response
}

const getDraft = (path = file) => http.getDraftRoute(request(`/draft?${new URLSearchParams({ file: path })}`), context)
const putDraft = (content, baseToken, expectedDraft = null, path = file) => http.putDraftRoute(request('/draft', 'PUT', { file: path, content, baseToken, expectedDraft }), context)
const discard = version => http.deleteDraftRoute(request(`/draft?${new URLSearchParams({ file, version })}`, 'DELETE'), context)
const write = (content, expected, draftVersion) => http.putFileRoute(request('/files', 'PUT', { path: file, content, expected, draftVersion }), context)
const readFile = async () => (await (await status(await http.getRoute(request(`?file=${file}&revisions=1`), context), 200)).json())
const savedDraft = async (result) => (await (await status(result, 200)).json()).draft

async function main() {
  const baselines = await prisma.setting.findMany({ where: { key: { in: [indexKey, policyKey] } } })
  const users = []
  try {
    await prisma.setting.upsert({ where: { key: policyKey }, create: { key: policyKey, value: '{"requireAdmin2fa":false}' }, update: { value: '{"requireAdmin2fa":false}' } })
    clearAdminPolicyCache()
    for (const name of ['first', 'second']) users.push(await prisma.user.create({ data: { email: `${id}-${name}@example.invalid`, passwordHash: 'owned fixture', role: 'ADMIN' } }))
    const [first, second] = users
    const manifest = { id, name: 'Private draft test', version: '1.0.0', kind: 'plugin', runtime: 'declarative' }
    const install = content => packages.installEntries(new Map([['manifest.json', Buffer.from(JSON.stringify(manifest))], [file, Buffer.from(content)]]), first.email)
    await install('installed source')
    actor = first
    const original = await readFile()
    const originalToken = original.file.token
    assert.equal(await savedDraft(await getDraft()), null)
    await status(await putDraft('draft', originalToken, null, 'picture.png'), 400)
    await status(await putDraft('invalid\u0000draft', originalToken), 400)
    await status(await putDraft('x'.repeat(PACKAGE_LIMITS.maxTextFileChars + 1), originalToken), 400)

    const race = await Promise.all([putDraft('پیش‌نویس نخست', originalToken), putDraft('پیش‌نویس دوم', originalToken)])
    assert.deepEqual(race.map(response => response.status).sort(), [200, 409])
    const initial = await savedDraft(race.find(response => response.ok))
    assert.match(initial.version, /^[a-f0-9]{64}$/)
    assert.equal(initial.stale, false)
    assert.equal(initial.baseToken, originalToken)
    assert.equal((await getDraft()).headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(await readFile(), original)
    const exported = await packages.exportPackage(id)
    assert.equal(readZip(exported.data, PACKAGE_LIMITS).get(file).toString('utf8'), 'installed source')
    assert.equal(await prisma.packageDraft.count({ where: { packageId: id } }), 1)

    actor = second
    assert.equal(await savedDraft(await getDraft()), null)
    const other = await savedDraft(await putDraft('other administrator draft', originalToken))
    await status(await discard(initial.version), 409)
    await status(await write('other administrator applied', originalToken, initial.version), 200)
    assert.equal((await savedDraft(await getDraft())).version, other.version)

    actor = first
    assert.equal((await savedDraft(await getDraft())).stale, true)
    await status(await write(initial.content, originalToken, initial.version), 409)
    assert.equal((await savedDraft(await getDraft())).version, initial.version)
    const concurrent = await savedDraft(await putDraft('newer window text', originalToken, initial.version))
    assert.notEqual(concurrent.version, initial.version)
    await status(await discard(initial.version), 409)
    await status(await putDraft('stale tab overwrite', originalToken, initial.version), 409)

    let currentFile = (await readFile()).file
    await status(await write('earlier private version applied', currentFile.token, initial.version), 200)
    assert.equal((await savedDraft(await getDraft())).version, concurrent.version)
    currentFile = (await readFile()).file
    failAudit = true
    await status(await write('failed audit source', currentFile.token, concurrent.version), 500)
    failAudit = false
    assert.equal((await readFile()).file.token, currentFile.token)
    assert.equal((await savedDraft(await getDraft())).version, concurrent.version)
    await status(await write(concurrent.content, currentFile.token, concurrent.version), 200)
    assert.equal(await savedDraft(await getDraft()), null)

    const published = (await readFile()).file
    const kept = await savedDraft(await putDraft('retained private source', published.token))
    await status(await http.deleteRoute(request('', 'DELETE'), context), 200)
    await status(await getDraft(), 404)
    await status(await putDraft('withdrawn package draft', published.token, kept.version), 404)
    await status(await discard(kept.version), 404)
    assert.equal(await prisma.packageDraft.count({ where: { packageId: id } }), 2)
    await install('reinstalled source')
    const reinstalled = await savedDraft(await getDraft())
    assert.equal(reinstalled.content, kept.content)
    assert.equal(reinstalled.stale, true)
    assert.deepEqual(await (await status(await discard(kept.version), 200)).json(), { deleted: true })
    assert.equal(await savedDraft(await getDraft()), null)

    const audits = await prisma.auditLog.findMany({ where: { targetType: 'package', targetId: id, action: { in: ['package.draft.save', 'package.draft.discard'] } } })
    assert.ok(audits.length >= 5)
    for (const row of audits) {
      assert.ok([first.id, second.id].includes(row.actorUserId))
      assert.equal(row.metadata.includes('content'), false)
      assert.equal(row.metadata.includes(kept.content), false)
    }
    actor = null
    await status(await getDraft(), 403)
    await status(await putDraft('anonymous', originalToken), 403)
    await prisma.user.delete({ where: { id: second.id } })
    assert.equal(await prisma.packageDraft.count({ where: { packageId: id } }), 0)
    console.log('Private package drafts: user isolation, true create race, stale file and draft, audit rollback, export isolation, reinstall retention and user cascade passed.')
  } finally {
    failAudit = false
    await prisma.auditLog.deleteMany({ where: { targetType: 'package', targetId: id } })
    await prisma.packageDraft.deleteMany({ where: { packageId: id } })
    await prisma.user.deleteMany({ where: { id: { in: users.map(user => user.id) } } })
    await prisma.setting.deleteMany({ where: { key: { in: [indexKey, rowKey, policyKey] } } })
    if (baselines.length) await prisma.setting.createMany({ data: baselines })
    await prisma.$disconnect()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
