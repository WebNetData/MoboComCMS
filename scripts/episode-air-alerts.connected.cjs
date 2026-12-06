// Real PostgreSQL series, follows, module availability and announcement rows. The
// lifecycle cases also exercise the real Inbox and its three delivery jobs.
const assert = require('node:assert/strict'), { PrismaClient } = require('@prisma/client')
const sourceLoader = require('./connected-source-loader.cjs')
assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/i, 'Disposable PostgreSQL required')
const prisma = new PrismaClient(), seed = `air-${Date.now()}`
const cinemaKey = 'extension.cinema.state.v1', reviewsKey = 'extension.reviews.state.v1'
const moduleKeys = [cinemaKey, reviewsKey]
let originalSettings
let afterFollowerRead
const scoped = new Proxy(prisma.cinemaEpisodeAirNotification, { get: (target, key) => key === 'findMany' ? args => target.findMany({ ...args, where: { AND: [args.where || {}, { title: { slug: { startsWith: seed } } }] } }) : typeof target[key] === 'function' ? target[key].bind(target) : target[key] })
const favorites = new Proxy(prisma.itemFavorite, { get(target, key) {
  if (key === 'findMany') return async input => {
    const result = await target.findMany(input)
    if (afterFollowerRead?.titleId === input.where.itemId) {
      const callback = afterFollowerRead.run
      afterFollowerRead = undefined
      await callback()
    }
    return result
  }
  return typeof target[key] === 'function' ? target[key].bind(target) : target[key]
} })
const db = new Proxy(prisma, { get(target, key) {
  if (key === 'cinemaEpisodeAirNotification') return scoped
  if (key === 'itemFavorite') return favorites
  return typeof target[key] === 'function' ? target[key].bind(target) : target[key]
} })
const inbox = { events: [], failFor: 0, realPrefix: '', switchOffFor: 0, failAfterWriteFor: 0 }
async function setModule(key, enabled) {
  const value = JSON.stringify({ enabled, settings: {} })
  await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}
const mocks = {
  '@/platform/database/prisma': { db },
  '@/platform/observability/logger': { logEvent: () => {} },
  react: { ...require('react'), cache: fn => fn },
}
const liveInbox = sourceLoader(mocks)('src/modules/notifications/server/inbox.ts')
const alerts = sourceLoader({
  ...mocks,
  '@/modules/notifications/server/inbox': { createInboxEvent: async (event, tx) => {
    if (inbox.failFor === event.userId) {
      inbox.failFor = 0
      throw new Error('inbox unavailable')
    }
    if (inbox.realPrefix && event.dedupeKey.startsWith(inbox.realPrefix)) {
      await liveInbox.createInboxEvent(event, tx)
      if (inbox.failAfterWriteFor === event.userId) {
        inbox.failAfterWriteFor = 0
        throw new Error('owned failure after Inbox write')
      }
      if (inbox.switchOffFor === event.userId) {
        inbox.switchOffFor = 0
        await setModule(reviewsKey, false)
      }
    }
    inbox.events.push(event)
  } },
})('src/modules/cinema/server/episode-notifications.ts')
const start = new Date(), at = hours => new Date(start.getTime() + hours * 3_600_000)
let users = 0
const member = () => prisma.user.create({ data: { email: `${seed}-${users++}@example.invalid`, passwordHash: 'test-only' } })
const follow = (user, series, data = {}) => prisma.itemFavorite.create({ data: { userId: user.id, itemType: 'title', itemId: series.id, createdAt: at(-24 * 30), ...data } })
const series = (name, data = {}) => prisma.cinemaTitle.create({ data: { slug: `${seed}-${name}`, title: `series ${name}`, kind: 'SERIES', publishedAt: at(-24 * 60), ...data } })
// Saves the season tree the way the series editor does (rebuilt on every save) and registers the airings.
async function save(row, episodes, now = new Date()) {
  await prisma.$transaction(async tx => {
    await tx.cinemaSeason.deleteMany({ where: { titleId: row.id } })
    const season = await tx.cinemaSeason.create({ data: { titleId: row.id, number: 1 } })
    for (const item of episodes) await tx.cinemaEpisode.create({ data: { seasonId: season.id, number: item.number, title: item.title || '', airDate: item.airDate || null } })
    await alerts.scheduleEpisodeAirings(tx, row.id, episodes.map(item => ({ season: 1, number: item.number, airDate: item.airDate || null })), now)
  })
}
const rows = row => prisma.cinemaEpisodeAirNotification.findMany({ where: { titleId: row.id }, orderBy: { episode: 'asc' } })
const sentTo = (row, episode) => inbox.events.filter(event => event.dedupeKey.startsWith(`title:${row.id}:s1e${episode}:`)).map(event => event.userId)

