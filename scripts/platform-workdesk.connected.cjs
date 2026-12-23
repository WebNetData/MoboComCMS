// Read-only workdesk composition against disposable database fixtures.
const assert = require('node:assert/strict')
const client = require(process.env.WORKDESK_TEST_CLIENT || '@prisma/client')
const { PrismaClient } = client
const { NextRequest } = require('next/server')
assert(/test|check/i.test(new URL(process.env.DATABASE_URL).pathname), 'disposable test database required')

const db = new PrismaClient()
const stamp = `workdesk-${Date.now().toString(36)}`
const securityPolicyKey = 'security.policy.v1'
const userIds = [], roleIds = [], formIds = [], ticketIds = [], departmentSlugs = []
const jobIds = []
let viewer = null, storeDisabled = false, capturedStoreScope = null, cacheReads = 0
let backupStatus = 'failed'
let notificationReads = 0, notificationUnavailable = false
// Pin both SQL readers to the same instant to test exact millisecond cutoffs.
const notificationNow = new Date('2040-06-21T01:30:00.000Z')
const load = require('./connected-source-loader.cjs')({
  '@prisma/client': client,
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  'next-auth/jwt': { getToken: async () => viewer ? { uid: viewer.id, authAt: new Date().toISOString() } : null },
  '@/extensions/server/modules': {
    moduleGuard: async id => id === 'store' && storeDisabled ? new Response(null, { status: 404 }) : null,
    isModuleEnabled: async id => id !== 'store' || !storeDisabled,
  },
  '@/modules/store/server/orders': { adminOrders: async (_input, scope) => {
    capturedStoreScope = scope
    return { total: 1, orders: [{ id: 901, customer: { name: 'Fixture buyer' }, preview: [{ name: 'Fixture item' }], createdAt: new Date(), assigneeId: scope.manager ? null : scope.actorId }] }
  } },
  '@/platform/cache/kv': { kvHealth: async () => {
    cacheReads++
    return { backend: 'memory', configured: true, degraded: true, lastError: 'private-cache-failure' }
  } },
  '@/modules/notifications/server/backup-status': {
    backupHealth: async () => ({ status: backupStatus, scheduler: true, enabled: true, latestAt: null, restoreTest: 'unknown' }),
    unavailableBackupHealth: () => ({ status: 'unavailable', scheduler: true, enabled: false, latestAt: null, restoreTest: 'unknown' }),
  },
})
const notificationPolicy = load('src/modules/notifications/server/policy.ts')
const { recentNotificationDeliveryFailureCount, deliveryFailureQueue } = notificationPolicy
notificationPolicy.recentNotificationDeliveryFailureCount = async () => {
  notificationReads++
  if (notificationUnavailable) throw new Error('private-notification-failure')
  return recentNotificationDeliveryFailureCount(notificationNow)
}
notificationPolicy.deliveryFailureQueue = params => deliveryFailureQueue(params, notificationNow)
const notificationApi = load('src/modules/notifications/server/http/admin/policy/route.ts')
const workdesk = load('src/modules/reporting/server/workdesk.ts')
const api = load('src/modules/reporting/server/http/admin/workdesk/route.ts')
const { workdeskImmediateActions } = load('src/modules/reporting/server/immediate-actions.ts')

async function user(label, permissions, { twoFactor = true } = {}) {
  const role = await db.role.create({ data: { name: `${stamp}-${label}`, permissions } })
  roleIds.push(role.id)
  const row = await db.user.create({ data: {
    name: label, email: `${stamp}-${label}@example.invalid`, passwordHash: 'fixture-only', role: 'ADMIN', roleId: role.id,
    totpSecret: twoFactor ? 'fixture-only' : '', totpEnabledAt: twoFactor ? new Date() : null,
  } })
  userIds.push(row.id)
  return { ...row, roleRef: { permissions } }
}

async function notificationJob(label, offsetMs, {
  status = 'FAILED', kind = 'notification.deliver', attempts = 0, channel = 'email',
} = {}) {
  const job = await db.backgroundJob.create({ data: {
    kind, status, attempts,
    dedupeKey: `${stamp}-${label}`,
    payload: JSON.stringify({ channel, recipient: 'private-worker-recipient' }),
    createdAt: new Date(+notificationNow + offsetMs),
    lastError: 'private-worker-error',
  } })
  jobIds.push(job.id)
  return job.id
}

