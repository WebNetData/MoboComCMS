const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'admin-ops-' + randomUUID().slice(0, 8)
const email = stamp + '@example.invalid'
const allowed = new Set(['audit.view', 'cms.products', 'settings.manage'])
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/modules/identity/server/access': {
    requirePerm: async (req, permission) => req.headers.get('x-fixture-role') === 'full' && allowed.has(permission) ? { id: 1 } : null,
  },
})
const audit = load('src/modules/identity/server/http/admin/audit/route.ts').GET
const feedback = load('src/modules/catalog/server/http/admin/product-feedback/route.ts').GET
const mail = load('src/modules/mail/server/http/admin.ts').GET
const { mailLog } = load('src/modules/mail/server/mailer.ts')
const { listRevisions } = load('src/modules/content/server/revisions.ts')
const { filterRevisionSummaries } = load('src/modules/content/domain/revision-list.ts')
const request = (query, role = 'full') => new NextRequest('http://localhost/?' + new URLSearchParams(query), {
  headers: { 'x-fixture-role': role },
})
const persian = n => String(n).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[+digit])
async function get(route, query) {
  const response = await route(request(query))
  assert.equal(response.status, 200, await response.clone().text())
  return response.json()
}

async function main() {
  const productIds = []
  const now = new Date()
  const tehranMidnight = new Date('2026-12-10T00:00:00+03:30')
  try {
    const user = await db.user.create({ data: { email, passwordHash: 'synthetic', role: 'ADMIN' } })
    const event = data => db.auditLog.create({ data: {
      actorUserId: user.id, actorEmail: email, action: stamp + '.test%_', targetType: 'pages', targetId: '23',
      requestId: stamp, createdAt: tehranMidnight, ...data,
    } })
    const first = await event({})
    const last = await event({ createdAt: new Date(+tehranMidnight + 86_400_000 - 1) })
    await event({ createdAt: new Date(+tehranMidnight - 1) })
    await event({ createdAt: new Date(+tehranMidnight + 86_400_000) })
    await event({ action: stamp + '.testAB' })
    await event({ actorUserId: user.id + 1 })
    await event({ requestId: stamp + '-other' })
    const query = { action: '%_', actorUserId: persian(user.id), requestId: stamp, from: '2026-12-10', to: '2026-12-10', take: 1 }
    const head = await get(audit, query)
    assert.deepEqual([head.items.map(row => row.id), head.nextCursor], [[last.id], last.id])
    const tail = await get(audit, { ...query, cursor: head.nextCursor })
    assert.deepEqual([tail.items.map(row => row.id), tail.nextCursor], [[first.id], null])
    for (const invalid of [{ actorUserId: '1.2' }, { cursor: '2147483648' }, { from: '2026-02-31' }, { from: '2026-12-11' }]) {
      assert.equal((await audit(request({ ...query, ...invalid }))).status, 400)
    }
    console.log('Audit: current permission, exact request/actor, literal action, Tehran day bounds and keyset traversal passed')

    for (const suffix of ['', '-other']) {
      const product = await db.product.create({ data: { slug: stamp + suffix, name: stamp, price: 100, priceMinor: 100n } })
      productIds.push(product.id)
    }
    const [mainProduct, otherProduct] = productIds
    const review = await db.productReview.create({ data: { productId: mainProduct, userId: user.id, body: 'Review %_', title: 'Matching title', rating: 5 } })
    await db.productReview.create({ data: { productId: otherProduct, userId: user.id, body: 'Review %_', rating: 5 } })
    const reviews = await get(feedback, { product: stamp.toUpperCase(), q: '%_', rating: 5, page: 500 })
    assert.deepEqual([reviews.items.map(row => row.id), reviews.total, reviews.page], [[review.id], 1, 1])
    assert.equal((await get(feedback, { q: '#' + persian(review.id), rating: 1 })).total, 0)
    assert.equal((await get(feedback, { q: 'matching TITLE', rating: 5 })).items[0].id, review.id)

    await db.productQuestion.createMany({ data: Array.from({ length: 31 }, () => ({
      productId: mainProduct, body: stamp + ' open', createdAt: now,
    })) })
    const answered = await db.productQuestion.create({ data: { productId: mainProduct, body: 'Question', answer: stamp + ' answer', createdAt: now } })
    const questions = { kind: 'question', product: stamp, q: stamp, answer: 'no', sort: 'oldest' }
    const page1 = await get(feedback, questions), page2 = await get(feedback, { ...questions, page: 40 })
    const ids = [...page1.items, ...page2.items].map(row => row.id)
    assert.deepEqual([ids.length, new Set(ids).size, page2.page, page2.total], [31, 31, 2, 31])
    assert.deepEqual(ids, [...ids].sort((a, b) => a - b))
    assert.equal((await get(feedback, { ...questions, answer: 'yes' })).items[0].id, answered.id)
    console.log('Product feedback: exact ID/slug, literal text and answer, rating, response status and nonoverlapping pages passed')

    const boundary = new Date(+now - 86_400_000)
    const send = data => db.mailLog.create({ data: { subject: stamp, toAddress: email, createdAt: now, ...data } })
    const sent = await send({ source: 'newsletter:1', createdAt: boundary, subject: stamp + ' %_' })
    const failed = await send({ source: 'newsletter-confirm', status: 'FAILED' })
    const test = await send({ source: 'newsletter-test' })
    await send({ source: 'newsletter:2', createdAt: new Date(+boundary - 1) })
    await send({ source: 'newsletter:3', createdAt: new Date(+now + 1) })
    const logs = await mailLog({ q: stamp, kind: 'newsletter', days: 1, sort: 'oldest', desk: true, page: 90 }, now)
    assert.deepEqual([logs.rows.map(row => row.id), logs.counts, logs.total, logs.page], [[sent.id, failed.id], { FAILED: 1, SENT: 1 }, 2, 1])
    const sentOnly = await mailLog({ q: stamp, kind: 'newsletter', status: 'SENT', days: 1, desk: true }, now)
    assert.deepEqual([sentOnly.total, sentOnly.counts], [1, logs.counts])
    assert.equal((await get(mail, { view: 'log', desk: 1, q: '#' + persian(test.id), kind: 'test' })).rows[0].id, test.id)
    assert.equal((await get(mail, { view: 'log', desk: 1, q: '%_', kind: 'newsletter' })).rows[0].id, sent.id)
    assert.equal(Object.hasOwn(await get(mail, { view: 'log' }), 'counts'), false)
    console.log('Mail: rolling window bounds, source separation, literal subject/exact ID and contextual counts passed')

    for (const [version, source, at] of [[1, 'baseline', new Date(+tehranMidnight - 1)], [2, 'edit', tehranMidnight], [3, 'restore', tehranMidnight], [4, 'edit', tehranMidnight]]) {
      await db.contentRevision.create({ data: { entityType: 'products', entityId: mainProduct, version, source, createdAt: at,
        actorEmail: email, snapshot: '{"title":"synthetic-snapshot"}', changed: 'title',
      } })
    }
    const revisions = await listRevisions('products', mainProduct)
    assert.equal(JSON.stringify(revisions).includes('synthetic-snapshot'), false)
    assert.deepEqual(filterRevisionSummaries(revisions, { version: '', day: '2026-12-10', source: 'edit', sort: 'oldest' }).map(row => row.version), [2, 4])
    assert.deepEqual(filterRevisionSummaries(revisions, { version: '۳', day: '', source: '', sort: '' }).map(row => row.version), [3])
    assert.deepEqual(revisions.map(row => row.version), [4, 3, 2, 1])
    console.log('History: safe summaries, exact Persian version, source, Tehran day and independent default order passed')

    for (const [route, query] of [[audit, {}], [feedback, {}], [mail, { view: 'log' }]]) {
      assert.equal((await route(request(query, 'unprivileged'))).status, 403)
    }
  } finally {
    await db.contentRevision.deleteMany({ where: { entityType: 'products', entityId: { in: productIds }, actorEmail: email } })
    await db.product.deleteMany({ where: { id: { in: productIds } } })
    await db.auditLog.deleteMany({ where: { actorEmail: email, action: { startsWith: stamp } } })
    await db.mailLog.deleteMany({ where: { toAddress: email } })
    await db.user.deleteMany({ where: { email } })
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
