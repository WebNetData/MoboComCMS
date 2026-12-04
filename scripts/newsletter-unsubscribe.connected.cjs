// Isolated PostgreSQL acceptance for the existing newsletter token and form.
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const sourceLoader = require('./connected-source-loader.cjs')

const database = URL.canParse(process.env.DATABASE_URL) ? new URL(process.env.DATABASE_URL) : null
assert.ok(database?.protocol === 'postgresql:' && /^\/mobocom_newsletter_test_[a-z0-9_]+$/.test(database.pathname),
  'Use a disposable mobocom_newsletter_test_* PostgreSQL database')

const db = new PrismaClient()
const load = sourceLoader({ '@/platform/database/prisma': { db } })
const { POST: POST_unsubscribe } = load('src/app/api/newsletter/unsubscribe/route.ts')
const seed = `newsletter-fixture-${randomUUID()}`
const limit = 4096

function request(body, token, headers = {}) {
  const url = new URL('https://localhost/api/newsletter/unsubscribe')
  if (token) url.searchParams.set('t', token)
  return new NextRequest(url, { method: 'POST', body, headers, duplex: 'half' })
}

function createSubscriber(suffix) {
  return db.newsletterSubscriber.create({ data: {
    email: `${seed}-${suffix}@example.invalid`, status: 'ACTIVE', token: randomUUID(), source: 'fixture',
  } })
}

async function state(subscriber) {
  return (await db.newsletterSubscriber.findUniqueOrThrow({ where: { id: subscriber.id } })).status
}

async function main() {
  const guarded = await createSubscriber('admission')
  const headers = { 'content-type': 'application/x-www-form-urlencoded' }
  const declared = await POST_unsubscribe(request('', guarded.token, { ...headers, 'content-length': String(limit + 1) }))
  assert.equal(declared.status, 413)
  let cancelled = false
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(Buffer.alloc(limit)); controller.enqueue(Buffer.alloc(1)) },
    cancel() { cancelled = true },
  })
  assert.equal((await POST_unsubscribe(request(stream, guarded.token, headers))).status, 413)
  assert.equal(cancelled, true)
  const interrupted = new ReadableStream({ start(controller) { controller.error(new Error('Fixture stream interrupted')) } })
  assert.equal((await POST_unsubscribe(request(interrupted, guarded.token, headers))).status, 400)
  assert.equal(await state(guarded), 'ACTIVE')

  const byLink = await createSubscriber('oneclick')
  const unrelated = await createSubscriber('unrelated')
  const urlencoded = new URLSearchParams({ 'List-Unsubscribe': 'One-Click', t: unrelated.token })
  const oneClick = await POST_unsubscribe(request(urlencoded, byLink.token))
  assert.equal(oneClick.status, 200)
  assert.equal(oneClick.headers.get('location'), null)
  assert.deepEqual(await oneClick.json(), { unsubscribed: true })
  assert.equal(await state(byLink), 'UNSUBSCRIBED')
  assert.equal(await state(unrelated), 'ACTIVE', 'A conflicting hidden token cannot replace the link token')
  const multipart = new FormData()
  multipart.append('List-Unsubscribe', 'One-Click')
  assert.equal((await POST_unsubscribe(request(multipart, byLink.token))).status, 200)

  const browser = await POST_unsubscribe(request(new URLSearchParams({ t: unrelated.token })))
  assert.equal(browser.status, 303)
  assert.equal(browser.headers.get('location'), '/newsletter/unsubscribe?done=1')
  assert.equal(await state(unrelated), 'UNSUBSCRIBED')
  const invalid = await POST_unsubscribe(request(new URLSearchParams({ t: 'invalid' })))
  assert.equal(invalid.status, 303)
  assert.equal(invalid.headers.get('location'), '/newsletter/unsubscribe?done=0')
  const unused = new ReadableStream({ start(controller) { controller.error(new Error('This body should never be read')) } })
  const bodyless = await POST_unsubscribe(request(unused, guarded.token, { 'content-type': 'application/octet-stream' }))
  assert.equal(bodyless.status, 200)
  assert.equal(await state(guarded), 'UNSUBSCRIBED')
  console.log('Newsletter admission: size and cancellation, authoritative query, one-click form variants, manual form, and unused body passed')
}

main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try { await db.newsletterSubscriber.deleteMany({ where: { email: { startsWith: seed } } }) }
  finally { await db.$disconnect() }
})
