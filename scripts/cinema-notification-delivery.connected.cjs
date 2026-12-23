const assert = require('node:assert/strict')
const { PrismaClient } = require('@prisma/client')
const sourceLoader = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/i, 'Disposable PostgreSQL required')
process.env.SITE_LOCALES = 'fa,en'
const db = new PrismaClient()
const keys = ['extension.cinema.state.v1', 'extension.reviews.state.v1', 'notifications.policy.v1', 'notifications.digest.cursor']
const now = new Date()
const stamp = `cinema-notice-${process.pid}-${now.getTime()}`
const users = []
const noticeIds = []
const provider = { sms: [], email: [], push: [] }
const digestCopies = []
let originalSettings
const onlyUsers = () => ({ userId: { in: users } })
const onlyJobs = () => ({
  dedupeKey: { in: [
    ...noticeIds.flatMap(id => ['sms', 'email', 'push'].map(channel => `notification:${id}:${channel}`)),
    ...users.flatMap(id => days.map(day => `notification-digest:${id}:${day}`)),
  ] },
})
const narrow = (model, reads, filter) => new Proxy(model, {
  get(target, key) {
    if (reads.includes(key)) return input => target[key]({ ...input, where: { AND: [input.where || {}, filter()] } })
    return typeof target[key] === 'function' ? target[key].bind(target) : target[key]
  },
})
const reader = new Proxy(db, {
  get(target, key) {
    if (key === 'userNotification') return narrow(target.userNotification, ['count', 'findMany', 'groupBy'], onlyUsers)
    if (key === 'backgroundJob') return narrow(target.backgroundJob, ['findFirst', 'updateMany', 'deleteMany'], onlyJobs)
    return typeof target[key] === 'function' ? target[key].bind(target) : target[key]
  },
})
const load = sourceLoader({
  '@/platform/database/prisma': { db: reader },
  '@/platform/observability/logger': { logEvent: () => {} },
  '@/modules/mail/server/mailer': { notifyUserEmail: async (event, copy) => {
    provider.email.push(event)
    if (event.kind === 'INBOX_DIGEST') digestCopies.push(copy)
    return true
  } },
  '@/modules/sms/server/sms': { notifyUserEventResult: async event => { provider.sms.push(event); return { sent: true, status: 'SENT' } } },
  '@/modules/push/server/push': { pushToUser: async (id, message) => { provider.push.push({ id, ...message }); return { sent: 1 } } },
  react: { ...require('react'), cache: fn => fn },
})

async function setValue(key, value) {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}
const setModule = (key, enabled) => setValue(key, JSON.stringify({ enabled, settings: {} }))
const cinemaKind = 'FOLLOWED_UPDATE'
const kinds = ['notification.deliver']
const days = ['2026-03-20', '2026-03-21']
const counts = () => Object.values(provider).map(rows => rows.length)

async function createNotices(day, mixed, cinemaOnly) {
  const createdAt = new Date(`${day}T03:00:00Z`)
  return Promise.all([
    [mixed, `cinema:person:${mixed}:title:${mixed}:${mixed}:${day}`, 'اثر تازهٔ سینما'],
    [cinemaOnly, `title:${cinemaOnly}:s1e1:aired:${cinemaOnly}:${day}`, 'قسمت تازهٔ سینما'],
    [mixed, `music:track:${mixed}:release:${mixed}:${day}`, 'قطعهٔ تازهٔ موسیقی'],
  ].map(async ([userId, dedupeKey, title]) => {
    const row = await db.userNotification.create({ data: {
      userId, dedupeKey, kind: cinemaKind, titleFa: title,
      titleEn: day === days[1] && dedupeKey.startsWith('music:') ? 'New music track' : title,
      href: '/fixture', createdAt, deliveryChannels: 'sms,email,push',
    } })
    noticeIds.push(row.id)
    return row
  }))
}

