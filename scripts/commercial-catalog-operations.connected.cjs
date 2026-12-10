const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = `catalog-ops-${randomUUID()}`
const origin = 'http://localhost'
const staff = { id: -1, role: 'ADMIN', roleId: null }
let storeEnabled = true
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: (fn) => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  '@/extensions/server/modules': {
    isModuleEnabled: async () => true,
    moduleGuard: async (id) => id === 'store' && !storeEnabled ? new Response(null, { status: 404 }) : null,
  },
  '@/modules/identity/server/access': {
    requirePerm: async (req, perm) => req.headers.get('x-fixture-staff') === 'full' && ['cms.products', 'settings.manage'].includes(perm) ? staff : null,
    getRawToken: async (req) => req.headers.has('x-fixture-staff') ? { uid: req.headers.get('x-fixture-staff') === 'full' ? staff.id : -2 } : null,
    resolveCurrentUser: async (id) => id === staff.id ? staff : { id: -2, role: 'ADMIN', roleId: 7, permissions: ['system.status'] },
    adminNeedsTwoFactor: async () => false,
  },
})
const purchases = load('src/modules/store/server/http/purchases.ts')
const store = load('src/modules/store/server/http/routes.ts')
const newsletter = load('src/modules/mail/server/http/newsletter.ts')
const media = load('src/modules/media/server/library/http.ts')
const { listPurchases } = load('src/modules/catalog/server/purchasing.ts')
const day = 86_400_000
const request = (path, params, role = 'full') => new NextRequest(`${origin}${path}?${new URLSearchParams(params)}`, { headers: role ? { 'x-fixture-staff': role } : {} })
const routes = [
  [purchases.GET_purchases, '/api/admin/store/purchases'],
  [store.GET_brands, '/api/admin/store/brands'],
  [newsletter.GET_admin, '/api/admin/newsletter'],
  [media.GET, '/api/admin/media/library'],
]

async function get([route, path], query = {}) {
  const response = await route(request(path, query))
  assert.equal(response.status, 200, await response.clone().text())
  return response.json()
}

