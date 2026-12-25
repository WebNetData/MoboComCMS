const assert = require('node:assert/strict')
const { setTimeout: delay } = require('node:timers/promises')
const { performance } = require('node:perf_hooks')
const { createServer } = require('node:net')
const { once } = require('node:events')
const { PrismaClient } = require('@prisma/client')
const { simpleParser } = require('mailparser')
const sourceLoader = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test|check/i)
const db = new PrismaClient()
const leaseKey = { key: 'lease.jobs.automation' }
const smtpKey = { key: 'mail.smtp.v1' }
const recipient = 'scheduler-fixture@example.invalid'
const realTimers = process.argv.includes('--real-timers')
const delivered = []
const sockets = new Set()
let receiver
const errors = []
const passes = []
const ruleIds = []
let scheduledAt
let load
const settings = () => load('src/modules/settings/server.ts')
load = sourceLoader({
  '@/platform/database/prisma': { db },
  '@/modules/settings/server': {
    acquireLease: async (name, ttl) => name === 'jobs.automation' && settings().acquireLease(name, ttl),
    getSettings: () => settings().getSettings(),
    readJsonSetting: (...args) => settings().readJsonSetting(...args),
  },
  '@/modules/automation/server/engine': {
    processAutomation: async () => {
      try {
        await load('src/modules/automation/server/engine.ts').processAutomation(scheduledAt)
      } finally {
        passes.push(scheduledAt.toISOString())
      }
    },
  },
  '@/platform/observability/logger': {
    logEvent: (level, event) => { if (level === 'error') errors.push(event) },
  },
})

async function startReportReceiver() {
  receiver = createServer(socket => {
    sockets.add(socket)
    socket.once('close', () => sockets.delete(socket))
    socket.setEncoding('utf8')
    socket.on('error', () => socket.destroy())
    let pending = ''
    let message = null
    let destination = ''
    const reply = text => socket.write(text + '\r\n')
    reply('220 reports.fixture.invalid ESMTP')
    socket.on('data', chunk => {
      pending += chunk
      let end
      while ((end = pending.indexOf('\r\n')) !== -1) {
        const line = pending.slice(0, end)
        pending = pending.slice(end + 2)
        if (message) {
          if (line === '.') {
            delivered.push({ destination, raw: message.join('\r\n') })
            message = null
            reply('250 accepted by isolated fixture')
          } else message.push(line.startsWith('..') ? line.slice(1) : line)
        } else if (/^(?:EHLO|HELO) /i.test(line)) reply('250 reports.fixture.invalid')
        else if (/^MAIL FROM:/i.test(line)) reply('250 sender accepted')
        else if (/^RCPT TO:/i.test(line)) {
          destination = /^RCPT TO:<([^>]+)>$/i.exec(line)?.[1] || ''
          reply(destination === recipient ? '250 receiver accepted' : '550 unknown receiver')
        } else if (line === 'DATA' && destination === recipient) {
          message = []
          reply('354 end with a dot')
        } else if (line === 'QUIT') socket.end('221 closing\r\n')
        else reply('500 unsupported command')
      }
    })
  })
  receiver.listen(0, '127.0.0.1')
  await once(receiver, 'listening')
  return receiver.address().port
}

function registerTimers(start) {
  const saved = [globalThis.setTimeout, globalThis.setInterval]
  const callbacks = []
  const capture = (kind, callback, ms) => {
    callbacks.push({ kind, callback, ms })
    return { unref() {} }
  }
  try {
    globalThis.setTimeout = (handler, ms) => capture('startup', handler, ms)
    globalThis.setInterval = (handler, ms) => capture('interval', handler, ms)
    start()
    start()
    assert.deepEqual(callbacks.map(({ kind, ms }) => [kind, ms]), [['startup', 20000], ['interval', 60000]])
    return callbacks.map(({ callback }) => callback)
  } finally {
    [globalThis.setTimeout, globalThis.setInterval] = saved
  }
}

async function tick(callback, at, expectedPasses) {
  scheduledAt = new Date(at)
  const before = globalThis.jobsTick
  callback()
  for (let count = 0; count < 300 && (globalThis.jobsBusy.size || passes.length !== expectedPasses); count++) await delay(20)
  assert.equal(globalThis.jobsTick, before + 1)
  assert.equal(globalThis.jobsBusy.size, 0)
  assert.equal(passes.length, expectedPasses)
  assert.deepEqual(errors, [])
}

async function assertDeliveries(expected) {
  const parsed = await Promise.all(delivered.map(async receipt => {
    assert.equal(receipt.destination, recipient)
    const mail = await simpleParser(receipt.raw)
    assert.match(mail.text, /[۰-۹]/)
    assert.ok(mail.messageId)
    return { subject: mail.subject, messageId: mail.messageId }
  }))
  assert.deepEqual(parsed.map(mail => mail.subject).sort(), [...expected].sort())
  const mailLog = await db.mailLog.findMany({ where: { source: 'automation', toAddress: recipient },
    select: { subject: true, messageId: true, status: true } })
  assert.deepEqual(mailLog.sort((a, b) => a.messageId.localeCompare(b.messageId)),
    parsed.map(mail => ({ ...mail, status: 'SENT' })).sort((a, b) => a.messageId.localeCompare(b.messageId)))
  const runs = await db.automationRun.findMany({ where: { ruleId: { in: ruleIds } }, select: { status: true } })
  assert.deepEqual(runs.map(run => run.status), expected.map(() => 'DONE'))
  const receipts = await db.automationEvent.findMany({
    where: { OR: ruleIds.map(id => ({ dedupeKey: { startsWith: `schedule:${id}:` } })) },
    select: { processedAt: true },
  })
  assert.equal(receipts.length, expected.length)
  assert.ok(receipts.every(receipt => receipt.processedAt))
}

