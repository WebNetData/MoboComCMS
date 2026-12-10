const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const key = 'store.feeds.v1', stamp = 'feed-' + randomUUID().slice(0, 8)
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/modules/identity/server/admin-guard': {
    adminGuard: async req => req.headers.get('x-fixture-role') === 'catalog'
      ? { admin: { id: 1 } } : { response: Response.json({}, { status: 403 }) },
  },
  '@/platform/audit/server': { auditAdmin: async () => {} },
  '@/extensions/server/modules': { moduleGuard: async () => null, isModuleEnabled: async () => true },
})
const { GET_adminFeeds: overview, PUT_adminFeeds: update, torobFeed } = load('src/modules/store/server/http/feeds.ts')
const { getFeedSettings, feedProducts } = load('src/modules/store/server/feeds.ts')
function request(body, { origin = 'http://localhost', role = 'catalog' } = {}) {
  return new NextRequest('http://localhost/api/admin/store/feeds', {
    method: body === undefined ? 'GET' : 'PUT',
    headers: { Host: 'localhost', Origin: origin, 'Content-Type': 'application/json', 'x-fixture-role': role },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}
async function json(fn, req = request(), status = 200) {
  const res = await fn(req)
  assert.equal(res.status, status)
  return res.json()
}

async function main() {
  const previous = await db.setting.findUnique({ where: { key }, select: { value: true } })
  const testToken = 'fixture_' + randomUUID().slice(0, 8)
  try {
    const category = await db.productCategory.create({ data: { slug: stamp, name: stamp } })
    const at = new Date()
    const base = { active: true, approval: 'APPROVED', kind: 'PHYSICAL', price: 2500, priceMinor: 2500n, currency: 'IRT', stock: 5, updatedAt: at }
    const add = (name, data = {}) => db.product.create({ data: { ...base, ...data, name: stamp + ' ' + name, slug: stamp + '-' + name } })
    const priced = await add('in-stock')
    const missing = await add('out', { stock: 0 })
    const foreign = await add('currency', { currency: 'USD' })
    const hidden = await add('hidden', { access: 'MEMBERS' })
    const excluded = await add('excluded', { categoryId: category.id })
    const zero = await add('no-price', { price: 0, priceMinor: 0n })
    const settings = { torob: true, emalls: true, xml: false, includeOutOfStock: false, excludeCategories: [category.slug], titleSuffix: 'Test', emallsToken: testToken }
    const initial = await json(update, request({ settings }))
    const desired = await feedProducts(await getFeedSettings(), 1)
    assert.deepEqual(initial.preview.rows.map(row => [row.id, row.price, row.title]), desired.products.map(row => [row.id, row.price, row.title]))
    assert.deepEqual(initial.preview.rows.map(row => row.id), [priced.id])
    assert.equal(initial.eligible, 2)
    assert.deepEqual([initial.preview.inspected, initial.preview.candidates, initial.sample.length], [2, 2, 1])
    assert.equal(initial.preview.rows[0].price, 2500)
    assert.notEqual(initial.settings.emallsToken, testToken)
    assert.equal(initial.settings.hasEmallsToken, true)
    assert.equal(JSON.stringify(initial).includes(testToken), false)
    assert.equal(initial.skippedCurrency, 1)
    assert.equal((await torobFeed(request())).status, 200)
    for (const id of [missing.id, foreign.id, hidden.id, excluded.id, zero.id]) assert.equal(initial.preview.rows.some(row => row.id === id), false)
    await json(update, request({ settings: { ...settings, emallsToken: 'invalid' } }), 400)
    await json(update, request({ settings: { ...settings, emallsToken: ' ' } }), 200)
    assert.equal((await getFeedSettings()).emallsToken, testToken)
    await json(update, request({ settings: { ...settings, emallsToken: '-' } }, { origin: 'https://example.invalid' }), 403)
    assert.equal((await getFeedSettings()).emallsToken, testToken)
    await json(overview, request(undefined, { role: 'guest' }), 403)
    await db.product.createMany({ data: Array.from({ length: 105 }, (_, index) => ({
      ...base, updatedAt: new Date(+at + 5000), slug: stamp + '-bounded-' + index, name: stamp + ' Bounded',
    })) })
    const bounded = await json(overview)
    assert.deepEqual([bounded.preview.inspected, bounded.preview.candidates, bounded.preview.rows.length, bounded.sample.length], [100, 107, 100, 12])
    const ids = bounded.preview.rows.map(row => row.id)
    assert.deepEqual(ids, [...ids].sort((a, b) => b - a))
    assert.equal((await json(update, request({ settings: { ...settings, emallsToken: '-' } }))).settings.hasEmallsToken, false)
    console.log('Feed preview: saved stock, category, currency and access rules, canonical price, capped order, draft origin and token validation passed')
  } finally {
    await db.product.deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    await db.productCategory.deleteMany({ where: { slug: stamp } })
    if (previous) await db.setting.upsert({ where: { key }, create: { key, value: previous.value }, update: previous })
    else await db.setting.deleteMany({ where: { key } })
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