async function main() {
  const user = await db.user.create({ data: { email: `${stamp}@example.invalid`, passwordHash: 'synthetic', role: 'ADMIN' } })
  staff.id = user.id
  const now = new Date()
  const [firstLocation, secondLocation] = await Promise.all([
    db.stockLocation.create({ data: { name: `${stamp}-main` } }),
    db.stockLocation.create({ data: { name: `${stamp}-other`, active: false } }),
  ])
  try {
    const makePurchase = (suffix, status, expectedAt, location = firstLocation) => db.stockPurchase.create({ data: {
      number: `${stamp}-${suffix}`, supplier: `${stamp} Supplier%_ شعبهٔ ۲`, status, expectedAt, locationId: location.id,
      requestId: randomUUID(), fingerprint: stamp, currency: 'IRT', totalCostMinor: 4200n,
    } })
    const overdue = await makePurchase('overdue', 'PARTIAL', new Date(+now - 1))
    const today = await makePurchase('now', 'OPEN', now)
    const week = await makePurchase('last-week-instant', 'OPEN', new Date(+now + 7 * day - 1))
    await makePurchase('next-week', 'OPEN', new Date(+now + 7 * day))
    const missing = await makePurchase('missing', 'OPEN', null)
    await makePurchase('received', 'RECEIVED', new Date(+now - day))
    await makePurchase('other', 'PARTIAL', new Date(+now - day), secondLocation)
    const queue = await listPurchases(900, { q: stamp, due: 'overdue', status: 'PARTIAL', location: firstLocation.id }, now)
    assert.deepEqual(queue.purchases.map(row => row.id), [overdue.id])
    assert.deepEqual([queue.total, queue.page, queue.pages], [1, 1, 1])
    assert.deepEqual((await listPurchases(1, { q: stamp, due: 'week' }, now)).purchases.map(row => row.id), [week.id, today.id])
    assert.deepEqual((await get(routes[0], { q: 'supplier%_', location: firstLocation.id, due: 'missing' })).purchases.map(row => row.id), [missing.id])
    assert.deepEqual((await get(routes[0], { q: 'شعبهٔ ۲', location: firstLocation.id, due: 'missing' })).purchases.map(row => row.id), [missing.id])
    assert.equal((await get(routes[0], { q: stamp, due: 'overdue', status: 'RECEIVED' })).total, 0)
    assert.equal((await get(routes[0], { purchase: overdue.id })).purchase.totalCostMinor, '4200')
    assert.equal((await db.stockPurchase.findUniqueOrThrow({ where: { id: overdue.id } })).status, 'PARTIAL')
    console.log('Purchasing: literal search, state, location, deadline boundaries, pages and old detail verified')

    const used = await db.productBrand.create({ data: { name: `${stamp} Beta`, nameEn: 'Literal%_ Brand', slug: `${stamp}-beta`, featured: true } })
    const unused = await db.productBrand.create({ data: { name: `${stamp} Alpha`, slug: `${stamp}-alpha`, featured: true } })
    await db.productBrand.create({ data: { name: `${stamp} Gamma`, slug: `${stamp}-gamma` } })
    await db.product.create({ data: { name: stamp, slug: stamp, price: 1000, priceMinor: 1000n, brandId: used.id } })
    const brandQueue = await get(routes[1], { q: stamp.toUpperCase(), featured: 'yes', usage: 'used', page: '99999999' })
    assert.deepEqual(brandQueue.brands.map(row => [row.id, row.products]), [[used.id, 1]])
    assert.deepEqual([brandQueue.total, brandQueue.page], [1, 1])
    assert.deepEqual((await get(routes[1], { q: 'literal%_' })).brands.map(row => row.id), [used.id])
    assert.deepEqual((await get(routes[1], { q: stamp, usage: 'unused', featured: 'yes' })).brands.map(row => row.id), [unused.id])
    assert.equal((await get(routes[1], { q: stamp, sort: 'name' })).brands[0].id, unused.id)
    assert.equal((await get(routes[1], { q: stamp, sort: 'products' })).brands[0].id, used.id)
    assert.deepEqual(Object.keys(await get(routes[1])), ['brands'])
    console.log('Brands: name, slug, featured, usage, order, clamping and old list verified')

    await db.newsletterCampaign.createMany({ data: Array.from({ length: 28 }, (_, index) => ({
      subject: `${stamp}-${index}`, preheader: 'Fixture %_ preheader', html: '<p>Private draft body</p>',
      audience: 'customers', status: 'SENT', sent: 10, failed: 1, opens: 4, clicks: 2,
    })) })
    await db.newsletterCampaign.create({ data: { subject: `${stamp}-draft`, preheader: 'Fixture AB preheader', status: 'DRAFT' } })
    const sent = { view: 'campaign-queue', q: stamp, status: 'SENT', audience: 'customers' }
    const first = await get(routes[2], sent)
    const last = await get(routes[2], { ...sent, page: '2000' })
    assert.equal(first.campaigns.length, 25)
    assert.equal(last.campaigns.length, 3)
    assert.equal(last.page, 2)
    assert.deepEqual(last.summary, { total: 28, sent: 280, failed: 28, opens: 112, clicks: 56, active: false })
    assert.deepEqual(first.summary, last.summary)
    assert.equal((await get(routes[2], { ...sent, page: '-2' })).page, 1)
    assert.ok(first.campaigns.every(row => !Object.hasOwn(row, 'html')))
    assert.equal((await get(routes[2], { view: 'campaign-queue', q: 'fixture %_' })).summary.total, 28)
    assert.equal((await get(routes[2], { view: 'campaign-queue', q: stamp, audience: 'subscribers' })).summary.total, 1)
    const id = first.campaigns[0].id
    const digits = String(id).replace(/\d/g, (value) => '۰۱۲۳۴۵۶۷۸۹'[+value])
    assert.deepEqual((await get(routes[2], { view: 'campaign-queue', q: '#' + digits })).campaigns.map(row => row.id), [id])
    assert.ok((await get(routes[2], { view: 'campaigns' })).settings)
    console.log('Newsletter: filters, literal search, deterministic pages, complete aggregate and legacy settings verified')

    const tag = `${stamp}%_`
    const makeAsset = (suffix, partial = {}) => db.mediaAsset.create({ data: {
      storage: 'covers', key: `${stamp}-${suffix}.png`, name: `${stamp} ${suffix}`, kind: 'image', mime: 'image/png',
      createdById: user.id, tags: JSON.stringify([tag]), bytes: 42n, ...partial,
    } })
    const large = await makeAsset('Literal%_', { tags: JSON.stringify(['leading', tag, 'trailing']), bytes: 100n })
    const small = await makeAsset('LiteralAB', { alt: 'Already marked', bytes: 20n })
    const second = await makeAsset('exact second', { tags: JSON.stringify(['leading', tag]), bytes: 50n })
    await makeAsset('similar tag only', { tags: JSON.stringify([`${stamp}AB`]) })
    await makeAsset('longer tag only', { tags: JSON.stringify([`longer ${tag}`]) })
    await makeAsset('archived', { archivedAt: now })
    const exact = await get(routes[3], { q: stamp, tag, sort: 'largest', page: '9999' })
    assert.deepEqual(exact.items.map(row => row.id), [large.id, second.id, small.id])
    assert.deepEqual([exact.total, exact.page], [3, 1])
    assert.deepEqual((await get(routes[3], { q: stamp, tag, alt: 'missing', sort: 'smallest' })).items.map(row => row.id), [second.id, large.id])
    assert.deepEqual((await get(routes[3], { q: 'LITERAL%_' })).items.map(row => row.id), [large.id])
    assert.equal((await get(routes[3], { q: stamp, tag, trash: '1' })).total, 1)
    console.log('Media: literal query, exact JSON tags, image metadata, byte ordering, pages and archive scope verified')

    for (const [route, path] of routes) {
      for (const role of ['', 'limited']) assert.equal((await route(request(path, {}, role))).status, 403, path)
    }
    storeEnabled = false
    for (const [route, path] of routes.slice(0, 2)) assert.equal((await route(request(path, {}))).status, 404, path)
    console.log('Permission and module-off boundaries verified')
  } finally {
    await db.mediaAsset.deleteMany({ where: { key: { startsWith: stamp } } })
    await db.newsletterCampaign.deleteMany({ where: { subject: { startsWith: stamp } } })
    await db.product.deleteMany({ where: { slug: stamp } })
    await db.productBrand.deleteMany({ where: { slug: { startsWith: stamp } } })
    await db.stockPurchase.deleteMany({ where: { number: { startsWith: stamp } } })
    await db.stockLocation.deleteMany({ where: { id: { in: [firstLocation.id, secondLocation.id] } } })
    await db.user.delete({ where: { id: user.id } })
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
