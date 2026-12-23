// Real incident, subscription and audit rows with synthetic identities and module state.
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

const db = new PrismaClient()
const tag = 'cloud-incident-' + randomUUID()
const origin = 'http://localhost:3000'
const now = new Date()
const state = { member: null, staff: null, enabled: true, auditFails: false }
const load = source({
  '@/platform/database/prisma': { db },
  '@/modules/identity/server/access': {
    requireUser: async () => state.member,
    requirePerm: async (request, permission) => {
      assert.equal(permission, request.nextUrl.pathname.includes('/hosting/') ? 'hosting.manage' : 'tickets.handle')
      return state.staff
    },
  },
  '@/extensions/server/modules': { isModuleEnabled: async () => state.enabled },
})
const audit = load('src/platform/audit/server.ts')
const record = audit.auditAdminStrict
audit.auditAdminStrict = (...args) => {
  if (state.auditFails) throw Error('fixture audit unavailable')
  return record(...args)
}
const admin = load('src/modules/support/server/http/admin/incidents/route.ts')
const subscription = load('src/modules/support/server/http/incidents/route.ts')
const { publicCloudIncidents } = load('src/modules/support/server/cloud-incidents.ts')
const belong = { titleFa: { startsWith: tag } }
const incident = (suffix, cloudArea = null, status = 'INVESTIGATING') => ({
  panelId: null, cloudArea, status,
  titleFa: tag + suffix, titleEn: 'Synthetic outage', messageFa: 'در حال بررسی', messageEn: 'Investigating',
})
const write = (method, body, sender = origin, cloud = true) => admin[cloud ? method + '_cloud' : method](new NextRequest(
  origin + (cloud ? '/api/admin/hosting/incidents' : '/api/admin/incidents'), {
  method, headers: { 'content-type': 'application/json', ...(sender ? { origin: sender } : {}) }, body: JSON.stringify(body),
}))
const publicItems = async () => (await publicCloudIncidents(now)).filter(row => row.titleFa.startsWith(tag))

let user, plan, panel, sub
async function main() {
  assert.equal((await write('POST', incident(' unauthorised', 'SERVERS'))).status, 403)
  user = await db.user.create({ data: { email: tag + '@example.invalid', role: 'ADMIN', passwordHash: 'fixture' } })
  state.staff = { id: user.id, email: user.email }
  state.member = { id: user.id }
  assert.equal((await write('POST', incident(' no origin', 'SERVERS'), '')).status, 403)
  assert.equal((await write('POST', incident(' cross origin', 'SERVERS'), 'https://other.invalid')).status, 403)
  state.enabled = false
  assert.equal((await write('POST', incident(' cloud off', 'SERVERS'))).status, 404)
  state.enabled = true

  panel = await db.panel.create({ data: { name: tag, type: 'REMNAWAVE', url: 'https://example.invalid', token: 'fixture', active: false } })
  plan = await db.plan.create({ data: { name: tag, trafficGB: 10, days: 30, price: 1, priceMinor: 100n, active: false } })
  sub = await db.subscription.create({ data: {
    userId: user.id, planId: plan.id, panelId: panel.id, username: tag, subToken: tag, expiresAt: new Date(+now + 86_400_000),
  } })
  const privateDraft = incident(' private')
  const legacyDraft = { ...privateDraft }
  delete legacyDraft.cloudArea
  const old = await (await write('POST', legacyDraft, origin, false)).json()
  const panelDraft = { ...incident(' panel'), panelId: panel.id }
  const privatePanel = await (await write('POST', panelDraft, origin, false)).json()
  assert.equal((await write('PATCH', { ...incident(' public reclassify', 'GENERAL'), id: old.id })).status, 404)
  await assert.rejects(db.serviceIncident.create({ data: { ...panelDraft, cloudArea: 'HOSTING' } }))

  const openDraft = incident(' open', 'SERVERS')
  const openedResponse = await write('POST', openDraft)
  assert.equal(openedResponse.status, 200)
  const opened = await openedResponse.json()
  assert.equal((await write('PATCH', { ...openDraft, id: opened.id }, origin, false)).status, 400)
  assert.equal((await write('PATCH', { ...openDraft, cloudArea: null, id: opened.id }, origin, false)).status, 404)
  const privateStaff = await admin.GET(new NextRequest(origin + '/api/admin/incidents'))
  assert.equal(privateStaff.headers.get('cache-control'), 'private, no-store')
  assert.ok(!(await privateStaff.json()).incidents.some(row => row.id === opened.id))
  const cloudStaff = await admin.GET_cloud(new NextRequest(origin + '/api/admin/hosting/incidents'))
  assert.ok(!(await cloudStaff.json()).incidents.some(row => row.id === old.id))
  const resolved = await db.serviceIncident.create({ data: { ...incident(' recent', 'DOMAINS', 'RESOLVED'), updatedAt: now } })
  await db.serviceIncident.create({ data: { ...incident(' stale', 'HOSTING', 'RESOLVED'), updatedAt: new Date(+now - 8 * 86_400_000) } })
  await db.serviceIncident.create({ data: incident(' withdrawn', 'GENERAL', 'WITHDRAWN') })
  const items = await publicItems()
  assert.deepEqual(items.map(row => row.id), [opened.id, resolved.id])
  assert.equal(items[0].panelId, undefined)
  assert.equal(items[0].messageEn, undefined)

  const feed = await subscription.GET(new NextRequest(origin + '/api/incidents?subscriptionId=' + sub.id))
  assert.equal(feed.status, 200)
  const owned = (await feed.json()).filter(row => row.titleFa.startsWith(tag))
  assert.deepEqual(owned.map(row => row.id).sort(), [old.id, privatePanel.id].sort())
  assert.equal(feed.headers.get('cache-control'), 'private, no-store')

  state.auditFails = true
  await assert.rejects(write('PATCH', { ...openDraft, id: opened.id, status: 'WITHDRAWN' }), /fixture audit unavailable/)
  assert.ok((await publicItems()).some(row => row.id === opened.id))
  state.auditFails = false
  assert.equal((await write('PATCH', { ...openDraft, id: opened.id, status: 'WITHDRAWN' })).status, 200)
  assert.deepEqual((await publicItems()).map(row => row.id), [resolved.id])
  const history = await db.auditLog.findMany({ where: { actorUserId: user.id, targetId: String(opened.id) }, orderBy: { id: 'asc' } })
  assert.deepEqual(history.map(row => row.action), ['support.cloud-incident.create', 'support.cloud-incident.update'])
  assert.ok(history.every(row => !row.metadata.includes(openDraft.titleFa)))
  console.log('Cloud incidents: public scope, legacy privacy, same-origin staff authorization, retention window, withdrawal and audit rollback passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.serviceIncident.deleteMany({ where: belong })
    if (sub) await db.subscription.delete({ where: { id: sub.id } })
    if (panel) await db.panel.delete({ where: { id: panel.id } })
    if (plan) await db.plan.delete({ where: { id: plan.id } })
    if (user) {
      await db.auditLog.deleteMany({ where: { actorUserId: user.id, targetType: 'service-incident' } })
      await db.user.delete({ where: { id: user.id } })
    }
  } finally {
    await db.$disconnect()
  }
})
