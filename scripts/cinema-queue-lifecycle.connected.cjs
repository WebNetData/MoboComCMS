const assert = require('node:assert/strict')
const { PrismaClient } = require('@prisma/client')
const sourceLoader = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/i, 'Disposable PostgreSQL required')
const prisma = new PrismaClient()
const stamp = 'cinema-lifecycle-' + process.pid + '-' + Date.now()
const keys = ['extension.cinema.state.v1', 'extension.reviews.state.v1']
const metadataKey = 'cinema.metadata.secret.v1'
const portalKey = 'cinema.portal.v1'
const fixtureKeys = [...keys, metadataKey, portalKey]
const ownedJobs = { dedupeKey: { startsWith: stamp } }
const due = new Date(Date.now() - 10_000)

let namesReads = 0
let coreRuns = 0
let providerCalls = 0
let disableReviewsAfterReadingTitle = false
let originalSettings
let actor, person, title
const originalFetch = global.fetch
const backgroundJob = new Proxy(prisma.backgroundJob, {
  get(target, key) {
    if (['findFirst', 'updateMany', 'deleteMany'].includes(key)) {
      return input => target[key]({ ...input, where: { ...input.where, ...ownedJobs } })
    }
    return typeof target[key] === 'function' ? target[key].bind(target) : target[key]
  },
})
const db = new Proxy(prisma, {
  get(target, key) {
    if (key === 'backgroundJob') return backgroundJob
    if (key === 'setting') return settings
    if (key === 'cinemaTitle') return cinemaTitle
    return typeof target[key] === 'function' ? target[key].bind(target) : target[key]
  },
})
const cinemaTitle = new Proxy(prisma.cinemaTitle, {
  get(target, key) {
    if (key === 'findFirst') return async input => {
      const row = await target.findFirst(input)
      if (disableReviewsAfterReadingTitle && input.where.id === title?.id) {
        disableReviewsAfterReadingTitle = false
        await setModule(keys[1], false)
      }
      return row
    }
    return typeof target[key] === 'function' ? target[key].bind(target) : target[key]
  },
})
const settings = new Proxy(prisma.setting, {
  get(target, key) {
    if (key === 'findUnique') return input => {
      if (input.where.key === metadataKey) namesReads++
      return target.findUnique(input)
    }
    return typeof target[key] === 'function' ? target[key].bind(target) : target[key]
  },
})
const load = sourceLoader({
  '@/platform/database/prisma': { db },
  '@/modules/site/server/images': { clearImageCache: async () => ({ cleared: ++coreRuns }) },
  '@/platform/observability/logger': { logEvent: () => {} },
  react: { ...require('react'), cache: fn => fn },
})

async function setValue(key, body) {
  const value = JSON.stringify(body)
  await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}
const setModule = (key, enabled) => setValue(key, { enabled, settings: {} })

