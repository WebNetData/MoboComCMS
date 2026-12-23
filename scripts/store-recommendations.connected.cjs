const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const tag = 'store-rec-' + randomUUID()
let closed = false, storeOn = true, reviewsOn = true, paused = false, permitted = true
const load = source({
  '@/platform/database/prisma': { db },
  '@/platform/config/env': { authSecret: () => 'fixture-only' },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-fixture-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: permitted }) },
  '@/extensions/server/modules': { isModuleEnabled: async key => key !== 'reviews' || reviewsOn },
  '@/modules/catalog/server/storefront': { isStoreEnabled: async () => storeOn },
  '@/modules/marketplace/server/marketplace': { marketplaceEnabled: async () => false },
  '@/modules/site/server/maintenance': { closedSectionPlugins: async () => new Set(closed ? ['store'] : []) },
  '@/modules/store/server/catalog': { getStoreSettings: async () => ({ ordersPaused: paused }) },
})
const { GET } = load('src/app/api/account/recommendations/store/route.ts')
const profile = load('src/modules/identity/server/http/profile/route.ts')

const base = 'http://localhost'
const headersFor = id => id ? { 'x-fixture-account': String(id) } : {}
const request = id => GET(new NextRequest(base + '/api/account/recommendations/store?memberId=1', { headers: headersFor(id) }))
const patch = (id, body, origin = base) => profile.PATCH(new NextRequest(base + '/api/profile', {
  method: 'PATCH', headers: { ...headersFor(id), ...(origin ? { origin } : {}), 'content-type': 'application/json' },
  body: JSON.stringify(body),
}))

async function main() {
  const [member, other] = await Promise.all(['member', 'other'].map(name => db.user.create({
    data: { email: `${tag}-${name}@example.invalid`, name, passwordHash: 'fixture-only', recommendationOptIn: true },
  })))
  const [saved, seen, outside] = await Promise.all(['saved', 'seen', 'outside'].map(name => db.productCategory.create({ data: { name, slug: tag + '-' + name } })))
  const make = (key, categoryId, extra = {}) => db.product.create({ data: {
    slug: tag + '-' + key, name: key, active: true, approval: 'APPROVED', categoryId, kind: 'PHYSICAL', stock: 5, ...extra,
  } })
  const favorite = await make('saved-source', saved.id)
  const visited = await make('view-source', seen.id)
  const different = await make('other-source', outside.id)
  const first = await make('saved-match', null, { extraCategories: { create: { categoryId: saved.id } } })
  const second = await make('seen-match', seen.id)
  const unrelated = await make('other-match', outside.id)
  await make('hidden', saved.id, { active: false })
  await make('pending', seen.id, { approval: 'PENDING' })
  await make('restricted', saved.id, { audienceGroups: '[123]' })
  await make('empty', saved.id, { stock: 0 })
  await make('wrong-kind', saved.id, { kind: 'VIRTUAL' })
  await make('no-files', seen.id, { kind: 'PHYSICAL', digitalMode: 'FILES' })
  await db.itemFavorite.create({ data: { userId: member.id, itemType: 'product', itemId: favorite.id } })
  await db.userRecentView.createMany({ data: [
    { userId: member.id, itemType: 'product', itemId: visited.id },
    { userId: other.id, itemType: 'product', itemId: different.id },
  ] })

  async function read(id) {
    const response = await request(id)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    const data = await response.json()
    assert.equal(data.memberId, id)
    return data.items.map(item => item.id)
  }

  assert.equal((await request(null)).status, 401)
  assert.deepEqual(await read(member.id), [])
  assert.equal((await patch(member.id, { memberId: other.id, recommendationStoreOptIn: true })).status, 409)
  assert.equal((await patch(member.id, { memberId: member.id, recommendationStoreOptIn: true }, null)).status, 403)
  assert.equal((await patch(member.id, { memberId: member.id, recommendationStoreOptIn: true }, 'https://foreign.invalid')).status, 403)
  const optedIn = await patch(member.id, { memberId: member.id, recommendationStoreOptIn: true })
  assert.equal(optedIn.status, 200)
  assert.equal((await optedIn.json()).recommendationStoreOptIn, true)
  assert.deepEqual(await read(member.id), [first.id, second.id])
  assert.deepEqual(await read(other.id), [])
  await db.user.update({ where: { id: other.id }, data: { recommendationStoreOptIn: true } })
  assert.deepEqual(await read(other.id), [unrelated.id])
  reviewsOn = false
  assert.deepEqual(await read(member.id), [second.id])
  reviewsOn = true
  closed = true
  assert.deepEqual(await read(member.id), [])
  closed = false
  paused = true
  assert.deepEqual(await read(member.id), [])
  paused = false
  storeOn = false
  assert.deepEqual(await read(member.id), [])
  storeOn = true
  permitted = false
  assert.equal((await request(member.id)).status, 429)
  permitted = true
  assert.equal((await patch(member.id, { memberId: member.id, recommendationStoreOptIn: false })).status, 200)
  assert.deepEqual(await read(member.id), [])
  assert.equal(await db.itemFavorite.count({ where: { userId: member.id } }), 1)
  assert.equal(await db.userRecentView.count({ where: { userId: member.id } }), 1)
  console.log('PostgreSQL store recommendations: dedicated consent, exact account, ranked private signals, public and available products, private cache, pause, revocation and retained activity passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.product.deleteMany({ where: { slug: { startsWith: tag } } })
    await db.productCategory.deleteMany({ where: { slug: { startsWith: tag } } })
    await db.user.deleteMany({ where: { email: { startsWith: tag } } })
  } finally { await db.$disconnect() }
})
