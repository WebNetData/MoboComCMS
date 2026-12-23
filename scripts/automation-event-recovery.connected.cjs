const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const url = new URL(process.env.DATABASE_URL)
assert.match(url.pathname, /test|check/i, 'use an isolated test database')
const db = new PrismaClient()
const stamp = 'auto-review-' + randomUUID()
const keys = []
let failUser = 0
let expireId = 0
const deliveries = []
const reports = []
const sentScheduledReports = []
const scheduled = []
let holdReportReads = false
const reportReads = new Map()
let performanceRule
const subjectKey = { startsWith: stamp + ':' }
const scopeEvents = ({ args, query }) => query({ ...args, where: { ...args.where, subjectKey } })
const dataReader = db.$extends({ query: {
  user: { async findUnique({ args, query }) {
    if (args.where.id === failUser) throw new Error('Synthetic preparation failure')
    return query(args)
  } },
  automationEvent: { findMany: scopeEvents, updateMany: scopeEvents, deleteMany: scopeEvents, count: scopeEvents },
  automationRule: { findMany: ({ args, query }) => query({ ...args, where: { ...args.where, name: stamp } }) },
  automationRun: {
    async findFirst({ args, query }) {
      const result = await query(args)
      if (holdReportReads && scheduled.some(rule => rule.id === args.where.ruleId)) {
        const key = args.where.ruleId + ':' + args.where.subjectKey
        const release = reportReads.get(key)
        if (release) release()
        else {
          let finish
          const paired = new Promise(resolve => { finish = resolve })
          reportReads.set(key, finish)
          const timer = setTimeout(finish, 5000)
          try { await paired } finally { clearTimeout(timer) }
        }
      }
      return result
    },
    deleteMany: ({ args, query }) => query({ ...args, where: { ...args.where, rule: { name: stamp } } }),
  },
} })
const load = require('./connected-source-loader.cjs')({
  '@/modules/notifications/server/telegram': { notifyTelegram: async (target,text) => { reports.push({target,text}); return true } },
  '@/platform/database/prisma': { db: dataReader },
  '@/modules/automation/server/availability': { automationAvailable: async () => true, assertAutomationAvailable: async () => {} },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, moduleGuard: async () => null },
  '@/modules/identity/server/access': { requirePerm: async (req, permission) => permission === 'automation.manage' && req.headers.get('x-fixture') === 'authorized' ? { id:1,roleId:req.headers.has('x-limited')?42:null } : null },
  '@/platform/observability/logger': { logEvent: () => {} },
  '@/modules/settings/server': { getSettings: async () => ({}) },
  '@/modules/notifications/server/inbox': { createInboxEvent: async input => {
    deliveries.push(input)
    if (expireId && input.titleFa === 'stale:one') await db.automationEvent.update({ where: { id: expireId }, data: { leaseExpiresAt: new Date(0) } })
  } },
  '@/modules/mail/server/mailer': { sendMail: async input => {
    if (input.to !== 'schedule-fixture@example.invalid') throw Error('No provider allowed')
    sentScheduledReports.push(input.subject)
    if (input.subject === 'weekly fixture') throw Error('Simulated lost provider acknowledgement')
    return { ok: true }
  } },
  '@/modules/sms/server/sms': { getSmsConfig: async () => ({}), sendSms: async () => { throw Error('No provider allowed') } },
})
const { processAutomation, saveRule, previewRule } = load('src/modules/automation/server/engine.ts')
const { GET, POST } = load('src/modules/automation/server/http/admin.ts')
const users = []
let rule
const get = id => db.automationEvent.findUniqueOrThrow({ where: { id } })
const ruleActions = ['one','two'].map(suffix => ({ type: 'notify_user', params: { title: `{probe}:${suffix}`, text: 'Fixture', href: '/dashboard' } }))
async function main() {
  const user = await db.user.create({ data: { email: stamp + '@example.invalid', passwordHash: '!' } })
  users.push(user.id)
  const origin = new Date(Date.now() - 60_000)
  rule = await db.automationRule.create({ data: { name: stamp, trigger: 'order.paid', actions: JSON.stringify(ruleActions), createdAt: origin } })
  async function event(probe, properties = {}) {
    const row = await db.automationEvent.create({ data: {
      name: 'order.paid', subjectKey: `${stamp}:${probe}`, userId: user.id, payload: JSON.stringify({ probe }), ...properties,
    } })
    keys.push(row.id)
    return row.id
  }
  const old = new Date(0)
  const pre = await event('pre', { leaseToken: 'dead-worker', leaseExpiresAt: old })
  const post = await event('post', { leaseToken: 'dead-worker', leaseExpiresAt: old, effectStartedAt: old })
  const receipt = await event('receipt', { name: 'crm.engagement.queued', dedupeKey: stamp, processedAt: old })
  await Promise.all([processAutomation(), processAutomation()])
  assert((await get(pre)).processedAt)
  assert.deepEqual(deliveries.map(row => row.titleFa), ['pre:one', 'pre:two'])
  assert.equal((await get(post)).processingError, 'EFFECT_LEASE_EXPIRED')
  assert((await get(post)).needsReviewAt)
  assert.equal((await get(receipt)).processedAt.getTime(), 0)
  assert.equal((await get(receipt)).needsReviewAt, null)

  const failed = await event('failure')
  failUser = user.id
  await processAutomation()
  const wait = await get(failed)
  assert.equal(wait.processedAt, null)
  assert.equal(wait.effectStartedAt, null)
  assert(wait.leaseExpiresAt.getTime() > Date.now())
  failUser = 0
  await db.automationEvent.update({ where: { id: failed }, data: { leaseExpiresAt: old } })
  await processAutomation()
  assert((await get(failed)).processedAt)

  expireId = await event('stale')
  await processAutomation()
  await processAutomation()
  assert((await get(expireId)).needsReviewAt)
  assert.deepEqual(deliveries.filter(row => row.titleFa.startsWith('stale:')).map(row => row.titleFa), ['stale:one'])

  const url = 'http://localhost/api/admin/automation'
  assert.equal((await GET(new NextRequest(url))).status, 403)
  const response = await GET(new NextRequest(url, { headers: { 'x-fixture': 'authorized' } }))
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  const { recovery } = await response.json()
  assert.equal(recovery.needsReview, 2)
  assert.deepEqual(recovery.recent.map(row => row.id).sort(), [post, expireId].sort())
  assert.deepEqual(Object.keys(recovery.recent[0]).sort(), ['id', 'name', 'needsReviewAt', 'processingError'])
  const performance = {name:stamp,trigger:'report.performance',wait:9,enabled:true,actions:[{type:'telegram_performance',params:{owner:'3'}}]}
  await assert.rejects(saveRule(performance))
  const owner = await db.user.create({data:{email:stamp+'-owner@example.invalid',passwordHash:'!',role:'ADMIN',status:'ACTIVE',telegramId:'101010101'}})
  users.push(owner.id)
  performanceRule = await saveRule(performance,owner.id)
  assert.equal(performanceRule.actions[0].params.owner,String(owner.id))
  const limited = { 'x-fixture':'authorized', 'x-limited':'1', 'Content-Type':'application/json',Origin:'http://localhost' }
  const scoped = await (await GET(new NextRequest(url,{headers:limited}))).json()
  assert.ok(!scoped.rules.some(item=>item.id===performanceRule.id))
  assert.ok(!scoped.triggers.some(item=>item.id==='report.performance'))
  for(const payload of [performance,{op:'preview',rule:{...performance,trigger:' report.performance '}},{op:'toggle',id:performanceRule.id},{op:'delete',id:performanceRule.id}]){
    assert.equal((await POST(new NextRequest(url,{method:'POST',headers:limited,body:JSON.stringify(payload)}))).status,403)
  }
  const clock=new Date('2034-01-10T05:30:00.000Z')
  const sample=await previewRule(performance,clock)
  assert.equal(sample.sample[0].facts.day,'2034-01-09')
  assert.equal(sample.sample[0].facts.views_drop,null)
  assert.equal(reports.length,0)
  await Promise.all([processAutomation(clock),processAutomation(clock)])
  await processAutomation(clock)
  assert.equal(reports.length,1)
  assert.equal(reports[0].target,'101010101')
  assert.ok(reports[0].text.includes('2034-01-09'))
  await db.user.update({where:{id:owner.id},data:{role:'USER'}})
  await processAutomation(new Date(+clock+86400000))
  assert.equal(reports.length,1)
  for (const period of ['daily', 'weekly']) {
    scheduled.push(await saveRule({
      name: stamp, trigger: 'report.' + period, wait: 9, enabled: true,
      actions: [{ type: 'email_staff', params: { to: 'schedule-fixture@example.invalid', subject: period + ' fixture', text: 'Synthetic report' } }],
    }))
  }
  const saturday = new Date('2026-12-19T05:30:00Z')
  holdReportReads = true
  try { await Promise.all([processAutomation(saturday), processAutomation(saturday)]) } finally { holdReportReads = false }
  await processAutomation(saturday)
  assert.deepEqual(sentScheduledReports.sort(), ['daily fixture', 'weekly fixture'])
  for (const [report, status] of scheduled.map((report, index) => [report, index ? 'FAILED' : 'DONE'])) {
    const subject = 'site:' + report.trigger + ':2026-12-19'
    const claim = await db.automationEvent.findUniqueOrThrow({ where: { dedupeKey: 'schedule:' + report.id + ':' + subject } })
    assert.equal(claim.subjectKey, subject)
    assert.ok(claim.processedAt)
    const runs = await db.automationRun.findMany({ where: { ruleId: report.id, subjectKey: subject } })
    assert.deepEqual(runs.map(row => row.status), [status])
  }
  console.log('PostgreSQL schedules: each daily and weekly report claimed once; ambiguous delivery recorded without replay.')
  console.log('PostgreSQL engine: recovered untouched work, quarantined possible effects, fenced later actions, retained CRM receipts.')
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.automationEvent.deleteMany({ where: { id: { in: keys } } })
    if (performanceRule) {
      await db.automationEvent.deleteMany({where:{dedupeKey:{startsWith:'performance:'+performanceRule.id+':'}}})
      await db.automationRule.delete({where:{id:performanceRule.id}})
    }
    for (const report of scheduled) {
      await db.automationEvent.deleteMany({ where: { dedupeKey: { startsWith: 'schedule:' + report.id + ':' } } })
      await db.automationRule.delete({ where: { id: report.id } })
    }
    if (rule) await db.automationRule.delete({ where: { id: rule.id } })
    await db.user.deleteMany({ where: { id: { in: users } } })
  } finally { await db.$disconnect() }
})
