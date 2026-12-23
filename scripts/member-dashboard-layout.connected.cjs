const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const testId = 'member-dashboard-layout-' + randomUUID()
const people = []
let allowed = true
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/platform/config/env': { authSecret: () => 'fixture-only' },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const id = req.headers.get('x-fixture-account')
    return id ? { uid: id, authAt: Date.now() } : null
  } },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: allowed }) },
})
const { GET, PUT } = load('src/app/api/my/dashboard-layout/route.ts')
const { GET_overview } = load('src/modules/account/server/http/routes.ts')
const { erasePersonalRows } = load('src/modules/identity/server/erasure/personal.ts')

async function member() {
  const { id } = await db.user.create({ data: {
    email: testId + people.length + '@example.invalid', passwordHash: 'fixture-only', role: 'CUSTOMER',
  } })
  people.push(id)
  return id
}

const base = 'http://localhost'
const request = (id, body, origin = base, path = '/api/my/dashboard-layout') => new NextRequest(base + path, {
  method: body ? 'PUT' : 'GET',
  headers: {
    host: 'localhost', ...(origin ? { origin } : {}), 'content-type': 'application/json',
    ...(id ? { 'x-fixture-account': String(id) } : {}),
  },
  ...(body ? { body: JSON.stringify(body) } : {}),
})

async function snapshot(id) {
  const response = await GET(request(id))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  return response.json()
}

async function main() {
  const user = await member(), other = await member()
  assert.equal((await GET(request(null))).status, 401)
  const defaults = await snapshot(user)
  assert.equal(defaults.revision, null)
  assert.equal(defaults.orders.classic.cards[0], 'activity')
  assert.equal(defaults.orders.command.main[0], 'metrics')
  const input = { memberId: user, revision: null, variant: 'classic', order: { main: ['metrics'], cards: ['inbox'] } }
  assert.equal((await PUT(request(user, input, ''))).status, 403)
  assert.equal((await PUT(request(user, input, 'https://fixture.invalid'))).status, 403)
  assert.equal((await PUT(request(other, input))).status, 409)
  assert.equal((await PUT(request(user, { ...input, variant: 'studio' }))).status, 400)
  assert.equal((await PUT(request(user, { ...input, order: { main: ['inbox'], cards: [] } }))).status, 400)
  assert.equal((await PUT(request(user, { ...input, order: { main: [], cards: ['orders', 'orders'] } }))).status, 400)
  assert.equal((await PUT(request(user, { ...input, order: { main: [], cards: ['unknown'] } }))).status, 400)
  assert.equal((await PUT(request(user, { ...input, padding: 'x'.repeat(1024) }))).status, 413)
  allowed = false
  assert.equal((await PUT(request(user, input))).status, 429)
  allowed = true
  const competing = await Promise.all([
    PUT(request(user, input)),
    PUT(request(user, { ...input, order: { main: ['metrics'], cards: ['favorites'] } })),
  ])
  assert.deepEqual(competing.map(response => response.status).sort(), [200, 409])
  const saved = await snapshot(user)
  assert.notEqual(saved.revision, null)
  assert.equal(saved.orders.classic.main[0], 'metrics')
  assert.ok(['favorites', 'inbox'].includes(saved.orders.classic.cards[0]))
  assert.deepEqual(saved.orders.command, defaults.orders.command)
  assert.deepEqual(await snapshot(other), { ...defaults, memberId: other })

  const overview = await GET_overview(request(user, null, base, '/api/my/overview?memberId=' + other))
  assert.equal(overview.status, 200)
  assert.equal(overview.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual((await overview.json()).dashboardLayout, saved)

  const command = await PUT(request(user, {
    memberId: user, revision: saved.revision, variant: 'command',
    order: { main: ['shortcuts'], cards: ['inbox'] },
  }))
  assert.equal(command.status, 200)
  const result = await command.json()
  assert.deepEqual(result.orders.classic, saved.orders.classic)
  assert.deepEqual(result.orders.command.cards, ['inbox', 'activity'])
  assert.equal((await PUT(request(user, { ...input, revision: saved.revision }))).status, 409)
  const reset = await PUT(request(user, { ...input, revision: result.revision, order: { main: [], cards: [] } }))
  assert.equal(reset.status, 200)
  assert.deepEqual((await reset.json()).orders, { ...result.orders, classic: defaults.orders.classic })

  await db.$transaction(tx => erasePersonalRows(tx, user))
  assert.deepEqual(await snapshot(user), defaults)
  await db.user.update({ where: { id: user }, data: { status: 'BANNED' } })
  assert.equal((await GET(request(user))).status, 401)
  assert.equal((await PUT(request(user, input))).status, 401)
  console.log('Member dashboard layout: private overview, owner scope, invalid input, concurrent revisions, independent themes, reset, erasure and revoked access passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.userProfile.deleteMany({ where: { userId: { in: people } } })
    await db.user.deleteMany({ where: { id: { in: people } } })
  } finally { await db.$disconnect() }
})
