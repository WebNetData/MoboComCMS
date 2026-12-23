// Real PostgreSQL through the real checkout, wallet and fulfilment: renewing hosting services by hand and from the
// wallet, reminders, grace days, suspension and termination, and money for a service deleted meanwhile (slice 3).
// HOSTING_FAULT=twice lets one paid order add two terms; =grace suspends on the due date itself; =staff lets the
// system terminate a service staff suspended; =refund keeps the money of a renewal for a deleted service.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), crypto = require('node:crypto')
const ts = require('typescript-api'), { PrismaClient } = require('@prisma/client')
const db = new PrismaClient(), prefix = `hostren-${Date.now()}`, fault = process.env.HOSTING_FAULT || '', cache = new Map()
const owned = { users: [], products: [] }
process.env.PANEL_CREDENTIAL_KEY = crypto.randomBytes(32).toString('hex')
const DAY = 86_400_000
let failRenewalEnqueue = false
let failLifecycleHistory
let onScheduledCheckout
const appDb = db.$extends({
  query: { hostingAction: { create({ args, query }) {
    if (args.data.serviceId === failLifecycleHistory?.serviceId && args.data.kind === failLifecycleHistory.kind) {
      throw new Error('synthetic fixed-term history write failure')
    }
    return query(args)
  } } },
})

