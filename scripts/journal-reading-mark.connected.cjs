const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const loadSource = require('./connected-source-loader.cjs')

const db = new PrismaClient({ log: [{ emit: 'event', level: 'query' }] })
let sqlCount = 0
db.$on('query', () => { sqlCount++ })
const seed = `owned-reading-${randomUUID()}`
const users = []
let postId
let active = null
let enabled = true
let accessible = true
let restricted = false
let closed = false

const load = loadSource({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': { isModuleEnabled: async () => enabled },
  '@/modules/identity/server/access': { requireUser: async () => active },
  '@/modules/account/server/section-access': { userOpensSection: async () => accessible },
  '@/modules/account/server/maintenance-access': { sectionClosedFor: async () => closed },
  '@/modules/membership/server/rules': { hasRule: async () => restricted, postsWithRules: async ids => new Set(restricted ? ids : []) },
  '@/modules/paywall/server/paywall': { isPaid: async () => false, directlyPricedIds: async () => new Set() },
})

async function batchShelf(userId) {
  // Roll back the synthetic prices, rules, marks and categories as a single fixture.
  const rollback = new Error('rollback shelf')
  await assert.rejects(db.$transaction(async tx => {
    const source = loadSource({
      '@/platform/database/prisma': { db: tx },
      '@/extensions/server/modules': { isModuleEnabled: async () => true },
      '@/modules/account/server/section-access': { userOpensSection: async () => true },
      '@/modules/account/server/maintenance-access': { sectionClosedFor: async () => false },
      react: { ...require('react'), cache: fn => fn },
    })
    const { readingMarkShelf } = source('src/modules/journal/server/reading-marks.ts')
    const root = await tx.postCategory.create({ data: { name: seed, slug: seed } })
    const child = await tx.postCategory.create({ data: { name: seed, slug: seed + '-child', parentId: root.id } })
    const ids = []
    const now = Date.now()
    for (let i = 0; i < 12; i++) {
      const row = await tx.post.create({ data: { slug: seed + '-' + i, title: seed, content: 'body', categoryId: i === 2 ? child.id : null } })
      ids.push(row.id)
      await tx.journalReadingMark.create({ data: { userId, postId: row.id, edition: 'fa', percent: 40, postUpdatedAt: row.updatedAt, updatedAt: new Date(now - i * 1000) } })
    }
    await tx.paidItem.create({ data: { ownerType: 'post', ownerId: ids[0], priceMinor: 1000n, active: true } })
    await tx.membershipRule.createMany({ data: [{ ownerType: 'post', ownerId: ids[1] }, { ownerType: 'cat:post', ownerId: root.id }] })
    sqlCount = 0
    const visible = await readingMarkShelf(userId, 'fa')
    assert.deepEqual(visible.map(row => row.id), ids.slice(3, 7))
    assert.ok(sqlCount > 0 && sqlCount <= 7, 'shelf queries: ' + sqlCount)
    console.log('12 marks, paid + direct + inherited exclusions:', sqlCount, 'SQL statements')
    await tx.journalReadingMark.deleteMany({ where: { userId, postId: { in: ids.slice(0, 11) } } })
    sqlCount = 0
    assert.deepEqual((await readingMarkShelf(userId, 'fa')).map(row => row.id), ids.slice(11))
    assert.ok(sqlCount > 0 && sqlCount <= 7)
    console.log('1 mark:', sqlCount, 'SQL statements')
    throw rollback
  }, { timeout: 30000 }), error => error === rollback)
}

async function main() {
  for (const label of ['owner', 'other']) {
    users.push(await db.user.create({ data: { email: `${seed}-${label}@example.invalid`, passwordHash: 'test-only' } }))
  }
  await batchShelf(users[1].id)
  const post = await db.post.create({ data: { slug: seed, title: 'Article', content: 'Public content', contentEn: 'Public English edition' } })
  postId = post.id
  const api = load('src/modules/journal/server/http/reading-mark.ts')
  const { readingMarkShelf } = load('src/modules/journal/server/reading-marks.ts')
  const send = (method, { edition = 'fa', body, origin = 'https://reader.invalid' } = {}) => api[method](
    new NextRequest(`https://reader.invalid/api/journal/posts/${postId}/reading-mark?edition=${edition}`, {
      method,
      headers: { origin, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
    { params: Promise.resolve({ id: String(postId) }) },
  )
  const body = { percent: 42, revision: post.updatedAt.toISOString() }
  assert.equal((await send('GET')).status, 401)
  active = users[0]
  assert.equal((await send('PUT', { body, origin: 'https://another.invalid' })).status, 403)
  assert.equal((await send('PUT', { body: { ...body, percent: 100 } })).status, 400)
  const mark = await send('PUT', { body })
  assert.equal(mark.status, 200)
  assert.equal(mark.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await mark.json(), { percent: 42 })
  assert.deepEqual(await (await send('GET')).json(), { percent: 42 })
  assert.deepEqual((await readingMarkShelf(active.id, 'fa')).map(({ id, percent, href }) => [id, percent, href]), [[postId, 42, `/blog/${post.slug}#journal-reading-mark`]])
  assert.deepEqual(await readingMarkShelf(active.id, 'en'), [])
  assert.deepEqual(await (await send('GET', { edition: 'en' })).json(), { percent: null })
  active = users[1]
  assert.deepEqual(await readingMarkShelf(active.id, 'fa'), [])
  assert.deepEqual(await (await send('GET')).json(), { percent: null })
  assert.deepEqual(await readingMarkShelf(active.id, 'fa'), [])
  assert.equal((await send('DELETE')).status, 200)
  active = users[0]
  assert.deepEqual(await (await send('GET')).json(), { percent: 42 })
  restricted = true
  assert.equal((await send('GET')).status, 404)
  restricted = false
  enabled = false
  assert.equal((await send('GET')).status, 404)
  enabled = true
  accessible = false
  assert.equal((await send('GET')).status, 404)
  accessible = true
  closed = true
  assert.equal((await send('GET')).status, 404)
  closed = false
  await db.post.update({ where: { id: postId }, data: { content: 'Edited article', updatedAt: new Date(post.updatedAt.getTime() + 2000) } })
  assert.equal((await send('PUT', { body })).status, 409)
  assert.deepEqual(await (await send('GET')).json(), { percent: null })
  await db.post.update({ where: { id: postId }, data: { access: 'MEMBERS' } })
  assert.equal((await send('GET')).status, 404)
  assert.equal((await send('DELETE')).status, 200, 'owners can remove a mark even after an editorial visibility change')
  assert.equal(await db.journalReadingMark.count({ where: { postId } }), 0)
  console.log('Reading mark: scoped read, independent editions, revised article, closed visibility and privacy-preserving deletion passed.')
}

main().finally(async () => {
  if (postId) await db.post.deleteMany({ where: { id: postId } })
  await db.user.deleteMany({ where: { id: { in: users.map(({ id }) => id) } } })
  await db.$disconnect()
}).catch(error => { console.error(error); process.exitCode = 1 })