async function main() {
  originalSettings = await prisma.setting.findMany({ where: { key: { in: moduleKeys } } })
  for (const key of moduleKeys) await setModule(key, true)
  const [early, silent, late] = [await member(), await member(), await member()]
  const show = await series('show')
  await follow(early, show); await follow(silent, show, { notify: false }); await follow(late, show, { createdAt: at(-1) })
  const tree = [{ number: 1, airDate: at(-24 * 40) }, { number: 2, title: 'just aired', airDate: at(-2) }, { number: 3, airDate: at(50) }, { number: 4 }]
  await save(show, tree)
  assert.deepEqual((await rows(show)).map(row => row.episode), [2, 3], 'old and undated episodes are not announced')

  const pending = await rows(show)
  for (const key of moduleKeys) {
    await setModule(key, false)
    assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 0, sent: 0 }, 'disabled modules hold the original episode')
    assert.deepEqual(await rows(show), pending)
    assert.equal(inbox.events.length, 0)
    await setModule(key, true)
  }

  // ---- an aired episode reaches the members who followed with alerts on before it aired
  assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 1, sent: 1 })
  assert.deepEqual(sentTo(show, 2), [early.id])
  const event = inbox.events[0]
  assert.deepEqual([event.kind, event.href, event.titleFa], ['FOLLOWED_UPDATE', `/cinema/${seed}-show`, 'قسمت تازهٔ series show'])
  assert.match(event.bodyFa, /«just aired»/); assert.match(event.bodyEn, /^S01E02 /)
  assert.ok((await rows(show))[0].completedAt)
  assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 0, sent: 0 }, 'announced once')

  // ---- saving the series again neither repeats an announcement nor loses a pending one; a new date moves it
  await save(show, tree)
  assert.deepEqual((await rows(show)).map(row => [row.episode, Boolean(row.completedAt)]), [[2, true], [3, false]])
  // An episode already announced stays announced even when its date is edited afterwards.
  await save(show, tree.map(item => item.number === 2 ? { ...item, airDate: at(5) } : item))
  assert.deepEqual([(await rows(show))[0].dueAt.getTime(), Boolean((await rows(show))[0].completedAt)], [at(-2).getTime(), true])
  await save(show, tree.map(item => item.number === 3 ? { ...item, airDate: at(10) } : item))
  assert.equal((await rows(show))[1].dueAt.getTime(), at(10).getTime())
  assert.deepEqual(await alerts.processEpisodeAirNotifications(at(9)), { checked: 0, sent: 0 }, 'not before it airs')
  assert.deepEqual(await alerts.processEpisodeAirNotifications(at(11)), { checked: 1, sent: 2 })
  assert.deepEqual(sentTo(show, 3), [early.id, late.id], 'whoever followed before this episode aired; never the member who turned alerts off')
  assert.deepEqual(sentTo(show, 2), [early.id])

  // ---- an episode that was removed or lost its date loses its pending announcement
  await save(show, [...tree, { number: 5, airDate: at(70) }, { number: 6, airDate: at(80) }])
  await save(show, [...tree, { number: 6 }])
  assert.deepEqual((await rows(show)).map(row => row.episode), [2, 3])

  // ---- a stopped run continues after the last member it reached
  const stop = await series('stop')
  await follow(early, stop); await follow(late, stop, { createdAt: at(-24 * 30) })
  await save(stop, [{ number: 1, airDate: at(-1) }])
  inbox.failFor = late.id
  await assert.rejects(alerts.processEpisodeAirNotifications(new Date()), /inbox unavailable/)
  assert.deepEqual([(await rows(stop))[0].lastUserId, (await rows(stop))[0].completedAt], [early.id, null])
  assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 1, sent: 1 })
  assert.deepEqual(sentTo(stop, 1), [early.id, late.id], 'nobody twice, nobody skipped')

  // ---- more followers than one run handles
  const busy = await series('busy')
  await prisma.user.createMany({ data: Array.from({ length: 55 }, (_, i) => ({ email: `${seed}-crowd-${i}@example.invalid`, passwordHash: 'test-only' })) })
  const crowd = await prisma.user.findMany({ where: { email: { startsWith: `${seed}-crowd-` } }, select: { id: true } })
  await prisma.itemFavorite.createMany({ data: crowd.map(user => ({ userId: user.id, itemType: 'title', itemId: busy.id, createdAt: at(-24 * 30) })) })
  await save(busy, [{ number: 1, airDate: at(-1) }])
  assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 1, sent: 50 })
  assert.equal((await rows(busy))[0].completedAt, null)
  assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 1, sent: 5 })
  assert.equal(new Set(sentTo(busy, 1)).size, 55)
  assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 0, sent: 0 })

  // ---- a series that is not public announces nothing; rows that no longer match their episode do not block the queue
  const draft = await series('draft', { status: 'DRAFT' })
  await follow(early, draft); await save(draft, [{ number: 1, airDate: at(-1) }])
  const moved = await series('moved')
  await follow(early, moved); await save(moved, [{ number: 1, airDate: at(-1) }, { number: 2, airDate: at(-1) }])
  await prisma.cinemaEpisode.updateMany({ where: { number: 1, season: { titleId: moved.id } }, data: { airDate: at(200) } })
  await prisma.cinemaEpisode.deleteMany({ where: { number: 2, season: { titleId: moved.id } } })
  const before = inbox.events.length
  assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 2, sent: 0 })
  assert.equal(inbox.events.length, before)
  assert.deepEqual((await rows(moved)).map(row => [row.episode, row.dueAt.getTime()]), [[1, at(200).getTime()]], 'the postponed one waits for its new date, the removed one is dropped')
  assert.equal((await rows(draft))[0].completedAt, null)

  const interrupted = await series('interrupted')
  for (const viewer of [early, silent, late]) await follow(viewer, interrupted)
  await save(interrupted, [{ number: 1, airDate: at(-1) }])
  inbox.realPrefix = `title:${interrupted.id}:s1e1:aired:`
  const notices = () => prisma.userNotification.findMany({ where: { dedupeKey: { startsWith: inbox.realPrefix } }, orderBy: { userId: 'asc' } })
  inbox.switchOffFor = early.id
  assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 1, sent: 1 })
  const paused = (await rows(interrupted))[0]
  assert.deepEqual([paused.lastUserId, paused.completedAt], [early.id, null])
  assert.deepEqual((await notices()).map(row => row.userId), [early.id])
  assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 0, sent: 0 })
  assert.deepEqual((await rows(interrupted))[0], paused)

  await setModule(reviewsKey, true)
  inbox.failAfterWriteFor = silent.id
  await assert.rejects(alerts.processEpisodeAirNotifications(new Date()), /owned failure after Inbox write/)
  assert.deepEqual((await rows(interrupted))[0], paused, 'rollback preserves the precise cursor')
  assert.deepEqual((await notices()).map(row => row.userId), [early.id], 'rollback also removes the attempted Inbox write')

  const resumed = await Promise.all([alerts.processEpisodeAirNotifications(new Date()), alerts.processEpisodeAirNotifications(new Date())])
  assert.equal(resumed.reduce((total, result) => total + result.sent, 0), 2)
  const delivered = await notices()
  assert.deepEqual(delivered.map(row => row.userId), [early.id, silent.id, late.id])
  assert.ok((await rows(interrupted))[0].completedAt)
  const jobKeys = delivered.flatMap(row => ['email', 'sms', 'push'].map(channel => `notification:${row.id}:${channel}`))
  assert.equal(await prisma.backgroundJob.count({ where: { dedupeKey: { in: jobKeys } } }), 9)
  assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 0, sent: 0 })

  const rescheduled = await series('rescheduled')
  await follow(early, rescheduled)
  await save(rescheduled, [{ number: 1, airDate: at(-1) }])
  afterFollowerRead = { titleId: rescheduled.id, run: () => save(rescheduled, [{ number: 1, airDate: at(120) }]) }
  assert.deepEqual(await alerts.processEpisodeAirNotifications(new Date()), { checked: 1, sent: 0 })
  const updated = (await rows(rescheduled))[0]
  assert.deepEqual([updated.dueAt, updated.lastUserId, updated.completedAt], [at(120), 0, null])
  assert.deepEqual(sentTo(rescheduled, 1), [])
  assert.deepEqual(await alerts.processEpisodeAirNotifications(at(121)), { checked: 1, sent: 1 })
  assert.deepEqual(sentTo(rescheduled, 1), [early.id], 'a concurrent date move preserves the later announcement')

  console.log('Cinema episode module lifecycle passed: exact pending records, pause after one recipient, atomic Inbox rollback and concurrent resumption')
  console.log('PostgreSQL episode alerts: followers with alerts on hear once about each newly aired episode; re-saves, date changes, removals, stopped runs and large audiences passed')
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    const noticeIds = (await prisma.userNotification.findMany({
      where: { user: { email: { startsWith: seed } } }, select: { id: true },
    })).map(row => row.id)
    await prisma.backgroundJob.deleteMany({ where: { dedupeKey: { in: noticeIds.flatMap(id => ['email', 'sms', 'push'].map(channel => `notification:${id}:${channel}`)) } } })
    await prisma.cinemaTitle.deleteMany({ where: { slug: { startsWith: seed } } })
    await prisma.user.deleteMany({ where: { email: { startsWith: seed } } })
    if (originalSettings) {
      await prisma.setting.deleteMany({ where: { key: { in: moduleKeys } } })
      if (originalSettings.length) await prisma.setting.createMany({ data: originalSettings })
    }
  } finally { await prisma.$disconnect() }
})