async function checkRealTimers(startJobScheduler) {
  const saturday = '2026-12-19T05:30:00Z'
  const sunday = '2026-12-20T05:30:00Z'
  const start = performance.now()
  const waitForTick = async (count, earliest, passCount) => {
    while (globalThis.jobsTick < count || globalThis.jobsBusy.size || passes.length !== passCount) {
      assert.ok(performance.now() - start < earliest + 25_000, 'scheduler did not reach the expected tick')
      await delay(50)
    }
    assert.equal(globalThis.jobsTick, count)
    assert.ok(performance.now() - start >= earliest - 250, 'scheduler fired before its configured interval')
    assert.deepEqual(errors, [])
  }
  scheduledAt = new Date(saturday)
  startJobScheduler()
  await waitForTick(1, 20_000, 1)
  await assertDeliveries(['report.daily', 'report.weekly'])
  await waitForTick(2, 60_000, 1)
  await assertDeliveries(['report.daily', 'report.weekly'])
  scheduledAt = new Date(sunday)
  await waitForTick(3, 120_000, 2)
  assert.deepEqual(passes, [new Date(saturday).toISOString(), new Date(sunday).toISOString()])
  await assertDeliveries(['report.daily', 'report.weekly', 'report.daily'])
  console.log('Admin report timers: startup, first interval lease denial, next interval delivery, and three matching SMTP/MailLog receipts passed')
}

async function main() {
  assert.equal(await db.automationRule.count({ where: { enabled: true } }), 0, 'use an isolated database without active rules')
  assert.equal(await db.setting.findUnique({ where: leaseKey }), null, 'use a disposable scheduler lease')
  assert.equal(await db.setting.findUnique({ where: smtpKey }), null, 'use disposable mail settings')
  const port = await startReportReceiver()
  await db.setting.create({ data: { ...smtpKey, value: JSON.stringify({
    enabled: true, mode: 'smtp', host: '127.0.0.1', port, security: 'none', fromEmail: 'reports@fixture.invalid',
  }) } })
  const { saveRule } = load('src/modules/automation/server/engine.ts')
  for (const trigger of ['report.daily', 'report.weekly']) {
    const saved = await saveRule({
      name: trigger, trigger, enabled: true, wait: 9, logic: 'all', cooldownHours: 0,
      actions: [{ type: 'email_staff', params: { to: recipient, subject: trigger, text: '{orders} · {new_users}' } }],
    })
    ruleIds.push(saved.id)
  }

  const { startJobScheduler } = load('src/modules/notifications/server/jobs-scheduler.ts')
  process.env.BACKGROUND_JOBS = 'false'
  startJobScheduler()
  assert.equal(globalThis.jobsTimer, undefined)
  process.env.BACKGROUND_JOBS = 'true'
  if (realTimers) {
    await checkRealTimers(startJobScheduler)
    return
  }
  const [boot, interval] = registerTimers(startJobScheduler)
  const expireLease = () => db.setting.update({ where: leaseKey, data: { value: '1970-01-01T00:00:00.000Z' } })
  await tick(boot, '2026-12-19T05:29:00Z', 1)
  await assertDeliveries([])
  await tick(interval, '2026-12-19T05:30:00Z', 1)
  await assertDeliveries([])
  await expireLease()
  await tick(interval, '2026-12-19T05:31:00Z', 2)
  await assertDeliveries(['report.daily', 'report.weekly'])
  await expireLease()
  await tick(interval, '2026-12-19T05:32:00Z', 3)
  await assertDeliveries(['report.daily', 'report.weekly'])
  await expireLease()
  await tick(interval, '2026-12-20T05:30:00Z', 4)
  await assertDeliveries(['report.daily', 'report.weekly', 'report.daily'])
  console.log('Admin reports: three SMTP deliveries and matching MailLog receipts, scheduler lease, Saturday daily/weekly, Sunday daily and duplicate suppression passed')
}

const originalBackgroundJobs = process.env.BACKGROUND_JOBS
main().finally(async () => {
  if (realTimers) clearInterval(globalThis.jobsTimer)
  try {
    if (ruleIds.length) {
      await db.automationEvent.deleteMany({ where: { OR: ruleIds.map(id => ({ dedupeKey: { startsWith: `schedule:${id}:` } })) } })
      await db.automationRule.deleteMany({ where: { id: { in: ruleIds } } })
      await db.setting.deleteMany({ where: leaseKey })
    }
  } finally {
    if (originalBackgroundJobs === undefined) delete process.env.BACKGROUND_JOBS
    else process.env.BACKGROUND_JOBS = originalBackgroundJobs
    for (const key of ['jobsTimer', 'jobsBusy', 'jobsTick']) delete globalThis[key]
    if (receiver) {
      for (const socket of sockets) socket.destroy()
      await new Promise(resolve => receiver.close(resolve))
      await db.mailLog.deleteMany({ where: { source: 'automation', toAddress: recipient } })
      await db.setting.deleteMany({ where: smtpKey })
    }
    await db.$disconnect()
  }
}).catch(error => {
  console.error(error)
  process.exitCode = 1
})
