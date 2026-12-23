const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const loadSource = require('./connected-source-loader.cjs')

const db = new PrismaClient()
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
  '@/modules/membership/server/rules': { hasRule: async () => restricted },
  '@/modules/paywall/server/paywall': { isPaid: async () => false },
})

async function main() {
  for (const label of ['owner', 'other']) {
    users.push(await db.user.create({ data: { email: `${seed}-${label}@example.invalid`, passwordHash: 'test-only' } }))
  }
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
