const { test } = require('node:test')
require('./crm-engagement.cases.cjs')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')

const root = path.resolve(__dirname, '..')
const read = (relative) => fs.readFileSync(path.resolve(root, relative), 'utf8')
function load(relative) {
  const source = ts.transpileModule(read(relative), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', source)(require, mod, mod.exports)
  return mod.exports
}
const a = load('src/modules/automation/domain/automation.ts')
test('concurrent workers send each daily or weekly report once per Tehran schedule window', async () => {
  const sent = []
  const errors = []
  const receipts = new Set()
  const runs = []
  const waiting = new Map()
  let race = true
  const concurrentRunRead = async ({ where }) => {
    const previous = runs.find(row => row.ruleId === where.ruleId && row.subjectKey === where.subjectKey)
    if (!race) return previous
    const key = where.ruleId + ':' + where.subjectKey
    if (waiting.has(key)) waiting.get(key)()
    else await new Promise(resolve => waiting.set(key, resolve))
    return previous
  }
  const rules = ['report.daily', 'report.weekly'].map((trigger, index) => ({
    id: index + 1, name: trigger, description: '', trigger, enabled: true, wait: 9, cooldownHours: 0,
    logic: 'all', conditions: '[]',
    actions: JSON.stringify([{ type: 'email_staff', params: { to: 'operator@example.invalid', subject: trigger, text: 'Fixture' } }]),
    createdAt: new Date(0),
  }))
  const db = {
    automationRule: {
      findMany: async () => rules,
      findFirst: async ({ where }) => rules.find(row => Object.entries(where).every(([key, value]) => row[key] === value)),
      update: async () => {},
    },
    automationRun: {
      findFirst: concurrentRunRead,
      create: async ({ data }) => { runs.push({ ...data, createdAt: new Date() }) },
      deleteMany: async () => {},
    },
    automationEvent: {
      findMany: async () => [],
      findUnique: async ({ where }) => receipts.has(where.dedupeKey) ? { id: 1 } : null,
      updateMany: async () => ({ count: 0 }), count: async () => 0, deleteMany: async () => {},
      createMany: async ({ data: [entry], skipDuplicates }) => {
        assert.equal(skipDuplicates, true)
        if (receipts.has(entry.dedupeKey)) return { count: 0 }
        receipts.add(entry.dedupeKey)
        return { count: 1 }
      },
    },
    user: { count: async () => 0 }, order: { count: async () => 0, aggregate: async () => ({ _sum: { totalMinor: null } }) },
    ticket: { count: async () => 0 }, formSubmission: { count: async () => 0 },
  }
  const source = require('./connected-source-loader.cjs')({
    '@/platform/database/prisma': { db },
    '@/extensions/server/modules': {},
    '@/platform/observability/logger': { logEvent: (level, _name, { error }) => { if (level === 'error') errors.push(error?.message) } },
    '@/modules/automation/server/availability': { automationAvailable: async () => true, assertAutomationAvailable: async () => {} },
    '@/modules/settings/server': { getSettings: async () => ({}) },
    '@/modules/notifications/server/inbox': {},
    '@/modules/support/server/expert-work-wait': {},
    '@/modules/mail/server/mailer': { sendMail: async input => { sent.push(input.subject); return { ok: true } } },
    '@/modules/sms/server/sms': {},
    './daily-performance': {},
  })
  const { processAutomation, previewRule } = source('src/modules/automation/server/engine.ts')
  const saturday = new Date('2026-12-19T05:30:00Z')
  await Promise.all([processAutomation(saturday), processAutomation(saturday)])
  assert.deepEqual(errors, [])
  assert.deepEqual(sent.sort(), ['report.daily', 'report.weekly'])
  assert.equal(receipts.size, 2)
  assert.equal(runs.length, 2)
  race = false
  await processAutomation(saturday)
  await processAutomation(new Date('2026-12-20T05:30:00Z'))
  assert.deepEqual(sent.sort(), ['report.daily', 'report.daily', 'report.weekly'])
  await previewRule({ ...rules[0], conditions: [], actions: JSON.parse(rules[0].actions) }, saturday)
  assert.equal(receipts.size, 3)
  assert.equal(sent.length, 3)
})

test('performance alerts compare formatted report metrics without treating missing counts as zero', () => {
  const condition = [{ field: 'views', op: 'gte', value: '۱۲۳۴' }]
  assert.ok(a.conditionsHold(condition, 'all', {views:'۱٬۲۳۴'}, 'report.daily'))
  assert.equal(a.conditionsHold(condition, 'all', {views:'۱٬۲۳۳'}, 'report.daily'), false)
  assert.equal(a.conditionsHold([{field:'views',op:'lte',value:'0'}], 'all', {views:null}, 'report.performance'), false)
  const template = a.RECIPES.find(item=>item.id==='performance').rule
  assert.equal(template.enabled,false)
  assert.throws(()=>a.normalizeRule({...template, trigger:'report.daily'}))
  assert.throws(()=>a.normalizeRule({...template, actions:[{type:'webhook',params:{url:'https://fixture.invalid'}}]}))
  assert.throws(()=>a.normalizeRule({...template, actions:[...template.actions,...template.actions]}))
  assert.deepEqual(a.normalizeRule({...template,actions:[{type:'telegram_performance',params:{owner:'3'}}]}).actions[0].params,{})
})
const rule = (extra = {}) => ({ name: 'R', trigger: 'form.submitted', actions: [{ type: 'notify_user', params: { title: 'سلام {user_name}' } }], ...extra })
const refuses = (input, pattern) => assert.throws(() => a.normalizeRule(input), (error) => error instanceof a.AutomationError && pattern.test(error.message))

test('every ready-made rule is valid as it is', () => {
  assert.ok(a.RECIPES.length >= 10)
  for (const recipe of a.RECIPES) assert.doesNotThrow(() => a.normalizeRule(recipe.rule), recipe.id)
  for (const trigger of a.TRIGGERS) assert.ok(['event', 'scan', 'schedule'].includes(trigger.kind), trigger.id)
})

test('a rule needs a name, a known trigger and at least one action', () => {
  refuses(rule({ name: ' ' }), /نام قانون/)
  refuses(rule({ trigger: 'nope' }), /رویداد شروع/)
  refuses(rule({ actions: [] }), /دست‌کم یک اقدام/)
  refuses(rule({ actions: [{ type: 'rm_rf', params: {} }] }), /ناشناخته/)
})

test('conditions only use what the trigger knows; numbers only compare numbers', () => {
  refuses(rule({ conditions: [{ field: 'password', op: 'eq', value: 'x' }] }), /ندارد/)
  refuses(rule({ conditions: [{ field: 'form_slug', op: 'gte', value: '3' }] }), /عدد نیست/)
  const ok = a.normalizeRule(rule({ conditions: [{ field: 'amount', op: 'gte', value: '100' }, { field: 'form_slug', op: 'bogus', value: 'x' }] }))
  assert.equal(ok.conditions[1].op, 'eq', 'an unknown operator falls back to equals')
})

test('actions must fit the trigger and carry what they need', () => {
  refuses(rule({ trigger: 'stock.low', actions: [{ type: 'notify_user', params: { title: 't' } }] }), /کاربری می‌خواهد/)
  refuses(rule({ trigger: 'ticket.opened', actions: [{ type: 'assign_form', params: {} }] }), /جور نیست/)
  refuses(rule({ actions: [{ type: 'webhook', params: { url: 'http://example.com/x' } }] }), /https/)
  refuses(rule({ actions: [{ type: 'webhook', params: { url: 'https://u:p@example.com/x' } }] }), /https/)
  refuses(rule({ actions: [{ type: 'discount_user', params: { percent: '95', days: '7', text: '{code}' } }] }), /۱ تا ۹۰/)
  refuses(rule({ actions: [{ type: 'discount_user', params: { percent: '10', days: '7', text: 'بدون کد' } }] }), /\{code\}/)
  refuses(rule({ actions: [{ type: 'email_staff', params: { to: 'not-mail', subject: 's', text: 't' } }] }), /ایمیل/)
  refuses(rule({ actions: [{ type: 'notify_user', params: { title: 't', href: 'https://evil.example' } }] }), /مسیر سایت/)
  refuses(rule({ actions: [{ type: 'notify_user', params: { title: 't', href: '//evil.example' } }] }), /مسیر سایت/)
  refuses(rule({ actions: [{ type: 'notify_staff', params: { to: 'managers' } }] }), /عنوان/)
  const staff = a.normalizeRule(rule({ actions: [{ type: 'notify_staff', params: { to: 'everyone', title: 't' } }] }))
  assert.equal(staff.actions[0].params.to, 'managers', 'an unknown audience falls back to the managers')
})

test('limits: waits are clamped, lists are capped, control characters are dropped', () => {
  const scan = a.normalizeRule({ name: 'x\u0000y', trigger: 'ticket.waiting', wait: 100000, actions: [{ type: 'notify_staff', params: { to: 'support', title: 't' } }] })
  assert.equal(scan.name, 'xy')
  assert.equal(scan.wait, a.triggerOf('ticket.waiting').wait.max)
  const many = a.normalizeRule(rule({ actions: Array.from({ length: 20 }, () => ({ type: 'notify_user', params: { title: 't' } })) }))
  assert.equal(many.actions.length, 8)
})

test('conditions: all or any, case-insensitive text, numbers as numbers', () => {
  const facts = { form_slug: 'Visa-Pay', amount: 250 }
  assert.equal(a.conditionsHold([], 'all', facts), true)
  assert.equal(a.conditionsHold([{ field: 'form_slug', op: 'eq', value: 'visa-pay' }], 'all', facts), true)
  assert.equal(a.conditionsHold([{ field: 'amount', op: 'gte', value: '300' }, { field: 'form_slug', op: 'contains', value: 'visa' }], 'all', facts), false)
  assert.equal(a.conditionsHold([{ field: 'amount', op: 'gte', value: '300' }, { field: 'form_slug', op: 'contains', value: 'visa' }], 'any', facts), true)
  assert.equal(a.conditionsHold([{ field: 'missing', op: 'lte', value: '5' }], 'all', facts), false, 'a missing number never passes')
})

test('messages fill tags and never show a raw or unknown tag', () => {
  assert.equal(a.renderMessage('سلام {user_name}، {nope}کد {code}', { user_name: 'علی', code: 'MC1' }), 'سلام علی، کد MC1')
  assert.equal(a.renderMessage('{__proto__}{constructor}', {}), '')
})

test('a rule runs once per event, once per subject for a scan, again only after its cooldown', () => {
  const now = new Date('2026-10-14T10:00:00Z'), hourAgo = new Date(now.getTime() - 3_600_000)
  assert.equal(a.mayRunAgain(null, 0, 'scan', now), true)
  assert.equal(a.mayRunAgain(hourAgo, 0, 'scan', now), false)
  assert.equal(a.mayRunAgain(hourAgo, 2, 'scan', now), false)
  assert.equal(a.mayRunAgain(hourAgo, 1, 'scan', now), true)
  assert.equal(a.mayRunAgain(hourAgo, 0, 'event', now), true)
})

test('run subjects read as words', () => {
  assert.equal(a.subjectLabel('ticket:10:1791952394362'), 'تیکت #10')
  assert.equal(a.subjectLabel('form:44'), 'درخواست #44')
  assert.equal(a.subjectLabel('site:report.daily:2026-10-14'), 'گزارش سایت')
  assert.equal(a.subjectLabel('odd'), 'odd')
})

test('the engine is wired: permission, scheduler, events, safeguards', () => {
  assert.match(read('src/modules/identity/rbac.ts'), /CORE_ADDED_LATER[^\n]*'automation\.manage'/)
  assert.match(read('src/modules/notifications/server/jobs-scheduler.ts'), /processAutomation/)
  const engine = read('src/modules/automation/server/engine.ts')
  assert.match(engine, /item\.trigger === event\.name && since\.get\(item\.id!\)! <= event\.createdAt\.getTime\(\)/, 'a rule never answers an event older than itself')
  assert.match(engine, /dedupeKey: null, processedAt: null, needsReviewAt: null/ , 'generic event processing excludes CRM receipts and quarantined events')
  assert.match(engine, /effectStartedAt: \{ not: null \}, leaseExpiresAt: \{ lte: wallNow \}/, 'expired possibly-started effects are quarantined')
  assert.match(engine, /effectStartedAt: null, leaseToken: event\.leaseToken, leaseExpiresAt: event\.leaseExpiresAt/, 'only no-effect events can be reclaimed with a compare-and-set lease')
  assert.match(engine, /leaseExpiresAt: \{ gt: now \}/, 'actions require a live token-fenced lease')
  assert.match(engine, /leaseExpiresAt: \{ gt: new Date\(\) \}, processedAt: null/, 'completion requires the current lease')
  assert.match(engine, /needsReviewAt: failedAt[\s\S]*ACTION_FAILED_AFTER_EFFECT/, 'ambiguous action failures require durable review')
  assert.match(read('src/modules/automation/server/http/admin.ts'), /automation\.manage/)
  assert.match(read('src/modules/billing/server/billing.ts'), /emitAutomation\('order\.paid'/)
  assert.match(read('src/modules/forms/server/service.ts'), /emitAutomation\(name, `form:/)
  assert.match(read('src/modules/identity/server/http/register/route.ts'), /emitAutomation\('user\.registered'/)
  assert.match(read('src/modules/support/server/create-ticket.ts'), /emitAutomation\('ticket\.opened'/, 'the canonical ticket creation service announces new tickets')
})