function load(file) {
  if (cache.has(file)) return cache.get(file).exports
  let source = fs.readFileSync(file, 'utf8')
  if (fault === 'twice' && file.endsWith('hosting/server/renewal.ts')) source = source.replace('const key = `renew:order:${order.id}`', 'const key = `renew:order:${order.id}:${Math.random()}`').replace('where: { id: service.id, nextDueAt: service.nextDueAt, status: service.status }', 'where: { id: service.id }')
  if (fault === 'grace' && file.endsWith('hosting/domain/services.ts')) source = source.replace('if (left < -settings.graceDays * DAY) return { kind: \'suspend\' }', 'if (left < 0) return { kind: \'suspend\' }')
  if (fault === 'staff' && file.endsWith('hosting/server/renewal.ts')) source = source.replace("return last?.kind === 'SUSPEND' && last.actor === 'SYSTEM'", "return last?.kind === 'SUSPEND'")
  if (fault === 'refund' && file.endsWith('hosting/server/renewal.ts')) source = source.replace("const refund = await moveWallet(", "const refund = { ok: true, message: '' } || await moveWallet(")
  const mod = { exports: {} }; cache.set(file, mod)
  const req = (name) => {
    if (name === '@/platform/database/prisma') return { db: appDb }
    if (name === '@/modules/fulfillment/server/jobs' && file.endsWith('checkout/server/checkout.ts')) {
      const source = load('src/modules/fulfillment/server/jobs.ts')
      return { ...source, enqueueFulfillment: (input, client) => {
        if (failRenewalEnqueue && input.kind === 'HOSTING_RENEW') throw new Error('synthetic renewal queue failure')
        return source.enqueueFulfillment(input, client)
      } }
    }
    if (name === '@/modules/identity/auth') return { authOptions: {} }
    if (name === '@/extensions/server/runtime') return { emitExtensionEvent: async () => {} }
    if (name === '@/modules/sms/server/sms') return { notifyAdmins: async () => {} }
    if (name === '@/modules/imports/server/authority') return { destinationActor: async () => ({}) }
    if (name === '@/modules/mail/server/mailer') return { sendMail: async () => ({ ok: true, messageId: 'test' }) }
    if (name === '@/modules/editor/server/blocks/items' || name === '@/modules/editor/server/blocks/source') return {}
    if (name === '@/modules/content/server/registry') return { itemCards: async () => new Map(), latestItemCards: async () => [] }
    if (name === '@/modules/site/server/maintenance') return { closedSectionPlugins: async () => new Set() }
    if (name === 'next-auth') return { getServerSession: async () => null }
    if (name === '@/modules/automation/server/engine') return { emitAutomation: async () => {} }
    if (name === '@/modules/referrals/server/referrals') return { awardReferralForInvoice: async () => {} }
    if (name === '@/modules/settings/server') return { getSettings: async () => {
      if (file.endsWith('hosting/server/renewal.ts') && onScheduledCheckout) await onScheduledCheckout()
      return { siteUrl: 'https://example.invalid' }
    } }
    if (name === '@/extensions/server/modules') return { isModuleEnabled: async () => true, moduleGuard: async () => null, getModuleSettings: async () => ({ 'reminder-days': '7,3,1', 'grace-days': 3, 'terminate-days': 14, 'auto-renew': true }), getModuleStates: async () => ({}) }
    if (name.startsWith('@/') || name.startsWith('.')) {
      const base = name.startsWith('@/') ? 'src/' + name.slice(2) : path.posix.join(path.posix.dirname(file), name)
      for (const candidate of [base, base + '.ts', base + '/index.ts']) if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate.endsWith('.json') ? JSON.parse(fs.readFileSync(candidate, 'utf8')) : load(candidate)
    }
    return require(name)
  }
  new Function('require', 'module', 'exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText)(req, mod, mod.exports)
  return mod.exports
}

const member = async (key, wallet) => {
  const user = await db.user.create({ data: { email: `${prefix}-${key}@example.invalid`, passwordHash: 'test-only' } })
  owned.users.push(user.id)
  await db.walletAccount.create({ data: { userId: user.id, currency: 'IRR', balanceMinor: wallet * 10n } })
  return user
}
const balance = async (user) => (await db.walletAccount.findUniqueOrThrow({ where: { userId_currency: { userId: user.id, currency: 'IRR' } } })).balanceMinor / 10n
const get = (id) => db.hostingService.findUniqueOrThrow({ where: { id } })
const notices = (user, part) => db.userNotification.count({ where: { userId: user.id, dedupeKey: { contains: part } } })

async function main() {
  const checkout = load('src/modules/checkout/server/checkout.ts'), jobs = load('src/modules/fulfillment/server/jobs.ts')
  const s = load('src/modules/hosting/server/services.ts'), r = load('src/modules/hosting/server/renewal.ts')
  let serial = 0
  const product = await db.hostingProduct.create({ data: { slug: `${prefix}-vps`, name: `${prefix} vps`, kind: 'VPS', prices: { create: [{ cycle: 'MONTH', amountMinor: 400_000n, setupMinor: 50_000n }] } } })
  owned.products.push(product.id)
  const service = async (user) => {
    const bought = await checkout.executeCheckout({ userId: user.id, hostingProductId: product.id, hostingCycle: 'MONTH', payWith: 'wallet', idempotencyKey: `${prefix}-buy-${++serial}`, siteUrl: 'https://example.invalid' })
    assert.equal(bought.ok, true, JSON.stringify(bought))
    const row = await db.hostingService.findUniqueOrThrow({ where: { orderId: bought.data.orderId } })
    await s.deliverService(row.id, { ipv4: '203.0.113.40', loginUser: 'root', password: 'p4ss-word' }, user.id)
    return get(row.id)
  }
  const renew = (user, row, key = `${prefix}-renew-${++serial}`) => checkout.executeCheckout({ userId: user.id, hostingRenewServiceId: row.id, payWith: 'wallet', idempotencyKey: key, siteUrl: 'https://example.invalid' })

  // ---- By hand: one more term from the due date, at the bought price (no setup), once per paid order.
  const ali = await member('ali', 5_000_000n), sara = await member('sara', 100_000n)
  let a = await service(ali)
  const due = a.nextDueAt
  const before = await balance(ali)
  const paid = await renew(ali, a)
  assert.equal(paid.ok, true, JSON.stringify(paid))
  assert.equal(await balance(ali), before - 400_000n, 'the renewal costs the price, without the setup fee')
  a = await get(a.id)
  const expected = new Date(due); expected.setUTCMonth(expected.getUTCMonth() + 1)
  assert.ok(Math.abs(a.nextDueAt - expected) < 3 * DAY && a.nextDueAt > due, 'one month added to the due date, not to today')
  assert.equal((await renew(ali, a, `${prefix}-renew-${serial}`)).data.replayed, true)
  await r.applyHostingRenewal(paid.data.orderId); await r.applyHostingRenewal(paid.data.orderId)
  assert.equal((await get(a.id)).nextDueAt.getTime(), a.nextDueAt.getTime(), 'a paid order adds one term however often it is applied')
  assert.equal((await renew(sara, a)).code, 'HOSTING_SERVICE_NOT_FOUND', 'nobody renews another member\'s service')
  assert.equal((await checkout.executeCheckout({ userId: ali.id, hostingRenewServiceId: a.id, discountCode: 'ANY10', payWith: 'wallet', idempotencyKey: `${prefix}-c-${++serial}`, siteUrl: 'x' })).code, 'PROMOTION_NOT_APPLICABLE')

  const rollbackBuyer = await member('term-rollback', 5_000_000n)
  const rollbackService = await service(rollbackBuyer)
  const rollbackBalance = await balance(rollbackBuyer)
  const failedKey = prefix + '-atomic-rollback'
  failRenewalEnqueue = true
  try {
    await assert.rejects(renew(rollbackBuyer, rollbackService, failedKey), /synthetic renewal queue failure/)
  } finally {
    failRenewalEnqueue = false
  }
  assert.equal(await balance(rollbackBuyer), rollbackBalance)
  assert.equal(await db.order.findUnique({ where: { idempotencyKey: failedKey } }), null)
  assert.equal(await db.invoice.findUnique({ where: { idempotencyKey: 'checkout:' + failedKey + ':invoice' } }), null)
  assert.equal((await renew(rollbackBuyer, rollbackService, failedKey)).data.paid, true)
  assert.equal(await balance(rollbackBuyer), rollbackBalance - 400_000n)

  // Different browser tabs and automatic renewal must share the original term's charge.
  const raceBuyer = await member('term-race', 5_000_000n)
  const racingService = await service(raceBuyer)
  const raceBefore = await balance(raceBuyer)
  const currentTerm = racingService.nextDueAt.toISOString()
  const forTerm = (suffix) => checkout.executeCheckout({
    userId: raceBuyer.id, hostingRenewServiceId: racingService.id, hostingRenewalDueAt: currentTerm,
    payWith: 'wallet', idempotencyKey: `${prefix}-term-race-${suffix}`, siteUrl: 'https://example.invalid',
  })
  const race = await Promise.all([forTerm('first'), forTerm('second')])
  assert(race.some(result => result.ok && result.data.paid))
  const paidRows = await db.order.findMany({ where: { userId: raceBuyer.id, meta: { contains: currentTerm } }, include: { invoice: true } })
  assert.equal(paidRows.length, 1)
  assert.equal(paidRows[0].invoice.status, 'PAID')
  assert.equal(await balance(raceBuyer), raceBefore - 400_000n)
  const extended = await get(racingService.id)
  assert(extended.nextDueAt > racingService.nextDueAt)
  assert.equal((await forTerm('late')).code, 'HOSTING_RENEWAL_CHANGED')

  // An already-issued invoice that is paid after a replacement applied the same term is credited back.
  const lateTermOrder = await db.order.create({ data: {
    userId: raceBuyer.id, totalAmount: 400000, totalMinor: 400_000n, currency: 'IRT', status: 'PAID',
    meta: JSON.stringify({ kind: 'hosting-renewal', serviceId: racingService.id, dueAt: currentTerm, renewalTermBound: true }),
  } })
  assert.equal((await r.applyHostingRenewal(lateTermOrder.id)).refunded, true)
  assert.equal((await r.applyHostingRenewal(lateTermOrder.id)).repeated, true)
  assert.equal(await balance(raceBuyer), raceBefore)
  assert.equal((await get(racingService.id)).nextDueAt.getTime(), extended.nextDueAt.getTime())

  const scheduledAt = new Date()
  const scheduledTerm = new Date(scheduledAt.getTime() + DAY / 2)
  await db.hostingService.update({ where: { id: racingService.id }, data: { autoRenew: true, nextDueAt: scheduledTerm } })
  await Promise.all([
    r.runHostingLifecycle(scheduledAt),
    checkout.executeCheckout({ userId: raceBuyer.id, hostingRenewServiceId: racingService.id, hostingRenewalDueAt: scheduledTerm.toISOString(), payWith: 'wallet', idempotencyKey: prefix + '-manual-race', siteUrl: 'https://example.invalid' }),
  ])
  assert.equal(await db.order.count({ where: { userId: raceBuyer.id, meta: { contains: scheduledTerm.toISOString() } } }), 1)
  assert.equal(await balance(raceBuyer), raceBefore - 400_000n)
  assert((await get(racingService.id)).nextDueAt > scheduledTerm)
  const nextTerm = (await get(racingService.id)).nextDueAt
  const replayedOrder = await db.order.create({ data: {
    userId: raceBuyer.id, totalAmount: 400000, totalMinor: 400_000n, currency: 'IRT', status: 'PAID',
    meta: JSON.stringify({ kind: 'hosting-renewal', serviceId: racingService.id, dueAt: nextTerm.toISOString(), renewalTermBound: true }),
  } })
  const deliveries = await Promise.all([r.applyHostingRenewal(replayedOrder.id), r.applyHostingRenewal(replayedOrder.id)])
  assert.equal(deliveries.filter(delivery => delivery.applied).length, 1)
  assert.equal(deliveries.filter(delivery => delivery.repeated).length, 1)
  assert.equal(deliveries.some(delivery => delivery.refunded), false)
  assert.equal(await balance(raceBuyer), raceBefore - 400_000n)

  // ---- Reminders on the listed days, once each.
  const now = new Date()
  const reminderDue = new Date(now.getTime() + 2.5 * DAY)
  await db.hostingService.update({ where: { id: a.id }, data: { nextDueAt: reminderDue } })
  await r.runHostingLifecycle(now); await r.runHostingLifecycle(now)
  assert.equal(await notices(ali, `hosting:${a.id}:due:3:`), 1, 'three days left: reminded once')
  const reminder = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `hosting:${a.id}:due:3:${reminderDue.toISOString()}` } })
  assert.equal(reminder.userId, ali.id)
  assert.equal(reminder.kind, 'HOSTING')
  assert.equal(reminder.href, `/dashboard/services/${a.id}`)
  assert.equal(reminder.titleFa, 'زمان تمدید سرویس نزدیک است')
  assert.equal(reminder.bodyFa, `۳ روز تا سررسید «${a.label}» مانده است. از صفحهٔ سرویس تمدید کنید.`)
  assert.equal(reminder.titleEn, 'Your hosting renewal is due soon')
  assert.equal(reminder.bodyEn, `“${a.label}” is due for renewal in 3 days. Renew from the service page.`)

  // ---- From the wallet a day before the due date; a short wallet gets a notice and no renewal.
  const optIn = 'تمدید خودکار از کیف پول روشن شد'
  const optInRows = () => db.hostingAction.count({ where: { serviceId: a.id, kind: 'NOTE', detail: optIn } })
  const optInBefore = await optInRows()
  const walletBeforeOptIn = await balance(ali)
  failLifecycleHistory = { serviceId: a.id, kind: 'NOTE' }
  try {
    await assert.rejects(r.setServiceAutoRenew(ali.id, a.id, true), /synthetic fixed-term history write failure/)
  } finally { failLifecycleHistory = undefined }
  assert.equal((await get(a.id)).autoRenew, false, 'history write failure rolls back the setting')
  assert.equal(await optInRows(), optInBefore)
  await assert.rejects(r.setServiceAutoRenew(sara.id, a.id, true), error => error.status === 404)
  assert.deepEqual(await Promise.all([r.setServiceAutoRenew(ali.id, a.id, true), r.setServiceAutoRenew(ali.id, a.id, true)]),
    [{ autoRenew: true }, { autoRenew: true }])
  assert.equal(await optInRows(), optInBefore + 1, 'same-state retries add only one history row')
  assert.equal(await balance(ali), walletBeforeOptIn)
  const dueSoon = new Date(now.getTime() + 0.5 * DAY)
  await db.hostingService.update({ where: { id: a.id }, data: { nextDueAt: dueSoon } })
  const wallet = await balance(ali)
  const automaticKey = `hosting-renew-${a.id}-${dueSoon.getTime()}`
  onScheduledCheckout = async () => {
    onScheduledCheckout = undefined
    await r.setServiceAutoRenew(ali.id, a.id, false)
  }
  await r.runHostingLifecycle(now)
  assert.equal(onScheduledCheckout, undefined, 'the worker reached checkout after observing consent')
  assert.equal(await balance(ali), wallet, 'withdrawn consent prevents a new wallet debit')
  assert.equal((await get(a.id)).nextDueAt.getTime(), dueSoon.getTime())
  assert.equal(await db.order.findUnique({ where: { idempotencyKey: automaticKey } }), null)
  assert.equal(await db.invoice.findUnique({ where: { idempotencyKey: 'checkout:' + automaticKey + ':invoice' } }), null)
  assert.equal(await notices(ali, `hosting:${a.id}:renew-failed:`), 0)
  await r.setServiceAutoRenew(ali.id, a.id, true)
  await r.runHostingLifecycle(now); await r.runHostingLifecycle(now)
  a = await get(a.id)
  assert.equal(await balance(ali), wallet - 400_000n, 'renewed from the wallet exactly once')
  assert.ok(a.nextDueAt > new Date(now.getTime() + 25 * DAY))
  let b = await service(ali)
  await db.walletAccount.update({ where: { userId_currency: { userId: ali.id, currency: 'IRR' } }, data: { balanceMinor: 100n * 10n } })
  await r.setServiceAutoRenew(ali.id, b.id, true)
  await db.hostingService.update({ where: { id: b.id }, data: { nextDueAt: dueSoon } })
  await Promise.all([r.runHostingLifecycle(now), r.runHostingLifecycle(now)])
  await r.runHostingLifecycle(now)
  assert.equal((await get(b.id)).nextDueAt.getTime(), dueSoon.getTime(), 'no money, no renewal')
  assert.equal(await balance(ali), 100n, 'failed retries do not debit the wallet')
  assert.equal(await notices(ali, `hosting:${b.id}:renew-failed:`), 1)
  const { memberServiceHistory } = load('src/modules/hosting/server/service-history.ts')
  const history = await memberServiceHistory(ali.id, b.id, null)
  const failures = history.rows.filter(row => row.kind === 'RENEW' && row.status === 'FAILED')
  assert.equal(failures.length, 1, 'a real failed auto-renewal has one history row per term despite retries')
  assert.equal(failures[0].detail, 'تمدید خودکار از کیف پول ناموفق بود.')
  const failureNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `hosting:${b.id}:renew-failed:${dueSoon.toISOString()}` } })
  assert.match(failureNotice.bodyFa, /موجودی کیف پول کافی نبود/)
  assert.equal(failures[0].createdAt, failureNotice.createdAt.toISOString())
  assert.equal(await memberServiceHistory(sara.id, b.id, null), null)

  const { cloudAttention } = load('src/modules/hosting/server/cloud-operations/attention.ts')
  const dueQueue = await cloudAttention('DUE', 1, now)
  assert.equal(dueQueue.items.find(row => row.id === b.id)?.reason, 'DUE_SOON')
  const walletQueue = await cloudAttention('RENEWAL_FAILED', 1, now)
  const walletIssue = walletQueue.items.find(row => row.id === b.id)
  assert.equal(walletIssue?.reason, 'WALLET_RENEWAL_FAILED')
  assert.deepEqual(walletIssue?.lastAction, { kind: 'RENEW', status: 'FAILED', at: walletIssue.issueAt })
  const paidMeta = (await r.hostingRenewalQuote(a.id, ali.id)).meta
  const paidFailure = await db.order.create({ data: {
    userId: ali.id, totalAmount: 400000, totalMinor: 400_000n, currency: 'IRT', status: 'PAID', meta: JSON.stringify(paidMeta),
  } })
  const paidInvoice = await db.invoice.create({ data: {
    orderId: paidFailure.id, userId: ali.id, number: prefix + '-attention-paid', status: 'PAID', currency: 'IRT', totalMinor: 400_000n, paidAt: now,
  } })
  await db.fulfillmentJob.create({ data: {
    kind: 'HOSTING_RENEW', status: 'FAILED', orderId: paidFailure.id, invoiceId: paidInvoice.id,
    dedupeKey: prefix + '-attention-paid', lastError: 'synthetic internal name or secret',
  } })
  const paidQueue = await cloudAttention('RENEWAL_FAILED', 1, now)
  assert.equal(paidQueue.items.find(row => row.id === a.id)?.reason, 'PAID_RENEWAL_FAILED')
  assert.equal(paidQueue.items.filter(row => row.id === b.id).length, 1)
  assert.doesNotMatch(JSON.stringify(paidQueue), /synthetic internal name or secret|loginSecret/)
  const awaiting = await db.hostingService.create({ data: {
    userId: ali.id, productId: product.id, label: prefix + '-attention-waiting', status: 'PENDING', cycle: 'MONTH', priceMinor: 400_000n,
  } })
  assert.equal((await cloudAttention('PROVISIONING', 1, now)).items.find(row => row.id === awaiting.id)?.reason, 'MANUAL_DELIVERY')
  assert.deepEqual((await s.adminHostingServices({ serviceId: awaiting.id, q: 'excluded', status: 'ACTIVE' })).services.map(row => row.id), [awaiting.id])

  // ---- Grace days, suspension by the system, warning and termination; staff suspensions are left to staff.
  await db.hostingService.update({ where: { id: b.id }, data: { nextDueAt: new Date(now.getTime() - 2 * DAY) } })
  assert.ok(!(await cloudAttention('RENEWAL_FAILED', 1, now)).items.some(row => row.id === b.id), 'the previous term failure leaves the queue')
  assert.equal((await cloudAttention('DUE', 1, now)).items.find(row => row.id === b.id)?.reason, 'OVERDUE')
  await r.runHostingLifecycle(now)
  assert.equal((await get(b.id)).status, 'ACTIVE', 'still inside the three grace days')
  assert.equal((await cloudAttention('RENEWAL_FAILED', 1, now)).items.find(row => row.id === b.id)?.reason, 'WALLET_RENEWAL_FAILED', 'a failure in the new term appears separately')
  const laterHistory = await memberServiceHistory(ali.id, b.id, null)
  const termFailures = laterHistory.rows.filter(row => row.kind === 'RENEW' && row.status === 'FAILED')
  assert.equal(termFailures.length, 2, 'the previous term remains in history')
  assert.ok(termFailures.some(row => row.id === failures[0].id), 'a retry on a new term keeps the original record')
  await db.hostingService.update({ where: { id: b.id }, data: { nextDueAt: new Date(now.getTime() - 4 * DAY) } })
  const lifecycleBalance = await balance(ali)
  failLifecycleHistory = { serviceId: b.id, kind: 'SUSPEND' }
  try {
    assert.ok((await r.runHostingLifecycle(now)).failed > 0)
    assert.equal((await get(b.id)).status, 'ACTIVE', 'history failure must roll back suspension')
    assert.equal(await notices(ali, `hosting:${b.id}:suspended:`), 0)
  } finally { failLifecycleHistory = undefined }
  await Promise.all([r.runHostingLifecycle(now), r.runHostingLifecycle(now)])
  b = await get(b.id)
  assert.equal(b.status, 'SUSPENDED')
  assert.equal(await db.hostingAction.count({ where: { serviceId: b.id, kind: 'SUSPEND', actor: 'SYSTEM' } }), 1)
  assert.equal(await notices(ali, `hosting:${b.id}:suspended:`), 1)
  await db.hostingService.update({ where: { id: b.id }, data: { autoRenew: false, suspendedAt: new Date(now.getTime() - 12 * DAY) } })
  await r.runHostingLifecycle(now)
  assert.equal(await notices(ali, `hosting:${b.id}:terminate-warn:`), 1, 'warned before termination')
  await db.hostingService.update({ where: { id: b.id }, data: { suspendedAt: new Date(now.getTime() - 15 * DAY) } })
  const pendingAddon = await db.hostingAction.create({ data: {
    serviceId: b.id, kind: 'TRAFFIC', actor: 'CUSTOMER', actorId: ali.id, status: 'WAITING',
  } })
  failLifecycleHistory = { serviceId: b.id, kind: 'TERMINATE' }
  try {
    assert.ok((await r.runHostingLifecycle(now)).failed > 0)
    assert.equal((await get(b.id)).status, 'SUSPENDED', 'history failure must roll back termination')
    assert.equal((await db.hostingAction.findUniqueOrThrow({ where: { id: pendingAddon.id } })).status, 'WAITING')
    assert.equal(await notices(ali, `hosting:${b.id}:terminated:`), 0)
  } finally { failLifecycleHistory = undefined }
  await Promise.all([r.runHostingLifecycle(now), r.runHostingLifecycle(now)])
  assert.equal((await get(b.id)).status, 'TERMINATED')
  assert.equal((await db.hostingAction.findUniqueOrThrow({ where: { id: pendingAddon.id } })).status, 'FAILED')
  assert.equal(await db.hostingAction.count({ where: { serviceId: b.id, kind: 'TERMINATE', actor: 'SYSTEM' } }), 1)
  assert.equal(await notices(ali, `hosting:${b.id}:terminated:`), 1)
  assert.equal(await balance(ali), lifecycleBalance, 'unpaid lifecycle transitions do not write to the wallet')
  const lifecycleHistory = await memberServiceHistory(ali.id, b.id, null)
  assert.deepEqual(lifecycleHistory.rows.filter(row => row.kind === 'TERMINATE' || row.kind === 'SUSPEND')
    .map(row => [row.kind, row.status]), [['TERMINATE', 'DONE'], ['SUSPEND', 'DONE']])
  assert.equal(await memberServiceHistory(sara.id, b.id, null), null)

  const pendingBuyer = await member('pending-fulfilment', 1_000_000n)
  const pendingService = await service(pendingBuyer)
  const pendingDue = new Date(now.getTime() - 4 * DAY)
  await db.hostingService.update({ where: { id: pendingService.id }, data: { nextDueAt: pendingDue, autoRenew: false } })
  const outstanding = await db.order.create({ data: {
    userId: pendingBuyer.id, totalAmount: 400000, totalMinor: 400_000n, currency: 'IRT', status: 'PAID',
    meta: JSON.stringify({ kind: 'hosting-renewal', serviceId: pendingService.id, dueAt: pendingDue.toISOString(), renewalTermBound: true }),
  } })
  const outstandingInvoice = await db.invoice.create({ data: {
    orderId: outstanding.id, userId: pendingBuyer.id, number: prefix + '-awaiting-delivery',
    status: 'PAID', currency: 'IRT', totalMinor: 400_000n, paidAt: now,
  } })
  const pendingBalance = await balance(pendingBuyer)
  await r.runHostingLifecycle(now)
  assert.equal((await get(pendingService.id)).status, 'ACTIVE', 'paid renewal waiting for fulfilment must preserve access')
  const oldSuspension = new Date(now.getTime() - 15 * DAY)
  await db.$transaction([
    db.hostingService.update({ where: { id: pendingService.id }, data: { status: 'SUSPENDED', suspendedAt: oldSuspension } }),
    db.hostingAction.create({ data: { serviceId: pendingService.id, actor: 'SYSTEM', kind: 'SUSPEND', finishedAt: oldSuspension } }),
  ])
  await r.runHostingLifecycle(now)
  assert.equal((await get(pendingService.id)).status, 'SUSPENDED', 'paid renewal waiting for fulfilment must prevent termination')
  assert.equal(await notices(pendingBuyer, `hosting:${pendingService.id}:terminated:`), 0)
  const outstandingJob = await jobs.enqueueOrderFulfillment({ orderId: outstanding.id, invoiceId: outstandingInvoice.id })
  assert.equal((await jobs.processFulfillmentJob(outstandingJob.id)).ok, true)
  assert.equal((await get(pendingService.id)).status, 'ACTIVE')
  assert.ok((await get(pendingService.id)).nextDueAt > now)
  assert.equal(await balance(pendingBuyer), pendingBalance, 'the fulfilled paid renewal does not debit or refund the wallet again')

  await db.walletAccount.update({ where: { userId_currency: { userId: ali.id, currency: 'IRR' } }, data: { balanceMinor: 5_000_000n * 10n } })
  const c = await service(ali)
  await s.changeServiceStatus(c.id, 'SUSPEND', ali.id, 'abuse')
  await db.hostingService.update({ where: { id: c.id }, data: { suspendedAt: new Date(now.getTime() - 40 * DAY) } })
  await r.runHostingLifecycle(now)
  assert.equal((await get(c.id)).status, 'SUSPENDED', 'a staff suspension is never turned into termination by the system')

  // ---- Paying for a suspended service: reopened when the system suspended it for the unpaid term, not otherwise.
  await db.walletAccount.update({ where: { userId_currency: { userId: ali.id, currency: 'IRR' } }, data: { balanceMinor: 5_000_000n * 10n } })
  const d = await service(ali)
  await db.hostingService.update({ where: { id: d.id }, data: { nextDueAt: new Date(now.getTime() - 5 * DAY) } })
  await r.runHostingLifecycle(now)
  assert.equal((await get(d.id)).status, 'SUSPENDED')
  assert.equal((await renew(ali, await get(d.id))).ok, true)
  assert.equal((await get(d.id)).status, 'ACTIVE', 'paid: open again')
  const cDue = (await get(c.id)).nextDueAt
  assert.equal((await renew(ali, await get(c.id))).ok, true)
  const cAfter = await get(c.id)
  assert.ok(cAfter.status === 'SUSPENDED' && cAfter.nextDueAt > cDue, 'term added, staff suspension kept')

  // ---- A renewal paid after the service was deleted goes back to the wallet; a terminated service cannot be renewed.
  assert.equal((await renew(ali, await get(b.id))).code, 'HOSTING_NOT_RENEWABLE')
  const meta = (await r.hostingRenewalQuote(d.id, ali.id)).meta
  await db.hostingService.update({ where: { id: d.id }, data: { status: 'TERMINATED', terminatedAt: now } })
  const late = await db.order.create({ data: { userId: ali.id, totalAmount: 400000, totalMinor: 400_000n, currency: 'IRT', status: 'PAID', provider: 'test', meta: JSON.stringify(meta) } })
  const refundFrom = await balance(ali)
  const job = await jobs.enqueueOrderFulfillment({ orderId: late.id })
  assert.equal((await jobs.processFulfillmentJob(job.id)).ok, true)
  assert.equal(await balance(ali), refundFrom + 400_000n, 'the money went back to the wallet')
  await jobs.processFulfillmentJob(job.id); await r.applyHostingRenewal(late.id)
  assert.equal(await balance(ali), refundFrom + 400_000n, 'and only once')
  const refundNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `hosting:${d.id}:renew-refund:${late.id}` } })
  assert.equal(refundNotice.userId, ali.id)
  assert.equal(refundNotice.kind, 'HOSTING')
  assert.equal(refundNotice.href, `/dashboard/services/${d.id}`)
  assert.equal(refundNotice.titleFa, 'تمدید انجام نشد و مبلغ برگشت')
  assert.equal(refundNotice.bodyFa, `«${d.label}»: سرویس حذف شده بود؛ مبلغ تمدید به کیف پول شما برگشت.`)
  assert.equal(refundNotice.titleEn, 'Renewal could not be completed and was refunded')
  assert.equal(refundNotice.bodyEn, `We couldn’t renew “${d.label}”. The renewal payment was refunded to your wallet.`)

  // ---- Recovery finds a paid renewal whose job was lost.
  const lost = await renew(ali, await get(a.id))
  await db.hostingAction.deleteMany({ where: { idempotencyKey: `renew:order:${lost.data.orderId}` } })
  await db.fulfillmentJob.deleteMany({ where: { orderId: lost.data.orderId } })
  assert.ok((await r.renewalOrdersWithoutDelivery(50)).some((row) => row.orderId === lost.data.orderId))
  console.log('hosting renewal: by hand, from the wallet, reminders, grace, suspension, termination and refunds verified')
}