async function main() {
  const policyWhere = { key: securityPolicyKey }
  const savedPolicy = await db.setting.findUnique({ where: policyWhere })
  let policyUpdated = false
  try {
    const handler = await user('handler', 'forms.handle,tickets.handle,store.orders.handle')
    const colleague = await user('colleague', 'forms.handle,tickets.handle,store.orders.handle')
    const manager = await user('manager', 'cms.pages,forms.handle,tickets.handle,tickets.departments.manage,orders.manage')
    const journalOnly = await user('magazine-only', 'cms.posts')
    const system = await user('system', 'settings.manage')
    const pendingTwoFactor = await user('pending-two-factor', 'settings.manage', { twoFactor: false })

    const form = await db.siteForm.create({ data: { slug: `${stamp}-form`, title: 'Fixture repair', published: true, settings: JSON.stringify({ handlers: [handler.id] }) } })
    formIds.push(form.id)
    const ownAnswer = await db.formSubmission.create({ data: { formId: form.id, data: '[]', stage: 'OPEN', assigneeId: handler.id } })
    const colleagueAnswer = await db.formSubmission.create({ data: { formId: form.id, data: '[]', stage: 'OPEN', assigneeId: colleague.id } })

    const department = await db.ticketDepartment.create({ data: { slug: `${stamp.slice(0, 20).toUpperCase()}_OPS`, nameFa: 'Fixture', nameEn: 'Fixture', roleIds: JSON.stringify([handler.roleId, manager.roleId]) } })
    departmentSlugs.push(department.slug)
    const slaDueAt = new Date(Date.now() - 60_000)
    const ownTicket = await db.ticket.create({ data: { userId: handler.id, subject: `${stamp} own`, department: department.slug, assignedToId: handler.id, slaDueAt } })
    const colleagueTicket = await db.ticket.create({ data: { userId: handler.id, subject: `${stamp} held`, department: department.slug, assignedToId: colleague.id, slaDueAt } })
    ticketIds.push(ownTicket.id, colleagueTicket.id)

    const req = new NextRequest('http://localhost/api/admin/workdesk')
    assert.equal((await api.GET(req)).status, 403, 'guest has no day view')
    viewer = handler
    const scoped = await workdesk.adminWorkdesk(req)
    const response = await api.GET(req)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('cache-control'), /no-store/)
    const summary = await response.json()
    assert.equal(summary.memberId, handler.id)
    assert.deepEqual(summary.immediate, { items: [{ id: 'support-response', href: '/admin/tickets?sla=attention', count: 1, tone: 'warning' }], incomplete: false })
    assert.equal(cacheReads, 0, 'queue permission cannot poll or view system health')
    const formQueue = scoped.find((queue) => queue.key === 'forms')
    const supportQueue = scoped.find((queue) => queue.key === 'support')
    assert.equal(formQueue.available, true)
    assert.deepEqual(formQueue.items.map((item) => item.id), [String(ownAnswer.id)], 'Forms includes only the assigned handler’s work')
    assert.equal(formQueue.count, 1)
    assert.equal(supportQueue.available, true)
    assert.deepEqual(supportQueue.items.map((item) => item.id), [String(ownTicket.id)], 'Support excludes work held by another agent')
    assert.deepEqual(capturedStoreScope, { actorId: handler.id, manager: false }, 'Store owner receives actor-scoped work visibility')
    const custom = await db.formSubmission.create({ data: { formId: form.id, data: '[{"value":"private-answer"}]', secrets: 'private-lock', stage: 'DIAGNOSING', assigneeId: handler.id } })
    await db.formSubmission.create({ data: { formId: form.id, data: '[]', stage: 'OPEN', payStatus: 'UNPAID', amountMinor: 100n, currency: 'IRT' } })
    const extended = (await workdesk.adminWorkdesk(req)).find(queue => queue.key === 'forms')
    assert.equal(extended.count, 2, 'custom active stages are included and unpaid work is excluded')
    assert(extended.items.some(item => item.id === String(custom.id)))
    assert(!JSON.stringify(extended).includes('private-'), 'summary never reads or projects form answers and locks')

    viewer = journalOnly
    const journalScoped = await workdesk.adminWorkdesk(req)
    assert.deepEqual(journalScoped.filter(queue => queue.available).map(queue => queue.key), ['journal'], 'Magazine permission exposes only the Journal queue')
    assert.deepEqual((await (await api.GET(req)).json()).immediate, { items: [], incomplete: false })
    assert.equal(cacheReads, 0, 'magazine staff cannot read operations health')

    viewer = manager
    const managed = await workdesk.adminWorkdesk(req)
    assert.ok(managed.find((queue) => queue.key === 'support').items.some((item) => item.id === String(colleagueTicket.id)), 'department manager may see colleague-held tickets')
    assert.deepEqual(capturedStoreScope, { actorId: manager.id, manager: true }, 'Store manager keeps the owner’s manager scope')
    assert.equal((await (await api.GET(req)).json()).immediate.items.find(item => item.id === 'support-response').count, 2)

    viewer = system
    const empty = (await (await api.GET(req)).json()).immediate
    assert.equal(empty.incomplete, false)
    assert(!empty.items.some(item => item.id === 'notification-failures'), 'zero failures do not create an action')

    const day = 86_400_000
    const lowerBound = await notificationJob('lower-bound', -day)
    const upperBound = await notificationJob('upper-bound', 0, { channel: 'push' })
    await notificationJob('expired', -day - 1)
    await notificationJob('future', 1)
    await notificationJob('retrying', -1, { status: 'QUEUED', attempts: 2 })
    await notificationJob('sent', -1, { status: 'DONE' })
    await notificationJob('digest', -1, { kind: 'notification.digest' })
    const stalled = await db.backgroundJob.create({ data: { status: 'RUNNING', kind: 'notification.deliver', dedupeKey: `${stamp}-stalled`, lockedAt: new Date(Date.now() - 11 * 60_000) } })
    jobIds.push(stalled.id)

    const notificationReq = new NextRequest('http://localhost/api/admin/notifications?view=failures&days=1&state=FAILED')
    const readsBeforeDenial = notificationReads
    viewer = handler
    const scopedActions = (await (await api.GET(req)).json()).immediate
    assert(scopedActions.items.some(item => item.id === 'support-response'))
    assert(!scopedActions.items.some(item => item.id === 'notification-failures'))
    assert.equal(notificationReads, readsBeforeDenial, 'staff without settings permission do not poll notification failures')
    assert.equal((await notificationApi.GET(notificationReq)).status, 403)

    const requiredPolicy = { value: JSON.stringify({ requireAdmin2fa: true }) }
    await db.setting.upsert({ where: policyWhere, create: { ...policyWhere, ...requiredPolicy }, update: requiredPolicy })
    policyUpdated = true
    load('src/modules/identity/server/access.ts').clearAdminPolicyCache()
    viewer = pendingTwoFactor
    const setupRequired = await api.GET(req)
    assert.equal(setupRequired.status, 200)
    const setupActions = (await setupRequired.json()).immediate
    assert(setupActions.items.some(item => item.id === 'jobs'), 'existing operations scope is preserved before two-factor setup')
    assert(!setupActions.items.some(item => item.id === 'notification-failures'))
    assert.equal(notificationReads, readsBeforeDenial, 'the report setup gate prevents the notification failure read')
    assert.equal((await notificationApi.GET(notificationReq)).status, 403)

    viewer = system
    const systemReport = await (await api.GET(req)).json()
    assert(systemReport.immediate.items[0].id === 'jobs' && systemReport.immediate.items[0].count >= 1)
    assert.equal(systemReport.immediate.items[0].href, '/admin/monitoring#monitoring-jobs')
    assert(systemReport.immediate.items.some(item => item.id === 'backup-failed' && item.tone === 'danger' && item.href === '/admin/telegram#server-backups'))
    assert(systemReport.immediate.items.some(item => item.id === 'cache' && item.href === '/admin/monitoring#monitoring-actions-title'))
    assert(systemReport.immediate.items.some(item => item.id === 'stalled' && item.count >= 1 && item.tone === 'warning'))
    assert(!systemReport.immediate.items.some(item => item.id === 'support-response'))
    const notificationAction = systemReport.immediate.items.find(item => item.id === 'notification-failures')
    assert.deepEqual(notificationAction, {
      id: 'notification-failures', href: '/admin/notifications?days=1&state=FAILED#notification-failures',
      tone: 'warning', count: 2,
    })
    const notificationResponse = await notificationApi.GET(notificationReq)
    assert.equal(notificationResponse.status, 200)
    assert.match(notificationResponse.headers.get('cache-control'), /private, no-store/)
    const notificationReport = await notificationResponse.json()
    assert.equal(notificationReport.total, notificationAction.count)
    assert.deepEqual(notificationReport.failures.map(row => row.id), [upperBound, lowerBound], 'the report includes both inclusive UTC boundaries and excludes retries and other job kinds')
    assert(!JSON.stringify(systemReport).includes('private-'))
    assert.equal(await db.backgroundJob.findUnique({ where: { id: lowerBound } }).then(row => row.status), 'FAILED', 'workdesk cannot retry jobs')

    notificationUnavailable = true
    const missingNotifications = (await (await api.GET(req)).json()).immediate
    assert.equal(missingNotifications.incomplete, true)
    assert(missingNotifications.items.some(item => item.id === 'backup-failed'))
    assert(!missingNotifications.items.some(item => item.id === 'notification-failures'))
    assert(!JSON.stringify(missingNotifications).includes('private-'))
    notificationUnavailable = false

    backupStatus = 'unavailable'
    const partial = (await (await api.GET(req)).json()).immediate
    assert.equal(partial.incomplete, true)
    assert(partial.items.some(item => item.id === 'jobs') && !partial.items.some(item => item.id.startsWith('backup')))
    assert.deepEqual(partial.items.find(item => item.id === 'notification-failures'), notificationAction)
    const commercial = workdeskImmediateActions([
      { key: 'delivery', available: true, count: 3, href: '/admin/operations#store-delivery-attention' },
      { key: 'crm', available: true, count: 9, due: { overdue: 2, today: 3, upcoming: 4 } },
      { key: 'response', available: false, reason: 'unavailable' },
    ], undefined)
    assert.deepEqual(commercial, { items: [
      { id: 'store-delivery', href: '/admin/operations#store-delivery-attention', count: 3, tone: 'warning' },
      { id: 'crm-overdue', href: '/admin/crm/follow-ups?bucket=overdue', count: 2, tone: 'warning' },
    ], incomplete: true }, 'reuse owner totals and report missing selected queues')

    viewer = handler
    storeDisabled = true
    const disabled = await workdesk.adminWorkdesk(req)
    assert.deepEqual(disabled.find((queue) => queue.key === 'store'), { key: 'store', available: false, reason: 'disabled' }, 'disabled Store is unavailable, not an empty queue')
    console.log('PASS workdesk fixtures: assignment and department scope, disabled modules, account binding, scoped priority SLA, system-only actions, UTC notification failures, redaction, and partial health')
  } finally {
    if (policyUpdated) {
      if (savedPolicy) {
        await db.setting.update({ where: policyWhere, data: { value: savedPolicy.value } })
      } else {
        await db.setting.deleteMany({ where: policyWhere })
      }
    }
    await db.backgroundJob.deleteMany({ where: { id: { in: jobIds } } })
    await db.formSubmission.deleteMany({ where: { formId: { in: formIds } } })
    await db.siteForm.deleteMany({ where: { id: { in: formIds } } })
    await db.ticket.deleteMany({ where: { id: { in: ticketIds } } })
    await db.ticketDepartment.deleteMany({ where: { slug: { in: departmentSlugs } } })
    await db.user.deleteMany({ where: { id: { in: userIds } } })
    await db.role.deleteMany({ where: { id: { in: roleIds } } })
    await db.$disconnect()
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
