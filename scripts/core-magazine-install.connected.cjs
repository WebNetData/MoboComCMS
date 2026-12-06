// This suite installs a first owner and must use its own unseeded PostgreSQL database.
const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const { existsSync, mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

const database = new URL(process.env.DATABASE_URL)
assert.equal(database.protocol, 'postgresql:')
assert.match(database.pathname, /^\/mobocom_core_magazine_test_[a-z0-9]+$/)
const db = new PrismaClient()
const config = mkdtempSync(join(tmpdir(), 'mobocom-test-install-'))
process.env.INSTALL_CONFIG_DIR = config
const load = require('./connected-source-loader.cjs')({ '@/platform/database/prisma': { db } })

async function checkInstallerRouting() {
  const unexpected = () => { throw new Error('ordinary site configuration was read during install') }
  const loadProxy = require('./connected-source-loader.cjs')({
    '@/platform/database/prisma': { db },
    '@/modules/site/server/routes': { sectionHostsOrigin: unexpected, resolvePublicRoute: unexpected },
    '@/modules/account/server/section-access': { loadSectionAccess: unexpected },
  })
  const { proxy } = loadProxy('src/proxy.ts')
  const origin = 'https://install-fixture.example.invalid'
  const respond = (pathname, init) => proxy(new NextRequest(`${origin}${pathname}`, init))
  for (const pathname of ['/install', '/installer/installer.js', '/api/install', '/fonts/Vazirmatn-Regular.ttf', '/api/health/live']) {
    const response = await respond(pathname)
    assert.equal(response.headers.get('x-middleware-next'), '1', pathname)
    assert.ok(response.headers.has('content-security-policy'), pathname)
  }
  const install = await respond('/install')
  const nonce = install.headers.get('x-middleware-request-x-nonce')
  assert.ok(nonce)
  assert.ok(install.headers.get('content-security-policy').includes(`'nonce-${nonce}'`))
  const page = await respond('/blog')
  assert.equal(page.status, 307)
  assert.equal(new URL(page.headers.get('location')).pathname, '/install')
  assert.equal((await respond('/api/public/cms')).status, 503)
  assert.equal((await respond('/api/install', { method: 'POST', headers: { origin } })).headers.get('x-middleware-next'), '1')
  assert.equal((await respond('/api/install', { method: 'POST', headers: { origin: 'https://foreign.example.invalid', 'x-forwarded-host': 'foreign.example.invalid' } })).status, 403)
  console.log('Installer routing: first-party setup, native CSP nonce, static assets and health work before site policy; foreign writes and ordinary API reads are refused.')
}

async function checkMagazineJobs(ownerId) {
  const { saveExtensionState } = load('src/extensions/server/state.ts')
  const { enqueue, runQueue } = load('src/modules/operations/server/queue.ts')
  const { queueCommentNotification } = load('src/modules/journal/server/comment-notification-intents.ts')
  const { queueReviewDecision } = load('src/modules/journal/server/review-notifications.ts')
  const author = await db.user.create({ data: { email: 'fixture-author@example.invalid', passwordHash: 'unusable-fixture' } })
  const post = await db.post.create({ data: { slug: 'fixture-published-article', title: 'نوشته آزمایشی', content: '<p>متن مقاله</p>', authorId: author.id, publishedAt: new Date(0) } })
  const comment = await db.postComment.create({ data: { postId: post.id, userId: author.id, body: 'دیدگاه آزمایشی', status: 'APPROVED' } })
  const jobs = await db.$transaction(async tx => [
    await queueCommentNotification(tx, comment.id, 'moderator'),
    await queueReviewDecision(tx, { authorId: author.id, decidedById: ownerId, postId: post.id, title: post.title, decision: 'approve' }),
  ])
  const core = await enqueue('notification.deliver', { notificationId: 2_147_483_647, channel: 'email' })
  const jobKinds = jobs.map(job => job.kind)
  const readJob = id => db.backgroundJob.findUniqueOrThrow({ where: { id } })
  await saveExtensionState('journal', { enabled: false })
  assert.equal((await runQueue(5_000, [...jobKinds, core.kind])).ran, 1, 'paused Magazine work leaves room for Core work')
  assert.equal((await readJob(core.id)).status, 'DONE')
  for (const job of jobs) assert.deepEqual(await readJob(job.id), job)
  assert.equal(await db.userNotification.count({ where: { userId: author.id } }), 0)
  assert.deepEqual(await db.post.findUniqueOrThrow({ where: { id: post.id } }), post)
  assert.deepEqual(await db.postComment.findUniqueOrThrow({ where: { id: comment.id } }), comment)

  await saveExtensionState('journal', { enabled: true })
  assert.equal((await runQueue(5_000, jobKinds)).ran, 2)
  assert.equal((await runQueue(5_000, jobKinds)).ran, 0)
  for (const job of jobs) {
    const finished = await readJob(job.id)
    assert.equal(finished.status, 'DONE')
    assert.equal(finished.attempts, 1)
  }
  const notices = await db.userNotification.findMany({ where: { userId: author.id }, select: { id: true, kind: true }, orderBy: { kind: 'asc' } })
  assert.deepEqual(notices.map(notice => notice.kind), ['COMMENT_APPROVED', 'POST_REVIEW'])
  console.log('PostgreSQL: disabled Magazine keeps both original jobs and content, Core progresses, and reactivation delivers one Inbox event per job.')
  await checkMagazineCopies(notices.map(notice => notice.id))
  await checkMagazineDigests(ownerId, author.id)
}

async function checkMagazineCopies(noticeIds) {
  const channels = ['email', 'push', 'sms']
  const dedupeKeys = noticeIds.flatMap(id => channels.map(channel => `notification:${id}:${channel}`))
  const filter = { dedupeKey: { in: dedupeKeys } }
  const calls = []
  // Only provider calls are doubled. The production dispatcher, extension state and scheduling use PostgreSQL.
  const loadCopies = require('./connected-source-loader.cjs')({
    '@/platform/database/prisma': { db },
    '@/modules/mail/server/mailer': { notifyUserEmail: async () => { calls.push('email'); return true } },
    '@/modules/push/server/push': { pushToUser: async () => { calls.push('push'); return { sent: 1 } } },
    '@/modules/sms/server/sms': { notifyUserEventResult: async () => { calls.push('sms'); return { sent: true, status: 'SENT' } } },
  })
  const { runQueue } = loadCopies('src/modules/operations/server/queue.ts')
  const { saveExtensionState } = load('src/extensions/server/state.ts')
  const originals = await db.backgroundJob.findMany({ where: filter, orderBy: { id: 'asc' } })
  assert.equal(originals.length, 6)
  await saveExtensionState('journal', { enabled: false })
  assert.equal((await runQueue(5_000, ['notification.deliver'])).ran, 6)
  assert.deepEqual(calls, [])
  const paused = await db.backgroundJob.findMany({ where: filter, orderBy: { id: 'asc' } })
  for (const [index, row] of paused.entries()) {
    assert.equal(row.id, originals[index].id)
    assert.equal(row.payload, originals[index].payload)
    assert.equal(row.status, 'QUEUED')
    assert.equal(row.attempts, 0)
    assert.ok(row.runAt > originals[index].runAt)
    assert.equal(JSON.parse(row.result).reason, 'journal-disabled')
  }

  await saveExtensionState('journal', { enabled: true })
  await db.backgroundJob.updateMany({ where: filter, data: { runAt: new Date(0) } })
  assert.equal((await runQueue(5_000, ['notification.deliver'])).ran, 6)
  assert.equal((await runQueue(5_000, ['notification.deliver'])).ran, 0)
  assert.deepEqual(calls.sort(), [...channels, ...channels].sort())
  assert.equal(await db.backgroundJob.count({ where: { ...filter, status: 'DONE', attempts: 1 } }), 6)
  console.log('PostgreSQL: six existing Magazine channel copies defer while disabled and resume once each through synthetic transports.')
}

async function checkMagazineDigests(ownerId, authorId) {
  const mail = []
  const loadDigest = require('./connected-source-loader.cjs')({
    '@/platform/database/prisma': { db },
    '@/modules/mail/server/mailer': { notifyUserEmail: async event => { mail.push(event); return true } },
  })
  const { queueInboxDigests, saveNotificationPolicy } = loadDigest('src/modules/notifications/server/policy.ts')
  const { runQueue } = loadDigest('src/modules/operations/server/queue.ts')
  const { saveExtensionState } = load('src/extensions/server/state.ts')
  await saveNotificationPolicy({ digest: { enabled: true, hour: 9 } })
  const dates = ['2026-05-01', '2026-05-02']
  for (const day of dates) {
    const createdAt = new Date(`${day}T03:00:00Z`)
    await db.userNotification.createMany({ data: [
      { kind: 'COMMENT_REPLY', titleFa: 'پاسخ مجله', userId: ownerId },
      { kind: 'TRASH_DECISION', titleFa: 'نتیجهٔ درخواست', userId: ownerId },
      { kind: 'POST_REVIEW', titleFa: 'نتیجهٔ بازبینی مجله', userId: authorId },
      { kind: 'COMMENT_APPROVED', titleFa: 'انتشار دیدگاه مجله', userId: authorId },
    ].map(row => ({ ...row, createdAt, titleEn: 'Fixture notice', href: '/dashboard/notifications', dedupeKey: `digest-fixture:${day}:${row.kind}` })) })
  }
  const fixtureNotices = () => db.userNotification.findMany({ where: { dedupeKey: { startsWith: 'digest-fixture:' } }, orderBy: { id: 'asc' } })
  const before = await fixtureNotices()
  const queueDay = day => queueInboxDigests(new Date(`${day}T06:00:00Z`))
  const digestKind = 'notification.digest'
  assert.deepEqual(await queueDay(dates[0]), { queued: 2, day: dates[0], done: true })
  await saveExtensionState('journal', { enabled: false })
  assert.equal((await runQueue(5_000, [digestKind])).ran, 2)
  const coreMail = { userId: ownerId, kind: 'INBOX_DIGEST', titleFa: '۱ اعلان خوانده‌نشده دارید', bodyFa: '• نتیجهٔ درخواست', href: '/dashboard/notifications' }
  assert.deepEqual(mail, [coreMail], 'a prior queued digest must re-read module state, recompute its count and omit Magazine titles')
  assert.deepEqual(await queueDay(dates[1]), { queued: 1, day: dates[1], done: true }, 'Magazine-only members are skipped at admission')
  assert.equal((await runQueue(5_000, [digestKind])).ran, 1)
  assert.deepEqual(mail, [coreMail, coreMail])
  assert.deepEqual(await fixtureNotices(), before)
  await saveExtensionState('journal', { enabled: true })
  assert.deepEqual(await queueDay(dates[1]), { queued: 0 }, 'already issued summaries are not replayed')
  console.log('PostgreSQL: disabling Magazine before a digest is queued or sent omits its titles and totals, retains notices, and still sends the eligible Core summary.')
}

async function main() {
  assert.equal(await db.user.count(), 0, 'use a freshly migrated database')
  await checkInstallerRouting()
  const { installSite, moduleCatalog } = load('src/modules/installer/server/setup.ts')
  const { getExtensionState } = load('src/extensions/server/state.ts')
  const initialSettings = await db.setting.findMany({ orderBy: { key: 'asc' } })
  const initialRoles = await db.role.findMany({ orderBy: { id: 'asc' } })
  const catalog = await moduleCatalog()
  const defaults = Object.fromEntries(catalog.map(({ id, defaultEnabled }) => [id, defaultEnabled]))
  assert.equal(defaults.vpn, false)
  assert.equal(defaults.reseller, false)
  assert.equal((await getExtensionState('remnawave-control')).enabled, false)
  assert.equal(defaults.journal, true)
  const modules = Object.fromEntries(catalog.map(({ id }) => [id, id === 'journal']))
  const input = {
    siteName: 'مجله آزمایشی', tagline: 'آزمون نصب', siteUrl: 'https://core-magazine.example.invalid',
    adminName: 'مدیر آزمایشی', adminEmail: 'fixture-owner@example.invalid', adminPassword: `Quartz7-${randomBytes(18).toString('hex')}`,
  }
  await assert.rejects(installSite({ ...input, modules: { ...modules, reseller: true } }), error => error.status === 409)
  assert.equal(await db.user.count(), 0)
  assert.deepEqual(await db.setting.findMany({ orderBy: { key: 'asc' } }), initialSettings)
  assert.deepEqual(await db.role.findMany({ orderBy: { id: 'asc' } }), initialRoles)
  assert.equal(existsSync(join(config, 'installed.lock')), false)

  const installed = await installSite({ ...input, modules })
  assert.equal(installed.ok, true)
  assert.deepEqual(installed.warnings, [])
  assert.equal(existsSync(join(config, 'installed.lock')), true)
  const owner = await db.user.findUniqueOrThrow({ where: { email: input.adminEmail } })
  assert.equal(owner.role, 'ADMIN')
  for (const [id, enabled] of Object.entries(modules)) assert.equal((await getExtensionState(id)).enabled, enabled, id)
  assert.equal((await db.setting.findUniqueOrThrow({ where: { key: 'brandName' } })).value, input.siteName)
  await assert.rejects(installSite({ ...input, modules }), error => error.status === 409)
  assert.equal(await db.user.count(), 1)
  console.log('PostgreSQL: inconsistent module selection leaves settings, roles and first owner untouched; retry installs only Magazine and closes the installer.')
  await checkMagazineJobs(owner.id)
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  await db.$disconnect()
  rmSync(config, { recursive: true, force: true })
})
