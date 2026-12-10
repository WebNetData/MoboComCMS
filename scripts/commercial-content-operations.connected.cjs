const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = `content-ops-${randomUUID().slice(0, 8)}`
const origin = 'http://localhost'
const staff = { id: -1, role: 'ADMIN', roleId: null }
const specialist = { id: -2, role: 'ADMIN', roleId: 7, permissions: ['imports.manage'] }
const permissions = new Set(['cms.posts', 'cms.products', 'imports.manage', 'cms.pages'])
let disabled = ''
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: (fn) => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  '@/extensions/server/modules': {
    isModuleEnabled: async (id) => id !== disabled,
    moduleGuard: async (id) => id === disabled ? new Response(null, { status: 404 }) : null,
  },
  '@/modules/identity/server/access': {
    requirePerm: async (req, perm) => {
      const role = req.headers.get('x-fixture-staff')
      if (role === 'full' && permissions.has(perm)) return staff
      return role === 'importer' && perm === 'imports.manage' ? specialist : null
    },
    resolveCurrentUser: async (id) => id === staff.id ? staff : id === specialist.id ? specialist : null,
    adminNeedsTwoFactor: async () => false,
  },
})
const comments = load('src/modules/site/server/http/admin/comments/route.ts')
const imports = load('src/modules/imports/server/http/routes.ts')
const stock = load('src/modules/store/server/http/stock.ts')
const webhooks = load('src/modules/site/server/http/admin/forms/webhooks.ts')
const { listFormWebhookDeliveries } = load('src/modules/forms/server/webhooks/admin.ts')
const { jobList } = load('src/modules/imports/server/service.ts')
const routes = [
  [comments.GET, '/api/admin/comments'],
  [imports.GET, '/api/admin/imports'],
  [stock.GET_stock, '/api/admin/store/stock'],
  [webhooks.GET, '/api/admin/forms/webhooks'],
]

const request = (path, params, role = 'full') => new NextRequest(`${origin}${path}?${new URLSearchParams(params)}`, { headers: role ? { 'x-fixture-staff': role } : {} })
const faDigits = (id) => String(id).replace(/\d/g, (value) => '۰۱۲۳۴۵۶۷۸۹'[+value])
async function get([route, path], query = {}, role = 'full') {
  const response = await route(request(path, query, role))
  assert.equal(response.status, 200, await response.clone().text())
  return response.json()
}