async function main() {
  global.fetch = async () => { providerCalls++; throw Error('External requests are disabled in this fixture') }
  originalSettings = await prisma.setting.findMany({ where: { key: { in: fixtureKeys } } })
  await setValue(metadataKey, { persianNames: false })
  await setValue(portalKey, { personFollowEnabled: true })
  const { moduleGuard } = load('src/extensions/server/modules.ts')
  const { runQueue } = load('src/modules/operations/server/queue.ts')
  actor = await prisma.user.create({ data: { email: stamp + '@example.invalid', passwordHash: '!', role: 'ADMIN', status: 'ACTIVE' } })
  person = await prisma.cinemaPerson.create({ data: { name: stamp, normalizedName: stamp } })
  title = await prisma.cinemaTitle.create({ data: {
    slug: stamp, title: stamp, kind: 'MOVIE', status: 'PUBLISHED', publishedAt: due,
    credits: { create: { personId: person.id, role: 'CAST' } },
  } })
  await prisma.itemFavorite.create({ data: { userId: actor.id, itemType: 'person', itemId: person.id, notify: true, createdAt: due } })
  const queue = (kind, payload) => prisma.backgroundJob.create({ data: {
    kind, payload: JSON.stringify(payload), dedupeKey: stamp + ':' + kind, runAt: due,
    attempts: 1, lastError: 'retained failure', result: '{"history":true}',
  } })
  const names = await queue('cinema.people-names', { cursor: 0, run: 'owned', actorId: actor.id })
  const publication = await queue('cinema.person-publication', { titleId: title.id, personId: person.id, dueAt: due.toISOString(), cursor: 0 })
  const core = await queue('images.clear-cache', {})
  const stateOf = id => prisma.backgroundJob.findUniqueOrThrow({ where: { id } })
  const notices = () => prisma.userNotification.count({ where: {
    userId: actor.id, dedupeKey: `cinema:person:${person.id}:title:${title.id}:${actor.id}`,
  } })

  await setModule(keys[0], false)
  await setModule(keys[1], true)
  assert.equal((await moduleGuard('cinema', prisma)).status, 404)
  assert.equal(await moduleGuard('reviews', prisma), null)
  assert.deepEqual(await runQueue(5000), { ran: 1 })
  assert.equal((await stateOf(core.id)).status, 'DONE')
  assert.equal(coreRuns, 1)
  assert.deepEqual(await stateOf(names.id), names)
  assert.deepEqual(await stateOf(publication.id), publication)
  assert.equal(namesReads, 0)
  assert.equal(await notices(), 0)

  await setModule(keys[0], true)
  await setModule(keys[1], false)
  assert.equal(await moduleGuard('cinema', prisma), null)
  assert.equal((await moduleGuard('reviews', prisma)).status, 404)
  assert.deepEqual(await runQueue(5000), { ran: 1 })
  const completedNames = await stateOf(names.id)
  assert.equal(completedNames.status, 'DONE')
  assert.equal(completedNames.attempts, 2)
  assert.deepEqual(JSON.parse(completedNames.result), { skipped: 'off' })
  assert.equal(namesReads, 1)
  assert.deepEqual(await stateOf(publication.id), publication)
  assert.equal(await notices(), 0)

  await setModule(keys[1], true)
  disableReviewsAfterReadingTitle = true
  assert.deepEqual(await runQueue(5000), { ran: 0 })
  assert.equal(disableReviewsAfterReadingTitle, false, 'Reviews switched off after publication was claimed')
  assert.deepEqual(await stateOf(publication.id), publication)
  assert.equal(await notices(), 0, 'a newly unavailable dependency pauses a claimed publication before the Inbox write')

  await setModule(keys[1], true)
  assert.deepEqual(await runQueue(5000), { ran: 1 })
  const delivered = await stateOf(publication.id)
  assert.equal(delivered.status, 'DONE')
  assert.equal(delivered.attempts, 2)
  assert.equal(JSON.parse(delivered.result).sent, 1)
  assert.equal(await notices(), 1)
  await prisma.backgroundJob.update({ where: { id: delivered.id }, data: { status: 'QUEUED' } })
  assert.deepEqual(await runQueue(5000), { ran: 1 })
  assert.equal(await notices(), 1, 'replayed delivery keeps the same Inbox entry')
  assert.equal(providerCalls, 0)
  console.log('Cinema queue lifecycle passed: Cinema/Reviews availability, exact retained jobs, Core progress and deduplicated resumption')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  global.fetch = originalFetch
  try {
    await prisma.backgroundJob.deleteMany({ where: ownedJobs })
    if (actor) {
      const notifications = await prisma.userNotification.findMany({ where: { userId: actor.id }, select: { id: true } })
      if (notifications.length) await prisma.backgroundJob.deleteMany({ where: { OR: notifications.map(({ id }) => ({ dedupeKey: { startsWith: `notification:${id}:` } })) } })
      await prisma.userNotification.deleteMany({ where: { userId: actor.id } })
      await prisma.itemFavorite.deleteMany({ where: { userId: actor.id } })
    }
    if (title) await prisma.cinemaTitle.delete({ where: { id: title.id } })
    if (person) await prisma.cinemaPerson.delete({ where: { id: person.id } })
    if (actor) await prisma.user.delete({ where: { id: actor.id } })
    if (originalSettings) {
      await prisma.setting.deleteMany({ where: { key: { in: fixtureKeys } } })
      for (const row of originalSettings) await prisma.setting.create({ data: row })
    }
  } finally { await prisma.$disconnect() }
})
