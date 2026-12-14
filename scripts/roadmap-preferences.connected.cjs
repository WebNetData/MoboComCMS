const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const db = new PrismaClient()
let user = null
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/modules/identity/server/access': { requireUser: async () => user },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
})
const { PUT, shelfPreference } = load('src/modules/recommendations/server/shelf.ts')
const send = (kind, origin = 'http://localhost:3000') =>
  PUT(
    new NextRequest('http://localhost:3000/api/account/library/shelf', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ kind, userId: 0 }),
    }),
  )
async function run() {
  const { editorialPlan, editorialCalendar, suggestReplacement } = load(
    'src/modules/analytics/domain/editorial-plan.ts',
  )
  const now = new Date('2026-12-14T21:00:00Z')
  const rows = editorialPlan(
    [
      { value: 'عمومی', count: 4 },
      { value: 'موضوع', count: 3, match: { id: 4, count: 4 } },
      { value: 'دوم', count: 3, match: { id: 4, count: 2 } },
      { value: 'test\nBEGIN:VEVENT', count: 14 },
      { value: '123456', count: 33 },
    ],
    now,
    1,
  )
  assert.deepEqual(
    rows.map((x) => x.date),
    ['2026-12-16', '2026-12-17'],
  )
  assert.equal(rows[0].value, 'موضوع')
  assert.equal(editorialCalendar(rows, now).match(/BEGIN:VEVENT/g).length, 2)
  const pages = [{ path: '/blog/old-page', views: 30 }]
  assert.equal(suggestReplacement('/mag/old_page', pages), pages[0].path)
  assert.equal(suggestReplacement('/admin/old_page', pages), null)
  assert.equal(suggestReplacement('/mag/old_page', [...pages, { path: '/a/old-page', views: 3 }]), null)
  assert.equal((await send('view')).status, 401)
  user = await db.user.create({ data: { email: randomUUID() + '@example.invalid', passwordHash: '!' } })
  try {
    assert.equal((await send('favorite')).status, 403)
    await db.user.update({ where: { id: user.id }, data: { recommendationOptIn: true } })
    assert.equal((await send('listen')).status, 403)
    assert.equal((await send('view', 'https://unrelated.invalid')).status, 403)
    assert.equal((await send('bad-key')).status, 400)
    assert.equal((await send('favorite')).status, 200)
    assert.equal(await shelfPreference(user.id), 'favorite')
    assert.equal((await send('')).status, 200)
    assert.equal(await shelfPreference(user.id), '')
  } finally {
    await db.setting.deleteMany({ where: { key: 'recommendations.shelf.' + user.id } })
    await db.user.delete({ where: { id: user.id } })
  }
}
run()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
