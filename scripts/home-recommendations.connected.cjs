const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const real = new PrismaClient()
const nonce = 'home-recommendations-' + randomUUID()
const userIds = [], gameIds = []
const base = 'http://localhost'
let reads = 0, pause = false, allowed = true, holdProvider

const db = new Proxy(real, {
  get(target, key) {
    if (key === 'setting') return new Proxy(target.setting, {
      get(model, name) {
        if (name === 'findUnique') return input => input.where.key === 'personalRecommendationsEnabled'
          ? Promise.resolve(pause ? { value: 'false' } : null)
          : model.findUnique(input)
        return model[name]
      },
    })
    if (key === 'itemFavorite') return new Proxy(target.itemFavorite, {
      get(model, name) {
        if (name === 'findMany') return input => { reads++; return model.findMany(input) }
        return model[name]
      },
    })
    const value = target[key]
    return typeof value === 'function' ? value.bind(target) : value
  },
})

const load = source({
  '@/platform/database/prisma': { db },
  '@/platform/config/env': { authSecret: () => 'fixture-only' },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: allowed }) },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-fixture-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
  '@/modules/recommendations/server/providers': {
    recommendationProvider: () => ({ id: 'fixture', async suggest() {
      if (holdProvider) await holdProvider()
      return gameIds.slice(1).map(id => ({ item: { type: 'game', id }, score: 1, reason: nonce }))
    } }),
  },
})
const { GET } = load('src/app/api/account/recommendations/home/route.ts')
const { PATCH } = load('src/modules/identity/server/http/profile/route.ts')
const { personalRecommendations } = load('src/modules/recommendations/server/personal.ts')

function request(id, body, origin = base, query = '') {
  return new NextRequest(base + (body ? '/api/profile' : '/api/account/recommendations/home') + query, {
    method: body ? 'PATCH' : 'GET',
    headers: {
      'content-type': 'application/json', ...(origin ? { origin } : {}),
      ...(id ? { 'x-fixture-account': String(id) } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}

async function home(id, query) {
  const response = await GET(request(id, null, base, query))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  return response.json()
}

async function main() {
  for (const suffix of ['owner', 'other']) {
    const user = await real.user.create({ data: { email: nonce + suffix + '@example.invalid', passwordHash: 'fixture' } })
    userIds.push(user.id)
  }
  const [owner, other] = userIds
  for (const [suffix, extra] of [
    ['seed', {}], ['candidate', {}], ['draft', { status: 'DRAFT' }], ['restricted', { audienceGroups: 'staff' }],
  ]) {
    const game = await real.gameTitle.create({ data: {
      slug: nonce + suffix, title: nonce + suffix, status: 'PUBLISHED',
      publishedAt: new Date(Date.now() - 60_000), ...extra,
    } })
    gameIds.push(game.id)
  }
  await real.itemFavorite.create({ data: { userId: owner, itemType: 'game', itemId: gameIds[0] } })
  assert.equal((await GET(request(null))).status, 401)
  assert.deepEqual(await home(owner), { memberId: owner, items: [] })
  assert.equal(reads, 0)
  const enableHome = { recommendationHomeOptIn: true, memberId: owner }
  assert.equal((await PATCH(request(owner, enableHome))).status, 409)
  assert.equal((await PATCH(request(owner, enableHome, ''))).status, 403)
  assert.equal((await PATCH(request(owner, enableHome, 'https://fixture.invalid'))).status, 403)
  assert.equal((await PATCH(request(owner, { recommendationHomeOptIn: 1 }))).status, 400)
  assert.equal((await PATCH(request(owner, { recommendationOptIn: true }))).status, 200)
  assert.deepEqual(await home(owner), { memberId: owner, items: [] })
  assert.equal(reads, 0, 'Library consent alone never reads history from the homepage')
  assert.equal((await personalRecommendations(owner)).items.length, 1)
  assert.equal((await PATCH(request(owner, { ...enableHome, memberId: other }))).status, 409)
  assert.equal((await PATCH(request(owner, enableHome))).status, 200)
  const result = await home(owner)
  assert.equal(result.memberId, owner)
  assert.deepEqual(result.items.map(item => item.id), [gameIds[1]])
  assert.deepEqual(Object.keys(result.items[0]).sort(), ['id', 'title', 'titleEn', 'type', 'url'])
  assert.deepEqual(await home(other, '?memberId=' + owner), { memberId: other, items: [] })
  const beforePause = reads
  pause = true
  assert.deepEqual(await home(owner), { memberId: owner, items: [] })
  assert.equal(reads, beforePause)
  pause = false
  allowed = false
  assert.equal((await GET(request(owner))).status, 429)
  assert.equal(reads, beforePause)
  allowed = true

  let start, resume
  const started = new Promise(resolve => { start = resolve })
  const held = new Promise(resolve => { resume = resolve })
  holdProvider = () => { start(); return held }
  const pending = home(owner)
  try {
    await Promise.race([started, pending.then(() => { throw new Error('Provider did not reach fixture barrier') })])
    const revoked = await PATCH(request(owner, { recommendationOptIn: false }))
    assert.equal(revoked.status, 200)
    assert.equal((await revoked.json()).recommendationHomeOptIn, false)
  } finally {
    resume()
    holdProvider = null
  }
  assert.deepEqual(await pending, { memberId: owner, items: [] })
  assert.equal((await PATCH(request(owner, { recommendationOptIn: true }))).status, 200)
  assert.deepEqual(await home(owner), { memberId: owner, items: [] })
  await real.user.update({ where: { id: owner }, data: { status: 'BANNED' } })
  assert.equal((await GET(request(owner))).status, 401)
  console.log('Home recommendations: separate consent, no activity reads before consent, private owner isolation, public cards, admin pause and mid-read revocation passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await real.itemFavorite.deleteMany({ where: { userId: { in: userIds } } })
    await real.gameTitle.deleteMany({ where: { id: { in: gameIds } } })
    await real.user.deleteMany({ where: { id: { in: userIds } } })
  } finally {
    await real.$disconnect()
  }
})
