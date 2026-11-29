const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

const url = new URL(process.env.DATABASE_URL)
assert.match(url.pathname, /test|check/i, 'use an isolated test database')
const db = new PrismaClient()
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
  '@/platform/config/env': { authSecret: () => 'crm-follow-up-fixture-only' },
})
const { GET, POST, PATCH } = load('src/modules/livechat/server/http/crm-follow-ups.ts')
const { tehranDay } = load('src/shared/time/day.ts')
const { erasePersonalRows } = load('src/modules/identity/server/erasure/personal.ts')
const extensionKeys = ['extension.hosting.state.v1', 'extension.forms.state.v1']
const extensionSettings = new Map()
const stamp = randomUUID().slice(0, 12)
const ids = [], roleIds = [], ticketIds = [], paymentIds = []
let formId, hostingId, productId

function call(method, actor, userId, body) {
  const handler = { GET, POST, PATCH }[method]
  return handler(new NextRequest(`http://localhost/api/admin/crm/follow-ups?userId=${userId}`, {
    method, headers: { Origin: 'http://localhost', 'x-fixture-user': String(actor.id), 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }))
}

async function person(name, data = {}) {
  const user = await db.user.create({ data: { name, email: `${stamp}-${name}@example.invalid`, passwordHash: '!', ...data } })
  ids.push(user.id)
  return user
}

async function main() {
  const role = await db.role.create({ data: { name: stamp, permissions: 'tickets.handle' } })
  roleIds.push(role.id)
  const manager = await person('manager', { role: 'ADMIN' })
  const a = await person('support-a', { role: 'ADMIN', roleId: role.id })
  const b = await person('support-b', { role: 'ADMIN', roleId: role.id })
  const customer = await person('customer')
  const other = await person('other')
  const fields = { title: 'پیگیری خصوصی آزمایشی', dueDay: tehranDay() }
  assert.equal((await call('GET', customer, customer.id)).status, 403)
  assert.equal((await call('GET', manager, 2_147_483_648)).status, 400)
  assert.equal((await call('POST', a, customer.id, { ...fields, dueDay: '2027-02-30' })).status, 400)
  assert.equal((await call('POST', a, customer.id, { ...fields, assigneeId: b.id })).status, 403)
  assert.equal((await call('POST', manager, customer.id, { ...fields, assigneeId: other.id })).status, 409)
  const first = await call('POST', a, customer.id, fields)
  assert.equal(first.status, 201)
  const one = await first.json()
  const listed = await call('GET', a, customer.id)
  assert.equal(listed.headers.get('cache-control'), 'private, no-store')
  assert.equal((await listed.json()).rows[0].assigneeId, a.id)
  assert.equal((await call('PATCH', b, customer.id, { ...one, status: 'DONE' })).status, 403)
  assert.equal((await call('PATCH', manager, other.id, { ...one, status: 'DONE' })).status, 404)
  const changed = await call('PATCH', manager, customer.id, { ...fields, ...one, title: 'عنوان ویرایش‌شده', assigneeId: b.id })
  assert.equal(changed.status, 200)
  const two = await changed.json()
  assert.equal((await call('PATCH', b, customer.id, { ...one, status: 'DONE' })).status, 409)
  const racing = await Promise.all(['DONE', 'CANCELLED'].map(status => call('PATCH', b, customer.id, { ...two, status })))
  assert.deepEqual(racing.map(response => response.status).sort(), [200, 409])
  const closed = await db.crmFollowUp.findUniqueOrThrow({ where: { id: one.id } })
  assert.equal(closed.assigneeId, b.id)
  assert.equal(closed.version, 3)
  assert.equal(closed.title, 'عنوان ویرایش‌شده')
  const audit = await db.auditLog.findMany({ where: { action: { startsWith: 'crm.follow_up.' }, targetId: String(customer.id) } })
  assert.equal(audit.length, 3)
  assert(audit.every(row => !row.metadata.includes(fields.title) && !row.metadata.includes(closed.title)))
  const [ticket, foreignTicket] = await Promise.all([customer, other].map(user => db.ticket.create({
    data: { userId: user.id, subject: 'Synthetic contextual support', department: 'general' },
  })))
  ticketIds.push(ticket.id, foreignTicket.id)
  const context = { ...fields, sourceKind: 'ticket', sourceId: ticket.id }
  assert.equal((await call('POST', manager, customer.id, { ...context, sourceId: foreignTicket.id })).status, 422)
  assert.equal((await call('POST', manager, customer.id, { ...context, assigneeId: b.id })).status, 422)
  const linked = await call('POST', manager, customer.id, context)
  assert.equal(linked.status, 201, await linked.clone().text())
  const item = await linked.json()
  const byId = async actor => (await (await call('GET', actor, customer.id)).json()).rows.find(row => row.id === item.id)
  assert.equal((await byId(manager)).source.href, '/admin/tickets/' + ticket.id)
  assert.equal((await byId(a)).source, undefined)
  assert.notEqual((await byId(a)).title, context.title)
  assert.equal((await call('PATCH', manager, customer.id, { ...item, status: 'DONE' })).status, 422)
  assert.equal((await call('PATCH', manager, customer.id, { ...item, status: 'DONE', result: 'Synthetic outcome' })).status, 200)
  assert.equal((await byId(manager)).result, 'Synthetic outcome')
  assert.equal((await byId(a)).result, undefined)
  const dept = await db.ticketDepartment.create({ data: { slug: stamp, nameFa: stamp, nameEn: stamp, roleIds: JSON.stringify([role.id]) } })
  await db.ticket.update({ where: { id: ticket.id }, data: { department: dept.slug } })
  const assigned = await call('POST', manager, customer.id, { ...context, assigneeId: b.id })
  assert.equal(assigned.status, 201, await assigned.clone().text())
  const assignedItem = await assigned.json()
  const colleagueList = async () => (await (await call('GET', b, customer.id)).json()).rows.find(row => row.id === assignedItem.id)
  assert.equal((await colleagueList()).source.href, '/admin/tickets/' + ticket.id)
  await db.ticketDepartment.delete({ where: { id: dept.id } })
  assert.equal((await colleagueList()).source, undefined)
  assert.equal((await colleagueList()).mayCancel, true)
  assert.equal((await call('PATCH', b, customer.id, { ...assignedItem, status: 'CANCELLED' })).status, 200)
  const payment = await db.payment.create({ data: { userId: customer.id, provider: 'MANUAL', currency: 'IRR', amount: 100, amountMinor: 100n } })
  paymentIds.push(payment.id)
  const paymentCase = { ...fields, sourceKind: 'payment', sourceId: payment.id }
  const paymentLink = await call('POST', manager, customer.id, paymentCase)
  assert.equal(paymentLink.status, 201, await paymentLink.clone().text())
  assert.equal((await call('POST', manager, other.id, paymentCase)).status, 422)
  const paymentTask = await paymentLink.json()
  const withPayment = (await (await call('GET', manager, customer.id)).json()).rows.find(row => row.id === paymentTask.id)
  assert.equal(withPayment.source.href, '/admin/payments?paymentId=' + payment.id)
  for (const key of extensionKeys) {
    extensionSettings.set(key, await db.setting.findUnique({ where: { key } }))
    const value = '{"enabled":true,"settings":{}}'
    await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
  }
  const form = await db.siteForm.create({ data: { slug: stamp, title: 'Synthetic repair', settings: '{"service":true}' } })
  formId = form.id
  const repair = await db.formSubmission.create({ data: { formId, userId: customer.id, data: '[]', stage: 'OPEN' } })
  const plan = await db.hostingProduct.create({ data: { slug: stamp, name: stamp, kind: 'VPS' } })
  productId = plan.id
  const cloud = await db.hostingService.create({ data: { productId, userId: customer.id, status: 'ACTIVE', currency: 'IRR', cycle: 'MONTH', priceMinor: 10000n, label: stamp, startedAt: new Date(), nextDueAt: new Date(Date.now() + 86400000) } })
  hostingId = cloud.id
  for (const [kind, sourceId, href] of [
    ['repair', repair.id, `/admin/forms?form=${formId}&tab=inbox&entry=${repair.id}`],
    ['hosting', cloud.id, '/admin/hosting/services?serviceId=' + cloud.id],
  ]) {
    const response = await call('POST', manager, customer.id, { ...fields, sourceKind: kind, sourceId })
    assert.equal(response.status, 201, await response.clone().text())
    const saved = await response.json()
    const read = await (await call('GET', manager, customer.id)).json()
    assert.equal(read.rows.find(row => row.id === saved.id).source.href, href)
    assert.equal((await call('POST', manager, other.id, { ...fields, sourceKind: kind, sourceId })).status, 422)
  }

  await db.$transaction(tx => erasePersonalRows(tx, b.id))
  const transferred = await db.crmFollowUp.findUniqueOrThrow({ where: { id: one.id } })
  assert.equal(transferred.assigneeId, null)
  assert.equal(transferred.version, 4)
  await db.$transaction(async tx => {
    await tx.user.update({ where: { id: customer.id }, data: { erasedAt: new Date() } })
    await erasePersonalRows(tx, customer.id)
  })
  assert.equal(await db.crmFollowUp.count({ where: { userId: customer.id } }), 0)
  assert.equal((await call('GET', manager, customer.id)).status, 404)
  assert.equal((await call('POST', manager, customer.id, fields)).status, 404)
  console.log('CRM follow-ups PostgreSQL passed: access, assignment, date validation, concurrent claims, audit privacy, scoped context/outcome and erasure')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.crmFollowUp.deleteMany({ where: { userId: { in: ids } } })
    await db.ticket.deleteMany({ where: { id: { in: ticketIds } } })
    await db.ticketDepartment.deleteMany({ where: { slug: stamp } })
    await db.payment.deleteMany({ where: { id: { in: paymentIds } } })
    if (formId) await db.siteForm.delete({ where: { id: formId } })
    if (hostingId) await db.hostingService.delete({ where: { id: hostingId } })
    if (productId) await db.hostingProduct.delete({ where: { id: productId } })
    for (const [key, prior] of extensionSettings) {
      if (prior) await db.setting.update({ where: { key }, data: { value: prior.value } })
      else await db.setting.deleteMany({ where: { key } })
    }
    await db.auditLog.deleteMany({ where: { actorUserId: { in: ids } } })
    await db.user.deleteMany({ where: { id: { in: ids } } })
    await db.role.deleteMany({ where: { id: { in: roleIds } } })
  } finally { await db.$disconnect() }
})
