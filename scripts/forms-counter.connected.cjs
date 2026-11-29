// Actual Forms owners against disposable PostgreSQL rows. No SMS/provider request is sent.
const assert = require('node:assert/strict')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
process.env.STORE_DELIVERY_KEY = require('node:crypto').randomBytes(32).toString('hex')

assert(/test|check/i.test(new URL(process.env.DATABASE_URL).pathname), 'disposable test database required')
const db = new PrismaClient()
const stamp = `counter-check-${Date.now().toString(36)}`
const users = [], roles = [], forms = []
const orders = [], deliveries = []
let viewer = null
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  'next-auth/jwt': { getToken: async () => viewer ? { uid: viewer.id, authAt: new Date().toISOString() } : null },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, moduleGuard: async () => null },
  '@/platform/observability/logger': { logEvent() {}, requestIdFrom: () => stamp },
  '@/modules/sms/server/sms': {
    notifyPhone: async () => {},
    siteLink: async (route) => `http://site.invalid${route}`,
    notifyPhoneResult: async (event, phone, fields) => {
      deliveries.push({ event, phone, fields })
      return { status: 'SENT', logId: deliveries.length }
    },
  },
  react: { ...require('react'), cache: (fn) => fn },
})
const definitions = load('src/modules/forms/domain/forms.ts')
const service = load('src/modules/forms/server/service.ts')
const formApi = load('src/modules/site/server/http/admin/forms/route.ts')
const answersApi = load('src/modules/site/server/http/admin/forms/submissions/route.ts')
const counter = load('src/modules/forms/server/counter.ts')
const stageSms = load('src/modules/forms/server/stage-sms.ts')
const repairInvoices = load('src/modules/forms/server/repair-invoice.ts')
const { normalizeMobile } = load('src/modules/sms/domain/sms.ts')

async function user(label, permissions) {
  let roleId = null
  if (permissions) {
    const role = await db.role.create({ data: { name: `${stamp}-${label}`, permissions } })
    roles.push(role.id)
    roleId = role.id
  }
  const row = await db.user.create({ data: { name: label, email: `${stamp}-${label}@example.invalid`, passwordHash: 'fixture-only', role: 'ADMIN', roleId } })
  users.push(row.id)
  return row
}

