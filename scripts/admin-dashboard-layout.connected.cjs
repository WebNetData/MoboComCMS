const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'dashboard-layout-' + randomUUID()
const accounts = []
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
const { GET, PUT } = load('src/app/api/admin/dashboard-layout/route.ts')
const { adminWidgetLayoutKey } = load('src/modules/account/domain/admin-widget-layout.ts')

async function member(role) {
  const { id } = await db.user.create({ data: { email: stamp + accounts.length + '@example.invalid', passwordHash: 'fixture-only', role } })
  accounts.push(id)
  return id
}
const request = (id, body, origin = 'http://localhost') => new NextRequest('http://localhost/api/admin/dashboard-layout', {
  method: body ? 'PUT' : 'GET',
  headers: { host: 'localhost', ...(origin ? { origin } : {}), 'content-type': 'application/json', ...(id ? { 'x-fixture-account': String(id) } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
})
const snapshot = async id => {
  const response = await GET(request(id))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  return response.json()
}

async function main() {
  const [admin, other, ordinary] = [await member('ADMIN'), await member('ADMIN'), await member('USER')]
  const input = { memberId: admin, revision: null, order: ['orders', 'areas'] }
  assert.equal((await GET(request(0))).status, 403)
  assert.equal((await PUT(request(ordinary, { ...input, memberId: ordinary }))).status, 403)
  assert.equal((await PUT(request(admin, input, ''))).status, 403)
  assert.equal((await PUT(request(admin, input, 'https://fixture.invalid'))).status, 403)
  assert.equal((await PUT(request(admin, { ...input, order: ['areas', 'areas'] }))).status, 400)
  assert.equal((await PUT(request(admin, { ...input, order: ['foreign'] }))).status, 400)
  assert.equal((await PUT(request(other, input))).status, 409)
  allowed = false
  assert.equal((await PUT(request(admin, input))).status, 429)
  allowed = true
  const first = await snapshot(admin)
  assert.equal(first.revision, null)
  const race = await Promise.all([PUT(request(admin, input)), PUT(request(admin, { ...input, order: ['areas'] }))])
  assert.deepEqual(race.map(response => response.status).sort(), [200, 409])
  const changed = await snapshot(admin)
  assert.deepEqual([...changed.order].sort(), [...first.order].sort())
  assert.equal(changed.memberId, admin)
  assert.notEqual(changed.revision, null)
  assert.deepEqual(await snapshot(other), { ...first, memberId: other })
  const reset = await PUT(request(admin, { ...input, order: [], revision: changed.revision }))
  assert.equal(reset.status, 200)
  assert.deepEqual((await reset.json()).order, first.order)
  assert.equal((await PUT(request(admin, { ...input, revision: changed.revision }))).status, 409)
  await db.user.update({ where: { id: admin }, data: { status: 'BANNED' } })
  assert.equal((await GET(request(admin))).status, 403)
  console.log('Admin layouts: existing staff guard, owner scope, invalid input, compare-and-set race, reset and private cache passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.setting.deleteMany({ where: { key: { in: accounts.map(adminWidgetLayoutKey) } } })
    await db.user.deleteMany({ where: { id: { in: accounts } } })
  } finally {
    await db.$disconnect()
  }
})