async function main() {
  originalSettings = await db.setting.findMany({ where: { key: { in: keys } } })
  await setModule(keys[0], true)
  await setModule(keys[1], true)
  await setValue(keys[2], '{"digest":{"enabled":true,"hour":9}}')
  await db.setting.deleteMany({ where: { key: keys[3] } })
  for (const suffix of ['mixed', 'cinema']) {
    const member = await db.user.create({ data: { email: `${stamp}-${suffix}@example.invalid`, passwordHash: '!' } })
    users.push(member.id)
  }
  const [mixed, cinemaOnly] = users
  const { getUserLocale, setUserLocale } = load('src/modules/notifications/server/telegram-locale.ts')
  await setUserLocale(mixed, 'en')
  assert.equal(await getUserLocale(mixed), 'en')
  const [person, episode, music] = await createNotices(days[0], mixed, cinemaOnly)
  await createNotices(days[1], mixed, cinemaOnly)
  const { queueInboxDigests } = load('src/modules/notifications/server/policy.ts')
  const { runQueue } = load('src/modules/operations/server/queue.ts')
  assert.deepEqual(await queueInboxDigests(new Date(`${days[0]}T06:00:00Z`)), { queued: 2, done: true, day: days[0] })
  const jobs = await Promise.all([person, episode, music].flatMap(notice => ['sms', 'email', 'push'].map(channel => db.backgroundJob.create({ data: {
    kind: kinds[0], dedupeKey: `notification:${notice.id}:${channel}`,
    payload: JSON.stringify({ notificationId: notice.id, channel }),
    runAt: now, attempts: 1,
  } }))))

  await setModule(keys[0], false)
  assert.equal((await runQueue(6000, kinds)).ran, 9)
  assert.deepEqual(counts(), [1, 1, 1], 'only Music reached transport')
  const delayedIds = jobs.slice(0, 6).map(row => row.id)
  const delayed = await db.backgroundJob.findMany({ where: { id: { in: delayedIds } }, orderBy: { id: 'asc' } })
  for (const row of delayed) {
    assert.equal(row.status, 'QUEUED')
    assert.equal(row.attempts, 1)
    assert.equal(row.lockedAt, null)
    assert.equal(row.finishedAt, null)
    assert.ok(row.runAt > now)
    assert.equal(JSON.parse(row.result).reason, 'cinema-follow-disabled')
    assert(jobs.some(prior => prior.id === row.id && prior.payload === row.payload && prior.dedupeKey === row.dedupeKey))
  }

  await setModule(keys[0], true)
  await setModule(keys[1], false)
  await db.backgroundJob.updateMany({ where: { id: { in: delayedIds } }, data: { runAt: now } })
  assert.equal((await runQueue(6000, kinds)).ran, 6)
  assert.deepEqual(counts(), [1, 1, 1], 'Reviews is also required')
  assert.equal((await runQueue(6000, ['notification.digest'])).ran, 2)
  const digests = () => provider.email.filter(event => event.kind === 'INBOX_DIGEST')
  assert.equal(digests().length, 1)
  assert.equal(digests()[0].bodyFa, '• قطعهٔ تازهٔ موسیقی')
  assert.equal(digests()[0].titleFa, '۱ اعلان خوانده‌نشده دارید')
  assert.deepEqual(digestCopies[0], {
    locale: 'en', title: '1 unread notification', body: '• قطعهٔ تازهٔ موسیقی',
  })
  assert.deepEqual(await queueInboxDigests(new Date(`${days[1]}T06:00:00Z`)), { queued: 1, done: true, day: days[1] })
  assert.equal(await db.backgroundJob.count({ where: { dedupeKey: `notification-digest:${cinemaOnly}:${days[1]}` } }), 0)

  await setModule(keys[1], true)
  assert.equal((await runQueue(6000, ['notification.digest'])).ran, 1)
  assert.equal(digests().length, 2)
  assert.match(digests()[1].bodyFa, /اثر تازهٔ سینما/)
  assert.match(digests()[1].bodyFa, /قطعهٔ تازهٔ موسیقی/)
  assert.equal(digests()[1].titleFa, '۲ اعلان خوانده‌نشده دارید')
  assert.equal(digestCopies[1]?.locale, 'en')
  assert.equal(digestCopies[1]?.title, '2 unread notifications')
  assert.deepEqual(digestCopies[1].body.split('\n').sort(), ['• New music track', '• اثر تازهٔ سینما'].sort())
  await db.backgroundJob.updateMany({ where: { id: { in: delayedIds } }, data: { runAt: now } })
  assert.equal((await runQueue(6000, kinds)).ran, 6)
  assert.deepEqual(counts(), [3, 5, 3])
  assert.deepEqual(await runQueue(6000, kinds), { ran: 0 })
  assert.equal(await db.userNotification.count({ where: { id: { in: noticeIds } } }), noticeIds.length)
  assert.equal(await db.backgroundJob.count({ where: { id: { in: jobs.map(row => row.id) }, status: 'DONE' } }), 9)
  console.log('Cinema notification delivery passed: three transports deferred, original jobs resumed, digest scope rechecked and Music unaffected')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.backgroundJob.deleteMany({ where: onlyJobs() })
    await db.userNotification.deleteMany({ where: { id: { in: noticeIds } } })
    await db.setting.deleteMany({ where: { key: { in: users.map(id => `user.locale.${id}`) } } })
    await db.user.deleteMany({ where: { id: { in: users } } })
    if (originalSettings) {
      await db.setting.deleteMany({ where: { key: { in: keys } } })
      if (originalSettings.length) await db.setting.createMany({ data: originalSettings })
    }
  } finally { await db.$disconnect() }
})