async function call(handler, method, query = '', body) {
  const response = await handler(new NextRequest(`http://site.invalid/api/admin/forms${query}`, {
    method,
    headers: { Origin: 'http://site.invalid', 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }))
  return { status: response.status, body: await response.json() }
}

async function assertDeviceIntake(handler, mobile) {
  const template = definitions.TEMPLATES.find(item => item.id === 'device-intake')
  assert.ok(template, 'general device intake is available from the Forms template catalog')
  const draft = template.build()
  assert.deepEqual(draft.settings.steps.map(step => step.id), ['customer', 'device', 'work'])
  const fields = new Map(draft.fields.map(field => [field.id, field]))
  assert.ok(['موبایل', 'تبلت', 'لپ‌تاپ', 'کامپیوتر رومیزی', 'آل‌این‌وان', 'دستگاه دیگر'].every(device => fields.get('device').options.includes(device)))
  for (const id of ['name', 'mobile', 'other_device', 'brand', 'model', 'serial', 'imei', 'services', 'description', 'condition', 'accessories', 'consent']) {
    assert.ok(fields.has(id), `missing intake field ${id}`)
  }
  for (const device of ['موبایل', 'تبلت']) {
    assert.ok(definitions.visibleFields(draft.fields, { device }).some(field => field.id === 'imei'))
  }
  assert.ok(!definitions.visibleFields(draft.fields, { device: 'دستگاه دیگر' }).some(field => field.id === 'imei'))
  const form = await service.saveForm({ ...draft, slug: `${stamp}-intake`, settings: { ...draft.settings, handlers: [handler.id] } })
  forms.push(form.id)
  viewer = handler
  const services = fields.get('services').options.slice(0, 2)
  const values = {
    name: 'مشتری پذیرش دستگاه', mobile, device: 'دستگاه دیگر', other_device: 'کنسول بازی',
    brand: 'Sony', model: 'PlayStation 5', serial: 'QA-INTAKE-SERIAL', services,
    description: 'بررسی قطع شدن تصویر و آزمایش درگاه خروجی', condition: 'خط کوچک روی قاب',
    accessories: fields.get('accessories').type === 'checkboxes' ? fields.get('accessories').options.slice(0, 1) : 'کابل برق',
    consent: true,
  }
  assert.equal((await call(answersApi.POST, 'POST', '/submissions', { formId: form.id, values: { ...values, other_device: '' } })).status, 400)
  assert.equal((await call(answersApi.POST, 'POST', '/submissions', { formId: form.id, values: { ...values, services: [] } })).status, 400)
  const intake = await call(answersApi.POST, 'POST', '/submissions', { formId: form.id, values })
  assert.equal(intake.status, 200, JSON.stringify(intake.body))
  assert.equal(intake.body.smsQueued, true)
  const row = await db.formSubmission.findUniqueOrThrow({ where: { id: intake.body.id } })
  assert.equal(row.stage, 'RECEIVED')
  assert.ok(row.receivedAt)
  assert.ok(row.userId)
  assert.match(row.pickupCode, /^\d{6}$/)
  assert.equal(row.pickupCode, intake.body.pickupCode)
  assert.equal(row.receiptToken, intake.body.receiptToken)
  const jobs = () => db.backgroundJob.findMany({ where: { kind: 'forms.stage-sms', dedupeKey: { startsWith: `form-stage:${row.id}:` } }, orderBy: { id: 'asc' } })
  const [opened] = await jobs()
  assert.ok(opened, 'acceptance includes a durable stage SMS')
  const intent = JSON.parse(opened.payload)
  assert.equal(typeof intent.sealed, 'string')
  assert.equal(intent.code, undefined)
  assert.equal(intent.receipt, undefined)
  assert.equal(intent.phone, undefined)
  const deliver = job => stageSms.deliverFormStageSms(JSON.parse(job.payload), { id: job.id, attempts: 1 })
  assert.equal((await deliver(opened)).sent, true)
  assert.equal(deliveries.at(-1).event, 'FORM_STAGE')
  assert.equal(deliveries.at(-1).phone, normalizeMobile(mobile))
  assert.ok(deliveries.at(-1).fields.message.includes(row.pickupCode))
  const receiptUrl = `http://site.invalid/receipt/${row.receiptToken}`
  assert.ok(deliveries.at(-1).fields.message.includes(receiptUrl))

  const receiptPath = `/submissions?receipt=${row.id}&copy=customer`
  const printed = await call(answersApi.GET, 'GET', receiptPath)
  assert.equal(printed.status, 200)
  assert.equal(printed.body.pickupCode, row.pickupCode)
  for (const text of [...services, values.description, values.other_device, values.condition]) {
    assert.ok(printed.body.lines.some(line => line.value.includes(text)), `receipt is missing ${text}`)
  }
  const shared = await counter.receiptByToken(row.receiptToken)
  assert.deepEqual(shared.lines, printed.body.lines)
  assert.deepEqual(shared.secrets, [])
  assert.equal(shared.pickupCode, '')
  assert.ok(shared.trackingCode)

  const move = (stage, pickupCode) => call(answersApi.PATCH, 'PATCH', '/submissions', { id: row.id, work: { stage, pickupCode } })
  assert.equal((await move('REPAIRING')).status, 200)
  const ready = await move('READY')
  assert.equal(ready.status, 200, JSON.stringify(ready.body))
  const queued = await jobs()
  assert.equal(queued.length, 2)
  assert.equal((await deliver(queued[1])).sent, true)
  assert.equal(deliveries.at(-1).phone, normalizeMobile(mobile))
  assert.match(deliveries.at(-1).fields.message, /آماده.*تحویل/)
  assert.ok(deliveries.at(-1).fields.message.includes(row.pickupCode))
  assert.ok(deliveries.at(-1).fields.message.includes(receiptUrl))
  assert.equal((await deliver(opened)).sent, false, 'an outdated queued notification cannot supersede the current stage')

  assert.equal((await move('DONE', row.pickupCode)).status, 403, 'a correct code does not bypass the invoice gate')
  const order = await db.order.create({ data: { userId: row.userId, status: 'PAID', currency: 'IRT', totalAmount: 1000, totalMinor: 1000n } })
  orders.push(order.id)
  await db.invoice.create({ data: { orderId: order.id, userId: row.userId, number: `${stamp}-${order.id}`, currency: 'IRT', status: 'PAID', subtotalMinor: 1000n, totalMinor: 1000n, paidAt: new Date() } })
  await db.$transaction(tx => repairInvoices.linkRepairOrder(tx, row.id, order.id))
  const incorrect = row.pickupCode === '000000' ? '111111' : '000000'
  assert.equal((await move('DONE', incorrect)).status, 403)
  assert.equal((await db.formSubmission.findUniqueOrThrow({ where: { id: row.id } })).stage, 'READY')
  const done = await move('DONE', row.pickupCode)
  assert.equal(done.status, 200, JSON.stringify(done.body))
  assert.equal(done.body.stage, 'DONE')
  assert.equal(await db.formSubmission.count({ where: { formId: form.id } }), 1)
}

async function main() {
  const manager = await user('manager')
  const handler = await user('handler', 'dashboard.view,forms.handle')
  const other = await user('other', 'dashboard.view,forms.handle')
  const unrelated = await user('journal', 'dashboard.view,cms.posts')
  const repair = definitions.TEMPLATES.find((template) => template.id === 'mobile-repair').build()
  const form = await service.saveForm({ ...repair, slug: stamp, settings: { ...repair.settings, handlers: [handler.id] } })
  forms.push(form.id)
  const paid = await service.saveForm({ ...repair, slug: `${stamp}-paid`, fields: [...repair.fields, { id: 'price', type: 'price', label: 'هزینه', amount: 100 }], settings: { ...repair.settings, handlers: [handler.id], payment: { enabled: true } } })
  forms.push(paid.id)

  viewer = handler
  const listing = await call(formApi.GET, 'GET')
  assert.equal(listing.status, 200)
  assert.equal(listing.body.canBuild, false)
  assert.ok(listing.body.forms.some((item) => item.id === form.id && !item.published), 'saved drafts support counter intake')
  const lock = definitions.encodeDeviceLock({ kind: 'pin', pattern: [], text: '735192' })
  const values = { name: 'مشتری آزمایشی', mobile: `091${String(Date.now()).slice(-8)}`, brand: 'سامسونگ', model: 'Galaxy A54', issue: 'سخت‌افزاری', description: 'باتری شارژ نمی‌شود', handover: 'حضوری می‌آورم', consent: true, lock }
  const created = await call(answersApi.POST, 'POST', '/submissions', { formId: form.id, values })
  assert.equal(created.status, 200, JSON.stringify(created.body))
  const row = await db.formSubmission.findUniqueOrThrow({ where: { id: created.body.id } })
  assert.equal(row.source, 'STAFF')
  assert.equal(row.createdById, handler.id)
  assert.equal(row.assigneeId, handler.id)
  assert.equal(row.stage, 'RECEIVED')
  assert.ok(row.receivedAt)
  assert.match(row.pickupCode, /^\d{6}$/)
  assert.ok(row.receiptToken.length >= 20)
  assert.ok(row.userId, "staff phone links the canonical simple account")
  users.push(row.userId)
  assert.ok(row.secrets && !row.secrets.includes('735192'))
  assert.equal(JSON.parse(row.data).find((answer) => answer.id === 'lock').value, definitions.SECRET_MASK)

  const customer = await call(answersApi.GET, 'GET', `/submissions?receipt=${row.id}&copy=customer`)
  assert.equal(customer.status, 200)
  assert.deepEqual(customer.body.secrets, [])
  assert.ok(!JSON.stringify(customer.body).includes('735192'))
  const shop = await call(answersApi.GET, 'GET', `/submissions?receipt=${row.id}&copy=shop`)
  assert.equal(shop.status, 200)
  assert.ok(JSON.stringify(shop.body.secrets).includes('735192'))
  const publicReceipt = await counter.receiptByToken(row.receiptToken)
  assert.deepEqual(publicReceipt.secrets, [])
  assert.equal(await counter.receiptByToken('invalid'), null)
  assert.equal(await db.auditLog.count({ where: { actorUserId: handler.id, action: 'forms.staff_entry', targetId: String(row.id) } }), 1)
  assert.equal(await db.auditLog.count({ where: { actorUserId: handler.id, action: 'forms.receipt_shop', targetId: String(row.id) } }), 1)

  assert.equal((await call(answersApi.POST, 'POST', '/submissions', { formId: paid.id, values })).status, 400)
  assert.equal((await call(answersApi.POST, 'POST', '/submissions', { formId: form.id, values: {} })).status, 400)
  for (const forbidden of [other, unrelated, null]) {
    viewer = forbidden
    assert.equal((await call(answersApi.POST, 'POST', '/submissions', { formId: form.id, values })).status, 403)
    assert.equal((await call(answersApi.GET, 'GET', `/submissions?receipt=${row.id}&copy=shop`)).status, 403)
  }
  viewer = other
  assert.ok(!(await call(formApi.GET, 'GET')).body.forms.some((item) => item.id === form.id))
  viewer = manager
  assert.ok((await call(formApi.GET, 'GET')).body.forms.some((item) => item.id === form.id))
  assert.equal((await call(answersApi.GET, 'GET', `/submissions?receipt=${row.id}&copy=customer`)).status, 200)
  assert.equal(await db.formSubmission.count({ where: { formId: { in: forms } } }), 1, 'denied requests create no answers')
  await assertDeviceIntake(handler, values.mobile)
  console.log('PASS Forms counter: draft intake, assigned-handler/manager access, direct denials, paid/invalid refusal, sealed lock, customer/token privacy, shop receipt and audit')
  console.log('PASS device intake: service and condition receipt, private pickup, synthetic acceptance/ready SMS and paid pickup')
}

main().finally(async () => {
  const owned = await db.formSubmission.findMany({ where: { formId: { in: forms } }, select: { id: true } })
  if (owned.length) await db.backgroundJob.deleteMany({ where: { kind: 'forms.stage-sms', OR: owned.map(({ id }) => ({ dedupeKey: { startsWith: `form-stage:${id}:` } })) } })
  await db.siteForm.deleteMany({ where: { id: { in: forms } } })
  await db.invoice.deleteMany({ where: { orderId: { in: orders } } })
  await db.order.deleteMany({ where: { id: { in: orders } } })
  await db.auditLog.deleteMany({ where: { actorUserId: { in: users } } })
  await db.user.deleteMany({ where: { id: { in: users } } })
  await db.role.deleteMany({ where: { id: { in: roles } } })
  await db.$disconnect()
}).catch((error) => { console.error(error); process.exitCode = 1 })