main().catch((error) => { console.error(error.stack || error); process.exitCode = 1 }).finally(async () => {
  try {
    const ids = owned.users
    const orders = (await db.order.findMany({ where: { userId: { in: ids } }, select: { id: true } })).map((row) => row.id)
    const notes = (await db.userNotification.findMany({ where: { userId: { in: ids } }, select: { id: true } })).map((row) => row.id)
    for (const id of notes) await db.backgroundJob.deleteMany({ where: { kind: 'notification.deliver', payload: { startsWith: `{"notificationId":${id},` } } })
    await db.userNotification.deleteMany({ where: { userId: { in: ids } } })
    await db.hostingService.deleteMany({ where: { userId: { in: ids } } })
    await db.fulfillmentJob.deleteMany({ where: { orderId: { in: orders } } })
    await db.orderEvent.deleteMany({ where: { orderId: { in: orders } } }).catch(() => undefined)
    await db.payment.deleteMany({ where: { userId: { in: ids } } })
    await db.walletTx.deleteMany({ where: { userId: { in: ids } } })
    await db.invoice.deleteMany({ where: { userId: { in: ids } } })
    await db.order.deleteMany({ where: { id: { in: orders } } })
    await db.hostingProduct.deleteMany({ where: { id: { in: owned.products } } })
    await db.walletAccount.deleteMany({ where: { userId: { in: ids } } })
    await db.user.deleteMany({ where: { id: { in: ids } } })
  } finally { await db.$disconnect() }
})
