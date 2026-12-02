// Real PostgreSQL, actual settings/HTTP/delivery owners, recording IPPanel only. No external SMS.
const assert = require('node:assert/strict'), crypto = require('node:crypto')
const { PrismaClient } = require('@prisma/client'), { NextRequest } = require('next/server'), { encode } = require('next-auth/jwt')
assert(/test|check/i.test(new URL(process.env.DATABASE_URL).pathname), 'disposable test database required')
const db = new PrismaClient(), stamp = `sms-panel-${crypto.randomUUID()}`, secret = crypto.randomBytes(32).toString('hex')
const priorEncryption = process.env.PANEL_CREDENTIAL_KEY
process.env.PANEL_CREDENTIAL_KEY = crypto.randomBytes(32).toString('hex')
const phones = Array.from({ length: 5 }, () => `+989${String(crypto.randomInt(0, 1000000000)).padStart(9, '0')}`)
const users = [], roles = [], jobs = [], calls = [], inspections = []
let before, last, moduleOn = true, outcome = { ok: true, id: '321', error: '' }
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db }, '@/platform/config/env': { authSecret: () => secret },
  '@/platform/observability/logger': { logEvent() {}, requestIdFrom: () => stamp },
  '@/modules/settings/server': { getSettings: async () => ({ siteUrl: 'http://site.invalid' }) },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  '@/extensions/server/modules': { isModuleEnabled: async () => moduleOn, getModuleStates: async () => ({ forms: moduleOn, automation: moduleOn }) },
  '@/modules/sms/server/ippanel': {
    sendText: async (...args) => { calls.push({ kind: 'text', args }); return outcome },
    sendPattern: async (...args) => { calls.push({ kind: 'pattern', args }); return outcome },
    inspectPattern: async (key, code) => { inspections.push({ key, code }); return { ok: true, code, status: 'active', parameters: ['firstname', 'tracking'], error: '' } },
  },
  react: { ...require('react'), cache: fn => fn },
})
const sms = load('src/modules/sms/server/sms.ts'), api = load('src/modules/sms/server/http/admin.ts')
async function person(label, phone, permissions) {
  const role = permissions ? await db.role.create({ data: { name: `${stamp}-${label}`, permissions } }) : null
  if (role) roles.push(role.id)
  const user = await db.user.create({ data: { name: label, email: `${stamp}-${label}@example.invalid`, passwordHash: 'fixture-only', role: role ? 'ADMIN' : 'CUSTOMER', roleId: role?.id, phone: phone || '', phoneVerifiedAt: phone ? new Date() : null, smsAlerts: true } })
  users.push(user.id); return user
}
async function config(change) {
  const visible = sms.publicSmsConfig(await sms.getSmsConfig())
  const result = await sms.saveSmsConfig({ ...visible, ...change, revision: visible.revision })
  last = (await db.setting.findUniqueOrThrow({ where: { key: 'sms.config.v1' } })).value
  return sms.publicSmsConfig(result)
}
async function request(method, viewer, body, origin = 'http://site.invalid') {
  const headers = { host: 'site.invalid', 'Content-Type': 'application/json' }
  if (origin) headers.Origin = origin
  if (viewer) headers.cookie = `next-auth.session-token=${await encode({ secret, token: { uid: viewer.id, authAt: new Date().toISOString() } })}`
  const response = await api[method](new NextRequest('http://site.invalid/api/admin/sms', { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) }))
  return { status: response.status, body: await response.json() }
}
async function main() {
  before = await db.setting.findUnique({ where: { key: 'sms.config.v1' } })
  assert.equal(await db.smsLog.count({ where: { phone: { in: phones } } }), 0)
  const admin = await person('manager', null, 'dashboard.view,settings.manage'), denied = await person('denied', null, 'dashboard.view,software.manage'), customer = await person('customer', phones[1])
  let visible = await config({ enabled: true, apiKey: stamp, fromNumber: '3000505', events: { FORM_STAGE: { enabled: true, text: '{message}', pattern: 'repair', params: { firstname: 'name', tracking: 'link' } }, CRM_BIRTHDAY: { enabled: true, text: '{body}', pattern: 'birthday', params: { recipient: 'name', greeting: 'body' } } } })
  await sms.notifyPhoneResult('FORM_STAGE', phones[0], { name: 'Repair customer', message: 'SECRET_PICKUP', link: 'https://site.invalid/receipt/fixture' }, null, `${stamp}:repair`)
  assert.equal(calls.length, 1); assert.equal(calls[0].kind, 'pattern')
  assert.deepEqual(calls[0].args[4], { firstname: 'Repair customer', tracking: 'https://site.invalid/receipt/fixture' })
  const repairLog = await db.smsLog.findUniqueOrThrow({ where: { dedupeKey: `${stamp}:repair` } }); assert(!JSON.stringify(repairLog).includes('SECRET_PICKUP'))
  await db.user.update({ where: { id: customer.id }, data: { marketingOptIn: true } })
  await sms.notifyUserEventResult({ userId: customer.id, kind: 'CRM_BIRTHDAY', titleFa: 'Birthday', bodyFa: 'Happy birthday', href: '/' }, { deliveryKey: `${stamp}:birthday` })
  assert.deepEqual(calls[1].args[4], { recipient: 'customer', greeting: 'Happy birthday' })
  // Invalid writes must not erase a working key/mapping or advance the revision.
  for (const params of [[], { 'bad-key': 'name' }, { code: 'code' }, JSON.parse('{"__proto__":"name"}'), Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`p${i}`, 'name']))]) {
    await assert.rejects(sms.saveSmsConfig({ ...visible, events: { ...visible.events, FORM_STAGE: { ...visible.events.FORM_STAGE, params } } }), e => e.status === 400)
    assert.equal((await db.setting.findUniqueOrThrow({ where: { key: 'sms.config.v1' } })).value, last)
  }
  visible = await config({ events: { ...visible.events, FORM_STAGE: { enabled: true, text: '{message}', pattern: 'repair' } } })
  assert.deepEqual(visible.events.FORM_STAGE.params, { firstname: 'name', tracking: 'link' }, 'old clients preserve saved mapping')
  const inspect = { action: 'inspect-pattern', event: 'FORM_STAGE', revision: visible.revision }
  assert.equal((await request('POST', denied, inspect)).status, 403); assert.equal((await request('POST', null, inspect)).status, 403)
  assert.equal((await request('POST', admin, inspect, null)).status, 403)
  assert.equal((await request('POST', admin, { ...inspect, revision: '0'.repeat(64) })).status, 409)
  assert.equal((await request('POST', admin, { ...inspect, event: 'INVALID' })).status, 400); assert.equal(inspections.length, 0)
  assert.deepEqual((await request('POST', admin, inspect)).body.pattern, { code: 'repair', status: 'active', parameters: ['firstname', 'tracking'] }); assert.equal(calls.length, 2)
  const test = { action: 'event-test', event: 'FORM_STAGE', phone: phones[2], confirm: true, attemptId: crypto.randomUUID(), revision: visible.revision }
  for (const patch of [{ confirm: false }, { phone: 'bad' }, { attemptId: '../send' }, { revision: '0'.repeat(64) }]) assert((await request('POST', admin, { ...test, ...patch })).status >= 400)
  moduleOn = false; assert.equal((await request('POST', admin, test)).status, 400); moduleOn = true
  assert.equal(calls.length, 2)
  outcome = { ok: false, unknown: true, id: '', error: 'IPPanel transport error' }
  const first = await request('POST', admin, test), replay = await request('POST', admin, test)
  assert.equal(first.status, 200); assert.equal(first.body.status, 'UNKNOWN'); assert.equal(first.body.logId, replay.body.logId); assert.equal(calls.length, 3)
  assert.deepEqual(Object.keys(calls[2].args[4]).sort(), ['firstname', 'tracking']); assert(!JSON.stringify(calls[2]).includes('SECRET_PICKUP'))
  const testLog = await db.smsLog.findUniqueOrThrow({ where: { id: first.body.logId } }); assert.equal(testLog.event, 'TEST_FORM_STAGE'); assert.equal(testLog.userId, null)
  outcome = { ok: true, id: '321', error: '' }
  visible = await config({ events: { ...visible.events, FORM_STAGE: { ...visible.events.FORM_STAGE, params: {} } } })
  await sms.notifyPhoneResult('FORM_STAGE', phones[3], { message: 'empty params' }, null, `${stamp}:empty`); assert.deepEqual(calls.at(-1).args[4], {})
  visible = await config({ events: { ...visible.events, FORM_STAGE: { ...visible.events.FORM_STAGE, params: null } } })
  assert.equal(visible.events.FORM_STAGE.params, undefined)
  await sms.notifyPhoneResult('FORM_STAGE', phones[4], { message: 'legacy' }, null, `${stamp}:legacy`)
  assert.deepEqual(Object.keys(calls.at(-1).args[4]).sort(), ['name', 'form', 'stage', 'message', 'link', 'brand'].sort())
  visible = await config({ events: { ...visible.events, FORM_STAGE: { ...visible.events.FORM_STAGE, enabled: false } } })
  const beforeSkip = calls.length
  const skipped = await sms.notifyPhoneResult('FORM_STAGE', phones[4], { message: 'PRIVATE' }, null, `${stamp}:disabled`)
  assert.equal(skipped.status, 'SKIPPED'); assert.equal(calls.length, beforeSkip)
  assert.match((await db.smsLog.findUniqueOrThrow({ where: { id: skipped.logId } })).error, /رویداد/)
  // Safe rejection remains visible on confidential records; private provider prose is not returned.
  await db.smsLog.update({ where: { id: repairLog.id }, data: { error: 'IPPanel HTTP 200 · code 400-2' } })
  await db.smsLog.create({ data: { phone: phones[0], event: 'FORM_STAGE', kind: 'PATTERN', body: 'SECRET_PICKUP', status: 'FAILED', error: 'PRIVATE raw token 123456' } })
  const ownJob = await db.backgroundJob.create({ data: { kind: 'forms.stage-sms', dedupeKey: stamp, payload: '{}', status: 'QUEUED' } }); jobs.push(ownJob.id)
  const report = await request('GET', admin)
  assert.equal(report.status, 200); assert(report.body.diagnostics.jobs.pending >= 1)
  assert(report.body.log.some(row => row.error === 'IPPanel HTTP 200 · code 400-2'))
  assert(!JSON.stringify(report.body.log).includes('PRIVATE')); assert(!JSON.stringify(report.body.log).includes('SECRET_PICKUP')); assert(!JSON.stringify(report.body.log).includes('contentHash'))
  console.log('PASS SMS panel: repair/birthday mapped delivery, legacy resave, validation, safe inspection, permissions/Origin, test replay/UNKNOWN, skipped receipts and private reports')
}
main().finally(async () => {
  try {
    await db.backgroundJob.deleteMany({ where: { id: { in: jobs } } })
    await db.smsLog.deleteMany({ where: { OR: [{ phone: { in: phones } }, { userId: { in: users } }] } })
    await db.auditLog.deleteMany({ where: { actorUserId: { in: users } } })
    await db.user.deleteMany({ where: { id: { in: users } } }); await db.role.deleteMany({ where: { id: { in: roles } } })
    if (last !== undefined) { const result = before ? await db.setting.updateMany({ where: { key: 'sms.config.v1', value: last }, data: { value: before.value } }) : await db.setting.deleteMany({ where: { key: 'sms.config.v1', value: last } }); assert.equal(result.count, 1, 'settings changed concurrently; preserve them') }
  } finally { if (priorEncryption === undefined) delete process.env.PANEL_CREDENTIAL_KEY; else process.env.PANEL_CREDENTIAL_KEY = priorEncryption; await db.$disconnect() }
}).catch(error => { console.error(error); process.exitCode = 1 })