async function main() {
  const user = await db.user.create({ data: { email: `${stamp}@example.invalid`, passwordHash: 'synthetic', role: 'ADMIN' } })
  staff.id = user.id
  const now = new Date()
  const yesterday = new Date(+now - 86_400_000)
  let productId = 0
  try {
    const makePost = (suffix) => db.post.create({ data: { title: `${stamp} ${suffix}`, slug: `${stamp}-${suffix}`, content: '', authorId: user.id, status: 'DRAFT' } })
    const article = await makePost('article')
    const other = await makePost('other')
    const comment = (body, extra = {}) => db.postComment.create({ data: { postId: article.id, userId: user.id, createdAt: now, body, ...extra } })
    const root = await comment('Root', { status: 'APPROVED' })
    const first = await comment('Text %_', { parentId: root.id })
    const second = await comment('Text AB', { parentId: root.id })
    await comment('Text %_', { postId: other.id })
    await comment('Text %_', { status: 'DELETED', parentId: root.id })
    const replies = await get(routes[0], { q: 'TEXT', article: article.slug.toUpperCase(), thread: 'reply', status: 'ALL', sort: 'oldest', page: '9999' })
    assert.deepEqual(replies.comments.map(row => row.id), [first.id, second.id])
    assert.deepEqual([replies.total, replies.page], [2, 1])
    assert.deepEqual((await get(routes[0], { q: 'text %_', article: article.slug, thread: 'reply' })).comments.map(row => row.id), [first.id])
    assert.deepEqual((await get(routes[0], { q: '#' + faDigits(second.id) })).comments.map(row => row.id), [second.id])
    assert.deepEqual((await get(routes[0], { article: article.slug, thread: 'root', status: 'ALL' })).comments.map(row => row.id), [root.id])
    console.log('Magazine: scoped article, literal text, exact ID, thread type, deleted exclusions and ordering passed')

    const job = (suffix, status, extra = {}) => db.importJob.create({ data: {
      adapter: 'store', status, createdById: user.id, createdAt: now, fileName: `${stamp} ${suffix}.csv`, ...extra,
    } })
    const accepted = await job('%_', 'DONE_WITH_ERRORS', { createdAt: yesterday })
    await job('too-old', 'FAILED', { createdAt: new Date(+yesterday - 1) })
    await job('done', 'DONE')
    const blocked = await job('private-vip', 'FAILED', { adapter: 'vip-members' })
    const failed = await job('more', 'FAILED')
    const scoped = await jobList(new URLSearchParams({ q: stamp, attention: '1', days: '1', sort: 'oldest', page: '9999' }), specialist, now)
    assert.deepEqual(scoped.jobs.map(row => row.id), [accepted.id, failed.id])
    assert.deepEqual([scoped.total, scoped.page], [2, 1])
    assert.deepEqual((await get(routes[1], { view: 'jobs', adapter: 'store', q: '%_', attention: '1' }, 'importer')).jobs.map(row => row.id), [accepted.id])
    assert.equal((await get(routes[1], { view: 'jobs', adapter: 'vip-members', q: stamp }, 'importer')).total, 0)
    assert.equal((await get(routes[1], { view: 'jobs', q: '#' + faDigits(blocked.id) }, 'importer')).total, 0)
    assert.equal((await get(routes[1], { view: 'jobs', q: '#' + faDigits(blocked.id) })).total, 1)
    assert.equal((await imports.GET(request(routes[1][1], { view: 'job', id: blocked.id }, 'importer'))).status, 403)
    console.log('Import history: adapter authority, literal filename, exact ID, 24-hour boundary, attention and pages passed')

    const [mainLocation, otherLocation] = await Promise.all(['main', 'other'].map(suffix => db.stockLocation.create({ data: { name: `${stamp}-${suffix}` } })))
    const product = await db.product.create({ data: { slug: stamp, name: stamp, kind: 'PHYSICAL', price: 1000, priceMinor: 1000n } })
    productId = product.id
    const variant = await db.productVariant.create({ data: { productId, name: stamp, sku: stamp } })
    const movement = (extra = {}) => db.stockMovement.create({ data: { productId, locationId: mainLocation.id, reason: 'HOLD', delta: -1, balance: 8, orderId: 502, ...extra } })
    const wanted = await movement()
    await movement({ variantId: variant.id })
    await movement({ locationId: otherLocation.id })
    await movement({ delta: 1, reason: 'RELEASE' })
    await movement({ orderId: 503 })
    const ledger = { ledger: 1, product: productId, location: mainLocation.id, reason: 'HOLD', direction: 'out', order: faDigits(502), page: '9999' }
    const base = await get(routes[2], ledger)
    assert.deepEqual([base.movements[0].id, base.total, base.page], [wanted.id, 1, 1])
    assert.equal((await get(routes[2], { ...ledger, variant: variant.id })).total, 1)
    assert.equal((await get(routes[2], { ...ledger, direction: 'in' })).total, 0)
    assert.deepEqual(Object.keys(await get(routes[2], { ledger: 1, product: productId })), ['movements'])
    assert.equal((await stock.GET_stock(request(routes[2][1], { ...ledger, order: 'invalid' }))).status, 400)
    assert.equal((await db.product.findUniqueOrThrow({ where: { id: productId } })).stock, product.stock)
    console.log('Stock history: exact item, location, reason, direction, order and legacy shape passed')

    const form = await db.siteForm.create({ data: { title: stamp, slug: stamp } })
    const foreign = await db.siteForm.create({ data: { title: stamp + '-other', slug: stamp + '-other' } })
    const submission = await db.formSubmission.create({ data: { formId: form.id, data: '{}' } })
    const foreignSubmission = await db.formSubmission.create({ data: { formId: foreign.id, data: '{}' } })
    const delivery = (extra = {}) => db.formWebhookDelivery.create({ data: {
      formId: form.id, submissionId: submission.id, eventId: randomUUID(), sourceKey: randomUUID(), endpointKey: 'fixture', host: 'synthetic.invalid',
      event: 'paid', status: 'FAILED', body: 'synthetic-private-payload', createdAt: now, httpStatus: 503, ...extra,
    } })
    const exact = await delivery({ createdAt: yesterday })
    await delivery({ createdAt: new Date(+yesterday - 1) })
    const otherForm = await delivery({ formId: foreign.id, submissionId: foreignSubmission.id })
    await delivery({ httpStatus: null })
    await delivery({ event: 'test', submissionId: null })
    await db.formWebhookDelivery.createMany({ data: Array.from({ length: 31 }, () => ({
      formId: form.id, submissionId: submission.id, eventId: randomUUID(), sourceKey: randomUUID(), endpointKey: 'fixture', host: 'synthetic.invalid',
      event: 'paid', status: 'FAILED', body: 'synthetic-private-payload', createdAt: now, httpStatus: 503,
    })) })
    const filters = { status: 'FAILED', event: 'paid', days: 1, response: '5xx' }
    const firstDeliveryPage = await listFormWebhookDeliveries(form.id, filters, now)
    const lastDeliveryPage = await listFormWebhookDeliveries(form.id, { ...filters, before: firstDeliveryPage.nextBefore }, now)
    assert.deepEqual([firstDeliveryPage.total, firstDeliveryPage.rows.length, lastDeliveryPage.total, lastDeliveryPage.rows.length], [32, 30, 32, 2])
    const pageIds = [...firstDeliveryPage.rows, ...lastDeliveryPage.rows].map(row => row.id)
    assert.equal(new Set(pageIds).size, 32)
    assert.deepEqual(pageIds, [...pageIds].sort((a, b) => b - a))
    assert.equal(lastDeliveryPage.rows.at(-1).eventId, exact.eventId)
    assert.equal((await get(routes[3], { formId: form.id, eventId: exact.eventId.toUpperCase() })).total, 1)
    assert.equal((await get(routes[3], { formId: form.id, eventId: otherForm.eventId })).total, 0)
    assert.equal((await get(routes[3], { formId: form.id, response: 'none' })).total, 1)
    assert.ok(!JSON.stringify(firstDeliveryPage).includes('synthetic-private-payload'))
    assert.equal((await webhooks.GET(request(routes[3][1], { formId: form.id, eventId: 'truncated' }))).status, 400)
    console.log('Webhook history: exact form and event, response group, date range, cursor count and safe projection passed')

    for (const [route, path] of routes) {
      for (const role of ['', 'limited']) assert.equal((await route(request(path, {}, role))).status, 403, path)
    }
    for (const [route, path] of [routes[0], routes[2], routes[3]]) {
      disabled = path.endsWith('comments') ? 'journal' : path.endsWith('stock') ? 'store' : 'forms'
      assert.equal((await route(request(path, {}))).status, 404, path)
    }
  } finally {
    await db.post.deleteMany({ where: { slug: { startsWith: stamp } } })
    await db.importJob.deleteMany({ where: { fileName: { startsWith: stamp } } })
    await db.stockMovement.deleteMany({ where: { productId } })
    await db.product.deleteMany({ where: { slug: stamp } })
    await db.stockLocation.deleteMany({ where: { name: { startsWith: stamp } } })
    await db.siteForm.deleteMany({ where: { slug: { startsWith: stamp } } })
    await db.user.delete({ where: { id: user.id } })
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
