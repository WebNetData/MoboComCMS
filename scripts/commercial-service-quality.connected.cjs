const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = `service-quality-${randomUUID()}`
const origin = 'http://localhost'
const staff = { id: -1, role: 'ADMIN', roleId: null }
const permits = new Set(['orders.manage', 'cms.products', 'reviews.moderate', 'settings.manage'])
const day = 86_400_000
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: (fn) => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, getModuleStates: async () => ({}), moduleGuard: async () => null },
  '@/modules/identity/server/access': { requirePerm: async (req, perm) => req.headers.has('x-fixture-staff') && permits.has(perm) ? staff : null },
})
const returns = load('src/modules/store/server/http/returns.ts')
const review = load('src/modules/reviews/server/http/routes.ts')
const inventory = load('src/modules/store/server/http/routes.ts')
const seo = load('src/modules/seo/server/http/admin.ts')
const { adminReturns } = load('src/modules/store/server/returns.ts')

const request = (path, params, authorized = true) => new NextRequest(`${origin}${path}?${new URLSearchParams(params)}`, { headers: authorized ? { 'x-fixture-staff': '1' } : {} })
async function get(route, path, filter) {
  const response = await route(request(path, filter))
  assert.equal(response.status, 200, await response.clone().text())
  return response.json()
}

