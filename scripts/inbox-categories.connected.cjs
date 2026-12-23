const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = randomUUID()
const base = 'http://localhost'
const load = source({
  '@/platform/database/prisma': { db },
  '@/platform/config/env': { authSecret: () => 'fixture-only' },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-fixture-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
})
const { GET, PATCH } = load('src/app/api/inbox/route.ts')

function read(user, query = '') {
  return GET(new NextRequest(base + '/api/inbox' + query, {
    headers: user ? { 'x-fixture-account': String(user.id) } : {},
  }))
}

function mark(user, body, origin = base) {
  return PATCH(new NextRequest(base + '/api/inbox', {
    method: 'PATCH',
    headers: { 'x-fixture-account': String(user.id), 'content-type': 'application/json', ...(origin ? { origin } : {}) },
    body: JSON.stringify(body),
  }))
}

async function decoded(response) {
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  return response.json()
}

function notice(user, kind, extra = {}) {
  return db.userNotification.create({
    data: { userId: user.id, kind, titleFa: kind, titleEn: kind, href: '/dashboard', dedupeKey: randomUUID(), ...extra },
  })
}

async function main() {
  const [member, other] = await Promise.all(['member', 'other'].map(name => db.user.create({
    data: { email: `inbox-${stamp}-${name}@example.invalid`, name, passwordHash: 'fixture-only' },
  })))
  const orders = []
  for (let index = 0; index < 32; index++) {
    orders.push(await notice(member, 'ORDER_STATUS'))
    await notice(member, 'FOLLOWED_UPDATE')
  }
  const ticket = await notice(member, 'TICKET_REPLY')
  const unknown = await notice(member, 'ORDERXUNKNOWN')
  const otherOrder = await notice(other, 'ORDER_STATUS')
  const expired = await notice(member, 'ORDER_LATE', { expiresAt: new Date(0) })
  const feedback = await notice(member, 'STORE_DELIVERY_FEEDBACK', { createdAt: new Date(0) })
  await db.user.update({ where: { id: member.id }, data: { marketingOptIn: true, marketingConsentAt: new Date() } })

  assert.equal((await read(null, '?category=purchases')).status, 401)
  assert.equal((await read(member, '?category=__proto__')).status, 400)
  assert.equal((await read(member, '?before=2147483648')).status, 400)
  const first = await decoded(await read(member, '?category=purchases&unread=1'))
  assert.equal(first.categoryUnread, 32)
  assert.equal(first.unread, 66)
  assert.deepEqual(first.notifications.map(row => row.id), orders.slice(2).reverse().map(row => row.id))
  const pageTwo = await decoded(await read(member, `?category=purchases&unread=1&before=${first.nextCursor}`))
  assert.equal(pageTwo.nextCursor, null)
  assert.deepEqual(pageTwo.notifications.map(row => row.id), [orders[1].id, orders[0].id])
  assert.deepEqual((await decoded(await read(other, '?category=purchases'))).notifications.map(row => row.id), [otherOrder.id])
  assert.equal((await decoded(await read(member))).notifications.some(row => row.id === unknown.id), true)

  assert.equal((await mark(member, { all: true, category: 'purchases' }, 'https://foreign.invalid')).status, 403)
  assert.equal((await mark(member, { all: true, category: 'purchases' }, null)).status, 403)
  assert.equal((await mark(member, { all: true, category: 'constructor' })).status, 400)
  const wrongCategory = await decoded(await mark(member, { id: ticket.id, category: 'purchases' }))
  assert.equal(wrongCategory.categoryUnread, 32)
  const one = await decoded(await mark(member, { id: orders[0].id, category: 'purchases' }))
  assert.equal(one.categoryUnread, 31)
  const bulk = await decoded(await mark(member, { all: true, category: 'purchases' }))
  assert.equal(bulk.unread, 34)
  assert.equal(bulk.categoryUnread, 0)
  const unaffected = await db.userNotification.findMany({
    where: { id: { in: [ticket.id, unknown.id, otherOrder.id, expired.id, feedback.id] } },
  })
  assert.equal(unaffected.filter(row => row.readAt === null).length, 5)
  assert.equal((await decoded(await read(member, '?category=purchases&unread=1'))).notifications.length, 0)
  assert.equal((await decoded(await read(member, '?category=support'))).notifications[0].id, ticket.id)
  assert.equal((await decoded(await read(member, '?category=content'))).categoryUnread, 32)
  assert.deepEqual(await decoded(await read(member, '?countOnly=1')), { unread: 34 })
  assert.equal((await decoded(await mark(member, { all: true }))).unread, 0)
  console.log('PostgreSQL inbox categories: query-before-pagination, global and category counts, scoped read updates, cross-account isolation, consent, expiration, literal prefixes and legacy unfiltered calls passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try { await db.user.deleteMany({ where: { email: { startsWith: 'inbox-' + stamp + '-' } } }) }
  finally { await db.$disconnect() }
})
