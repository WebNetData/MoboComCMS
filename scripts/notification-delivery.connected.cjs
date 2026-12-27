// Run against an isolated, migrated PostgreSQL test database.
const assert = require('node:assert/strict')
const loader = require('./connected-source-loader.cjs')
const { PrismaClient } = require('@prisma/client')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test|check/i)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const seed = `codex-delivery-${Date.now()}`
let userId = 0, notificationId = 0

async function main() {
  const user = await db.user.create({ data: { email: `${seed}@example.invalid`, passwordHash: 'test-only' } })
  userId = user.id
  const inbox = loader({ '@/platform/database/prisma': { db } })('src/modules/notifications/server/inbox.ts')
  const event = { userId, kind: 'STOCK_BACK', dedupeKey: seed, titleEn: 'Stock back', titleFa: 'موجود شد', href: '/products/test' }
  const results = await Promise.all(Array.from({ length: 20 }, () => inbox.createInboxEvent(event)))
  notificationId = results[0].id
  assert.ok(results.every((row) => row.id === notificationId))
  assert.equal(await db.userNotification.count({ where: { dedupeKey: seed } }), 1)
  const jobs = await db.backgroundJob.findMany({ where: { dedupeKey: { startsWith: `notification:${notificationId}:` } }, orderBy: { dedupeKey: 'asc' } })
  assert.deepEqual(jobs.map((job) => job.kind), ['notification.deliver', 'notification.deliver', 'notification.deliver'])
  assert.deepEqual(jobs.map((job) => JSON.parse(job.payload).channel).sort(), ['email', 'push', 'sms'])
  assert.ok(jobs.every((job) => job.status === 'QUEUED'))
  const prefix = `notification:${notificationId}:`
  const jobDb = { backgroundJob: {
    findFirst: ({ where, ...rest }) => db.backgroundJob.findFirst({ where: { ...where, dedupeKey: { startsWith: prefix } }, ...rest }),
    updateMany: ({ where, ...rest }) => db.backgroundJob.updateMany({ where: { ...where, dedupeKey: { startsWith: prefix } }, ...rest }),
    update: (args) => db.backgroundJob.update(args),
    deleteMany: ({ where }) => db.backgroundJob.deleteMany({ where: { ...where, dedupeKey: { startsWith: prefix } } }),
  } }
  let failEmail = true
  const queue = loader({
    '@/platform/database/prisma': { db: jobDb },
    '@/platform/observability/logger': { logEvent: () => undefined },
    './runtime': { runtimeOwnsBackgroundWork: () => true },
    '@/modules/notifications/server/inbox': { deliverInboxCopy: async (_id, channel) => {
      if (channel === 'email' && failEmail) { failEmail = false; throw new Error('temporary mail provider failure') }
      return { sent: true }
    } },
  })('src/modules/operations/server/queue.ts')
  assert.equal((await queue.runQueue(1000)).ran, 3)
  const delayed = await db.backgroundJob.findUnique({ where: { dedupeKey: `${prefix}email` } })
  assert.equal(delayed.status, 'QUEUED')
  assert.equal(delayed.attempts, 1)
  await db.backgroundJob.update({ where: { id: delayed.id }, data: { runAt: new Date(0) } })
  assert.equal((await queue.runQueue(1000)).ran, 1)
  const finished = await db.backgroundJob.findMany({ where: { dedupeKey: { startsWith: prefix } } })
  assert.ok(finished.every((job) => job.status === 'DONE'))
  console.log('Notification delivery PostgreSQL: concurrent dedupe, durable channel jobs and independent retry state OK')
}

main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(async () => {
  if (notificationId) await db.backgroundJob.deleteMany({ where: { dedupeKey: { startsWith: `notification:${notificationId}:` } } })
  if (userId) await db.user.delete({ where: { id: userId } })
  await db.$disconnect()
})