async function run() {
  const user = await db.user.create({ data: { email: `${stamp}@example.invalid`, passwordHash: 'synthetic' } })
  staff.id = user.id
  const order = await db.order.create({ data: { userId: user.id, status: 'PAID', totalAmount: 1000, totalMinor: 1000n, currency: 'IRT' } })
  const now = new Date()
  const cutoff = new Date(+now - 2 * day)
  let insertedPages = false
  try {
    const makeReturn = (suffix, status, kind, createdAt) => db.returnRequest.create({
      data: { number: `${stamp}-${suffix}`.toUpperCase(), status, kind, createdAt, orderId: order.id, userId: user.id },
    })
    const old = await makeReturn('old', 'REQUESTED', 'RETURN', new Date(+cutoff - 1))
    const first = await makeReturn('first', 'REQUESTED', 'RETURN', cutoff)
    const second = await makeReturn('second', 'REQUESTED', 'RETURN', cutoff)
    await makeReturn('approved', 'APPROVED', 'RETURN', now)
    await makeReturn('cancel', 'REQUESTED', 'CANCEL', now)
    const recent = await adminReturns({ q: stamp, tab: 'all', kind: 'RETURN', age: 'recent', sort: 'oldest', page: Infinity }, now)
    assert.deepEqual(recent.rows.slice(0, 2).map(row => row.id), [first.id, second.id])
    assert.deepEqual(recent.counts, { open: 2, approved: 1, refunded: 0, closed: 0, all: 3 })
    assert.equal(recent.page, 1)
    const oldRows = await get(returns.GET_returns, '/api/admin/store/returns', { q: stamp, age: 'older', kind: 'RETURN' })
    assert.ok(oldRows.rows.some(row => row.id === old.id))
    assert.equal((await db.returnRequest.findUniqueOrThrow({ where: { id: first.id } })).status, 'REQUESTED')
    assert.equal((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status, 'PAID')
    console.log('Returns: kind, cutoff, stable sort, scoped status counts and page clamp verified')

    const makeReview = (itemId, itemType, rating, body, status = 'PENDING') => db.itemReview.create({
      data: { itemId, itemType, userId: user.id, rating, body, status, createdAt: now },
    })
    const oldest = await makeReview(1, 'game', 5, `${stamp} literal%_`)
    const newer = await makeReview(2, 'game', 5, `${stamp} literalab`)
    await makeReview(3, 'game', 3, `${stamp} different rating`)
    await makeReview(4, 'software', 5, `${stamp} approved`, 'APPROVED')
    await makeReview(5, 'game', 5, '', 'APPROVED')
    await makeReview(6, 'business', 5, `${stamp} private owner queue`)
    const queue = await get(review.GET_admin, '/api/admin/reviews', { kind: 'game', rating: 5, q: stamp.toUpperCase(), sort: 'oldest', page: '99999999999' })
    assert.deepEqual(queue.reviews.map(row => row.id), [oldest.id, newer.id])
    assert.deepEqual(queue.counts, { PENDING: 2, APPROVED: 0, REJECTED: 0, ALL: 2 })
    const literal = await get(review.GET_admin, '/api/admin/reviews', { q: `${stamp} literal%_` })
    assert.deepEqual(literal.reviews.map(row => row.id), [oldest.id])
    const digits = String(oldest.id).replace(/\d/g, (value) => '۰۱۲۳۴۵۶۷۸۹'[+value])
    assert.deepEqual((await get(review.GET_admin, '/api/admin/reviews', { q: digits })).reviews.map(row => row.id), [oldest.id])
    assert.equal((await get(review.GET_admin, '/api/admin/reviews', { kind: 'business', q: stamp })).total, 0)
    assert.equal((await get(review.GET_admin, '/api/admin/reviews', { status: 'ALL', q: stamp })).total, 4)
    console.log('Reviews: section, rating, literal text and ID, stable sort and status counts verified')

    const makeProduct = (suffix, data) => db.product.create({ data: {
      name: `${stamp}-${suffix}`, slug: `${stamp}-${suffix}`, kind: 'PHYSICAL', price: 1000, priceMinor: 1000n, currency: 'IRT', stock: 15, active: true, approval: 'APPROVED', ...data,
    } })
    const product = await makeProduct('low', { lowStockAt: 8 })
    const strict = await makeProduct('threshold', { lowStockAt: 1, stock: 2 })
    const unlimited = await makeProduct('unlimited', { stock: -1, active: false })
    const variant = await db.productVariant.create({ data: { productId: product.id, name: 'Synthetic BLUE color', sku: `${stamp}_blue%`, stock: 7 } })
    await db.productVariant.create({ data: { productId: strict.id, name: `${stamp} hidden variant`, sku: `${stamp}-hidden-v`, active: false, stock: 0 } })
    await db.inventoryReservation.createMany({ data: [
      { orderId: order.id, line: 0, productId: product.id, quantity: 2, expiresAt: now, status: 'HELD' },
      { orderId: order.id, line: 1, productId: product.id, variantId: variant.id, quantity: 3, expiresAt: now, status: 'HELD' },
      { orderId: order.id, line: 2, productId: product.id, variantId: variant.id, quantity: 9, expiresAt: now, status: 'RELEASED' },
    ] })
    const list = (filter) => get(inventory.GET_inventory, '/api/admin/store/inventory', { ...filter })
    const low = await list({ q: stamp, filter: 'low', productStatus: 'active' })
    assert.deepEqual(low.items.map(row => row.id), [product.id])
    assert.deepEqual([low.items[0].held, low.items[0].heldDirect, low.items[0].variants[0].held], [5, 2, 3])
    assert.ok((await list({ q: 'SYNTHETIC BLUE COLOR' })).items.some(row => row.id === product.id))
    assert.deepEqual((await list({ q: variant.sku })).items.map(row => row.id), [product.id])
    assert.equal((await list({ q: `${stamp} hidden variant` })).total, 0)
    assert.equal((await list({ q: stamp, filter: 'out' })).total, 0)
    assert.deepEqual((await list({ q: stamp, filter: 'unlimited', productStatus: 'inactive' })).items.map(row => row.id), [unlimited.id])
    console.log('Inventory: visible variant search, active selection, unlimited stock, custom threshold and per-line reservations verified')

    const previousPublicPages = await db.page.count({ where: { status: 'PUBLISHED' } })
    const coveredFixtures = 500 - previousPublicPages
    assert.ok(coveredFixtures > 50, 'disposable database leaves room for a multipage fixture')
    await db.page.createMany({ data: Array.from({ length: 501 }, (_, index) => ({
      slug: `${stamp}-${index}`, title: `گزارش تجاری ${stamp} ${index}`, status: 'PUBLISHED',
    })) })
    insertedPages = true
    await db.page.create({ data: { slug: `${stamp}-draft`, title: `گزارش تجاری ${stamp}`, status: 'DRAFT' } })
    const audit = async (filters) => (await get(seo.GET, '/api/admin/seo', { view: 'issues', ...filters })).audit
    const findings = await audit({ kind: 'page', severity: 'error', q: `گزارش تجاري ${stamp}` })
    assert.equal(findings.issueTotal, coveredFixtures)
    const pageCount = Math.ceil(coveredFixtures / 50)
    assert.equal(findings.issuePages, pageCount)
    assert.equal(findings.issues.length, 50)
    assert.ok(findings.limitedSections.includes('page'))
    assert.ok(findings.issues.every(issue => issue.kind === 'page' && issue.code === 'description-missing'))
    const last = await audit({ kind: 'page', severity: 'error', q: stamp, page: '9999' })
    assert.equal(last.issuePage, pageCount)
    assert.equal(last.issues.at(-1).path, `/p/${stamp}-${coveredFixtures - 1}`)
    assert.equal((await audit({ q: `/p/${stamp}-${coveredFixtures}`, severity: 'error' })).issueTotal, 0)
    assert.equal((await audit({ q: `/p/${stamp}-draft` })).issueTotal, 0)
    assert.equal((await audit({ q: stamp, severity: 'warning', kind: 'page', code: 'description-missing' })).issueTotal, 0)
    console.log('SEO: kind, severity, Persian title/path, pagination and coverage limit verified')

    const seoKey = 'seo.config.v1'
    const priorSeo = await db.setting.findUnique({ where: { key: seoKey } })
    try {
      const value = JSON.stringify({ verification: { google: '<meta name="google-site-verification" content="test-owner-token">', bing: '' } })
      await db.setting.upsert({ where: { key: seoKey }, create: { key: seoKey, value }, update: { value } })
      const checks = (await audit({})).checks
      const google = checks.find(check => check.id === 'google')
      assert.equal(google.ok, true)
      assert.match(google.fa, /کد تأیید.*در تنظیمات ثبت شده است/)
      assert.doesNotMatch(google.fa, /مالکیت.*تأیید شده/)
      assert.equal(checks.find(check => check.id === 'bing').ok, false)
    } finally {
      if (priorSeo) await db.setting.update({ where: { key: seoKey }, data: { value: priorSeo.value } })
      else await db.setting.deleteMany({ where: { key: seoKey } })
    }
    console.log('SEO: saved verification tags are reported separately from external ownership')

    for (const [route, path] of [[returns.GET_returns, '/api/admin/store/returns'], [inventory.GET_inventory, '/api/admin/store/inventory'], [review.GET_admin, '/api/admin/reviews'], [seo.GET, '/api/admin/seo']]) {
      const response = await route(request(path, {}, false))
      assert.ok([401, 403].includes(response.status), `${path}: ${response.status}`)
    }
    console.log('Canonical authorization passed on all four GETs')
  } finally {
    if (insertedPages) await db.page.deleteMany({ where: { slug: { startsWith: stamp } } })
    await db.inventoryReservation.deleteMany({ where: { orderId: order.id } })
    await db.order.delete({ where: { id: order.id } })
    await db.product.deleteMany({ where: { slug: { startsWith: stamp } } })
    await db.user.delete({ where: { id: user.id } })
  }
}
run().catch((error) => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
