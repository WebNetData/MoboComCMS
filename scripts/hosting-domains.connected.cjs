// Real PostgreSQL through the real checkout, wallet and fulfilment: the domain price list, search, ordering and
// transfer, two customers racing for one name, staff registration and cancellation with refund, renewal, name
// servers, transfer codes and the yearly lifecycle. The outside WHOIS/RDAP lookup is a declared double.
// HOSTING_FAULT=norefund keeps the money of the customer who lost the race; =owner reads another member's domain;
// =twice applies a paid renewal twice.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), crypto = require('node:crypto')
const ts = require('typescript-api'), { PrismaClient } = require('@prisma/client')
const prefix = `hostdom${Date.now()}`, fault = process.env.HOSTING_FAULT || '', cache = new Map()
let rejectRegistrationAction = null
let rejectAutoRenewAction
let rejectExpiryAction
let rejectExpiryNotice
let rejectRenewalNotice
let rejectRenewalRefundAction
let beforeRenewalFulfillment
let onScheduledCheckout
let failRenewalEnqueue = false
const db = new PrismaClient().$extends({
  query: { domainAction: { create({ args, query }) {
    if (args.data.domainId === rejectAutoRenewAction && args.data.kind === 'NOTE') throw new Error('synthetic domain renewal history failure')
    if (args.data.domainId === rejectExpiryAction && args.data.kind === 'EXPIRE') throw new Error('synthetic expiry history failure')
    if (rejectRenewalRefundAction && args.data.idempotencyKey === rejectRenewalRefundAction && args.data.kind === 'RENEW' && args.data.status === 'FAILED') {
      throw new Error('synthetic renewal refund history failure')
    }
    return query(args)
  }, updateMany({ args, query }) {
    if (args.where?.domainId === rejectRegistrationAction && args.data.status === 'DONE') {
      throw new Error('synthetic registration history failure')
    }
    return query(args)
  } } },
})
let rejectDomainRefund = false
const owned = { users: [], tlds: [] }
process.env.PANEL_CREDENTIAL_KEY = crypto.randomBytes(32).toString('hex')
const DAY = 86_400_000

function load(file) {
  if (cache.has(file)) return cache.get(file).exports
  let source = fs.readFileSync(file, 'utf8')
  if (file.endsWith('hosting/server/domains.ts')) {
    if (fault === 'norefund') source = source.replace("        await refundOrder(order.id, order.userId, `دامنهٔ ${unicode(String(meta.name))} همزمان سفارش داده شد`)\n", '')
    if (fault === 'owner') source = source.replace('const row = await db.domain.findFirst({ where: { id: domainId, userId }, include', 'const row = await db.domain.findFirst({ where: { id: domainId }, include')
    if (fault === 'twice') source = source.replace("const key = `renew:order:${order.id}`\n  if (await db.domainAction", "const key = `renew:order:${order.id}:${Math.random()}`\n  if (await db.domainAction").replace('where: { id: domain.id, expiresAt: domain.expiresAt }, data: { expiresAt, status', 'where: { id: domain.id }, data: { expiresAt, status')
  }
  const mod = { exports: {} }; cache.set(file, mod)
  const req = (name) => {
    if (name === '@/platform/database/prisma') return { db }
    if (name === '@/modules/notifications/server/inbox' && file.endsWith('hosting/server/domains.ts')) {
      const source = load('src/modules/notifications/server/inbox.ts')
      return { ...source, createInboxEvent: (event, tx) => {
        if (event.dedupeKey === rejectExpiryNotice) throw new Error('synthetic expiry inbox failure')
        if (event.dedupeKey === rejectRenewalNotice) return Promise.reject(new Error('synthetic renewal inbox failure'))
        return source.createInboxEvent(event, tx)
      } }
    }
    if (name === '@/modules/fulfillment/server/jobs' && file.endsWith('checkout/server/checkout.ts')) {
      const source = load('src/modules/fulfillment/server/jobs.ts')
      return {
        ...source,
        enqueueFulfillment: (input, client) => {
          if (failRenewalEnqueue && input.kind === 'DOMAIN_RENEW') throw new Error('synthetic domain renewal queue failure')
          return source.enqueueFulfillment(input, client)
        },
        processFulfillmentJob: async jobId => {
          if (beforeRenewalFulfillment) await beforeRenewalFulfillment(jobId)
          return source.processFulfillmentJob(jobId)
        },
      }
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
    if (name === '@/modules/wallet/server/wallet' && file.endsWith('hosting/server/domains.ts')) {
      const wallet = load('src/modules/wallet/server/wallet.ts')
      return { ...wallet, moveWallet: (input, tx) =>
        rejectDomainRefund && input.type === 'REFUND'
          ? Promise.resolve({ ok: false, message: 'synthetic refund rejection' })
          : wallet.moveWallet(input, tx) }
    }
    if (name === '@/modules/settings/server') return { getSettings: async () => {
      if (file.endsWith('hosting/server/domains.ts') && onScheduledCheckout) await onScheduledCheckout()
      return { siteUrl: 'https://example.invalid' }
    } }
    if (name === '@/extensions/server/modules') return { isModuleEnabled: async () => true, moduleGuard: async () => null, getModuleSettings: async () => ({}), getModuleStates: async () => ({}) }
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

async function main() {
  const checkout = load('src/modules/checkout/server/checkout.ts'), jobs = load('src/modules/fulfillment/server/jobs.ts')
  const d = load('src/modules/hosting/server/domains.ts'), { setDomainChecker } = load('src/modules/hosting/server/domain-check.ts')
  const { domainRenewalNoticeCopy } = load('src/modules/notifications/domain/domain-renewal-notice-copy.ts')
  const taken = new Set([`taken${prefix}.com`, `old${prefix}.com`])
  setDomainChecker(async (name) => (name.startsWith('unknown') ? 'unknown' : taken.has(name) ? 'taken' : 'available'))
  // Unique suffixes for this run so a busy database does not interfere.
  const ir = `${prefix}ir`, com = `${prefix}com`
  const tldIr = await d.saveTld({ suffix: ir, registerMinor: '150000', renewMinor: '160000', years: '1,5', needsHandle: true, featured: true })
  const tldCom = await d.saveTld({ suffix: com, registerMinor: '900000', renewMinor: '950000', transferMinor: '900000', years: '1,2,3', featured: true })
  owned.tlds.push(tldIr.id, tldCom.id)
  await assert.rejects(d.saveTld({ suffix: com, registerMinor: '1', renewMinor: '1', years: '1' }), /قبلاً تعریف/)
  await assert.rejects(d.saveTld({ suffix: 'bad suffix', registerMinor: '1', renewMinor: '1', years: '1' }), /پسوند/)
  await assert.rejects(d.saveTld({ suffix: `${prefix}x`, registerMinor: '0', renewMinor: '1', years: '1' }), /بیشتر از صفر/)
  taken.add(`taken.${com}`); taken.add(`old.${com}`)

  // ---- Search: every featured extension, names already ordered here count as taken, IRNIC's three characters.
  let found = await d.searchDomains('Brand')
  assert.deepEqual(found.results.filter((r) => [ir, com].includes(r.suffix)).map((r) => [r.name, r.state]), [[`brand.${ir}`, 'available'], [`brand.${com}`, 'available']])
  assert.equal((await d.searchDomains(`taken.${com}`)).results[0].state, 'taken')

  let serial = 0
  const pay = (user, extra, key = `${prefix}-o-${++serial}`) => checkout.executeCheckout({ userId: user.id, payWith: 'wallet', idempotencyKey: key, siteUrl: 'https://example.invalid', ...extra })
  const ali = await member('ali', 50_000_000n), sara = await member('sara', 50_000_000n)

  // ---- Ordering .ir: handle required, allowed years only, paid once, a registry task for staff.
  assert.equal((await pay(ali, { domainOrder: { name: `brand.${ir}`, years: 5 } })).code, 'HOSTING', 'a .ir domain needs a NIC handle')
  assert.equal((await pay(ali, { domainOrder: { name: `brand.${ir}`, years: 2, handle: 'ab1234-irnic' } })).code, 'DOMAIN_YEARS')
  const before = await balance(ali)
  const bought = await pay(ali, { domainOrder: { name: `Brand.${ir}`, years: 5, handle: 'AB1234-irnic' } })
  assert.equal(bought.ok, true, JSON.stringify(bought))
  assert.equal(await balance(ali), before - 750_000n)
  const replay = await pay(ali, { domainOrder: { name: `Brand.${ir}`, years: 5, handle: 'AB1234-irnic' } }, `${prefix}-o-${serial}`)
  assert.equal(replay.data.replayed, true)
  let brand = await db.domain.findUniqueOrThrow({ where: { orderId: bought.data.orderId } })
  assert.deepEqual([brand.name, brand.status, brand.years, brand.handle, brand.renewMinor], [`brand.${ir}`, 'PENDING', 5, 'ab1234-irnic', 160_000n])
  assert.equal((await db.domainAction.findFirstOrThrow({ where: { domainId: brand.id, kind: 'REGISTER' } })).status, 'WAITING')
  assert.equal((await pay(sara, { domainOrder: { name: `brand.${ir}`, years: 1, handle: 'cd5678-irnic' } })).code, 'DOMAIN_ALREADY_ORDERED')
  found = await d.searchDomains(`brand.${ir}`)
  assert.equal(found.results.find((r) => r.name === `brand.${ir}`).state, 'taken', 'ordered here: no longer offered')

  // ---- Taken names, transfers, encrypted transfer codes.
  assert.equal((await pay(sara, { domainOrder: { name: `taken.${com}`, years: 1 } })).code, 'DOMAIN_TAKEN')
  assert.equal((await pay(sara, { domainOrder: { name: `free.${com}`, transfer: true, authCode: 'abcd-1234' } })).code, 'DOMAIN_NOT_REGISTERED')
  assert.equal((await pay(sara, { domainOrder: { name: `old.${com}`, transfer: true } })).code, 'DOMAIN_AUTHCODE')
  const moved = await pay(sara, { domainOrder: { name: `old.${com}`, transfer: true, authCode: 'Secret-Code-77' } })
  assert.equal(moved.ok, true, JSON.stringify(moved))
  const old = await db.domain.findUniqueOrThrow({ where: { orderId: moved.data.orderId } })
  assert.ok(old.kind === 'TRANSFER' && old.authCode.startsWith('encv1:') && !old.authCode.includes('Secret-Code-77'), 'the transfer code is stored encrypted')
  assert.ok(!JSON.stringify(await d.adminDomains({ q: prefix })).includes(old.authCode))
  const { domainOrderNoticeCopy } = load('src/modules/notifications/domain/domain-order-notice-copy.ts')
  const readNotice = (domainId, type) => db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `domain:${domainId}:${type}` } })
  assert.match(domainOrderNoticeCopy(await readNotice(brand.id, 'received'), 'en').body, /registration/)
  assert.match(domainOrderNoticeCopy(await readNotice(old.id, 'received'), 'en').body, /transfer/)

  // ---- Two customers race for one name: one gets it, the other's money comes back.
  // Both paid before either was delivered (the quote cannot see an order that has no domain row yet).
  const raceMeta = (await d.domainOrderQuote({ name: `race.${com}`, years: 1 })).meta
  const paidOrder = (user) => db.order.create({ data: { userId: user.id, totalAmount: 900000, totalMinor: 900_000n, currency: 'IRT', status: 'PAID', provider: 'test', meta: JSON.stringify(raceMeta) } })
  const [raceA, raceB] = await Promise.all([paidOrder(ali), paidOrder(sara)])
  const racers = { [raceA.id]: ali, [raceB.id]: sara }
  const wallets = { [ali.id]: await balance(ali), [sara.id]: await balance(sara) }
  await Promise.all([d.fulfillDomainOrder(raceA.id), d.fulfillDomainOrder(raceB.id)])
  const winners = await db.domain.findMany({ where: { name: `race.${com}`, status: { not: 'CANCELLED' } } })
  assert.equal(winners.length, 1, 'one live registration per name')
  const loserOrder = winners[0].orderId === raceA.id ? raceB.id : raceA.id
  const loser = racers[loserOrder]
  assert.equal(await balance(loser), wallets[loser.id] + 900_000n, 'the customer who lost the race is refunded in full')
  await d.fulfillDomainOrder(loserOrder)
  assert.equal(await balance(loser), wallets[loser.id] + 900_000n, 'and only once')

  // ---- Staff: register (active with expiry), cancel (refund, name freed).
  rejectRegistrationAction = brand.id
  try { await assert.rejects(d.completeDomainRegistration(brand.id, {}, ali.id), /synthetic registration history failure/) }
  finally { rejectRegistrationAction = null }
  const pendingRegistration = await db.domain.findUniqueOrThrow({ where: { id: brand.id } })
  assert.equal(pendingRegistration.status, 'PENDING')
  assert.equal(pendingRegistration.registeredAt, null)
  assert.equal(pendingRegistration.expiresAt, null)
  const recorded = await Promise.allSettled([
    d.completeDomainRegistration(brand.id, {}, ali.id), d.completeDomainRegistration(brand.id, {}, ali.id),
  ])
  assert.equal(recorded.filter(result => result.status === 'fulfilled').length, 1)
  brand = await db.domain.findUniqueOrThrow({ where: { id: brand.id } })
  assert.equal(brand.status, 'ACTIVE')
  assert.equal(brand.expiresAt.getUTCFullYear(), new Date().getUTCFullYear() + 5)
  const registration = await db.domainAction.findFirstOrThrow({ where: { domainId: brand.id, kind: 'REGISTER' } })
  assert.equal(registration.status, 'DONE')
  assert.equal(registration.actorId, ali.id)
  assert.equal(registration.finishedAt?.getTime(), brand.registeredAt?.getTime())
  const storedExpiryDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Asia/Tehran' }).format(brand.expiresAt)
  const expiryNotice = await readNotice(brand.id, 'active')
  assert.ok(expiryNotice.bodyEn.includes(storedExpiryDate))
  assert.equal(domainOrderNoticeCopy(expiryNotice, 'en').title, 'Your domain is active')
  await assert.rejects(d.completeDomainRegistration(brand.id, {}, ali.id), /در انتظار ثبت نیست/)
  const saraBefore = await balance(sara)
  rejectDomainRefund = true
  try { await assert.rejects(d.cancelDomainOrder(old.id, 'transfer refused', ali.id), /synthetic refund rejection/) }
  finally { rejectDomainRefund = false }
  const pendingOrder = await db.domain.findUniqueOrThrow({ where: { id: old.id } })
  assert.equal(pendingOrder.status, 'PENDING')
  assert.equal(pendingOrder.authCode, old.authCode)
  assert.equal(await db.domainAction.count({ where: { domainId: old.id, kind: 'CANCEL' } }), 0)
  assert.equal(await db.userNotification.count({ where: { dedupeKey: `domain:${old.id}:cancelled` } }), 0)
  assert.equal(await balance(sara), saraBefore)
  const cancelled = await Promise.allSettled([
    d.cancelDomainOrder(old.id, 'transfer refused', ali.id), d.cancelDomainOrder(old.id, 'transfer refused', ali.id),
  ])
  assert.equal(cancelled.filter(result => result.status === 'fulfilled').length, 1)
  assert.equal(await db.domainAction.count({ where: { domainId: old.id, kind: 'CANCEL' } }), 1)
  assert.equal(await db.walletTx.count({ where: { idempotencyKey: `domain-refund:${old.orderId}`, userId: sara.id, type: 'REFUND' } }), 1)
  assert.equal(await balance(sara), saraBefore + 900_000n)
  const refundNotice = await readNotice(old.id, 'cancelled')
  const refundCopy = domainOrderNoticeCopy(refundNotice, 'en')
  assert.match(refundCopy.body, /refund was credited/)
  assert.equal(refundCopy.note, 'transfer refused')
  const unlinked = await db.domain.create({ data: {
    userId: sara.id, tldId: old.tldId, name: prefix + '-unlinked.' + com, status: 'PENDING', renewMinor: 100n,
  } })
  await d.cancelDomainOrder(unlinked.id, 'manual request', ali.id)
  assert.equal(await balance(sara), saraBefore + 900_000n)
  const noRefundNotice = await readNotice(unlinked.id, 'cancelled')
  assert.doesNotMatch(noRefundNotice.bodyEn, /refund/i)
  assert.doesNotMatch(noRefundNotice.bodyFa, /برگشت|بازپرداخت/)
  const { visibleDomainOrderCopy } = load('src/modules/notifications/server/domain-order-inbox.ts')
  const legacy = (row, name) => ({ ...row, bodyFa: `${name} ثبت نشد: historical reason. مبلغ به کیف پول شما برگشت.` })
  const checks = [legacy(refundNotice, old.name), legacy(noRefundNotice, unlinked.name)]
  const [paidCopy, unlinkedCopy] = await visibleDomainOrderCopy(sara.id, checks)
  assert.match(paidCopy.bodyEn, /refund was credited/)
  assert.doesNotMatch(unlinkedCopy.bodyEn, /refund/i)
  assert.ok(unlinkedCopy.bodyEn.includes('historical reason'))
  assert.equal((await readNotice(old.id, 'cancelled')).bodyFa, refundNotice.bodyFa, 'historical projection does not rewrite stored rows')
  const transfer = await db.domainAction.findFirstOrThrow({ where: { domainId: old.id, kind: 'TRANSFER' } })
  assert.equal(transfer.status, 'FAILED', 'cancellation did not complete registry work')
  assert.ok(transfer.finishedAt)
  const { memberDomainHistory } = load('src/modules/hosting/server/service-history.ts')
  const cancelHistory = await memberDomainHistory(sara.id, old.id, null)
  assert.ok(cancelHistory.rows.some(row => row.kind === 'CANCEL' && row.status === 'DONE'))
  assert.ok(cancelHistory.rows.some(row => row.kind === 'TRANSFER' && row.status === 'FAILED'))
  assert.equal(await memberDomainHistory(ali.id, old.id, null), null)
  // Replay the old ledger shape. History must not report a transfer that never happened.
  await db.domainAction.update({ where: { id: transfer.id }, data: { status: 'DONE' } })
  assert.ok((await memberDomainHistory(sara.id, old.id, null)).rows.some(row => row.kind === 'TRANSFER' && row.status === 'FAILED'))
  assert.equal((await db.domainAction.findUniqueOrThrow({ where: { id: transfer.id } })).status, 'DONE')
  await db.domainAction.update({ where: { id: transfer.id }, data: { status: 'FAILED' } })
  await assert.rejects(d.cancelDomainOrder(old.id, '', ali.id), /هنوز ثبت نشده/)
  assert.equal(await balance(sara), saraBefore + 900_000n)
  assert.equal((await d.domainOrderQuote({ name: `old.${com}`, transfer: true, authCode: 'x-1234' })).amountMinor, 900_000n, 'a cancelled order frees the name')

  // ---- Renewal: from the expiry date, once per order, a registry task for staff.
  const expiry = brand.expiresAt
  const unavailable = await db.domain.create({ data: {
    userId: ali.id, tldId: brand.tldId, name: prefix + '-unavailable.' + ir, status: 'ACTIVE',
    registeredAt: brand.registeredAt, expiresAt: expiry, renewMinor: brand.renewMinor, currency: brand.currency,
  } })
  const beforeUnavailable = await balance(ali)
  let afterUnavailableCharge
  beforeRenewalFulfillment = async jobId => {
    beforeRenewalFulfillment = undefined
    const job = await db.fulfillmentJob.findUniqueOrThrow({ where: { id: jobId } })
    assert.equal(job.kind, 'DOMAIN_RENEW')
    afterUnavailableCharge = await balance(ali)
    await db.domain.update({ where: { id: unavailable.id }, data: { status: 'CANCELLED' } })
    rejectRenewalRefundAction = `renew:order:${job.orderId}`
  }
  let unavailableRenewal
  try { unavailableRenewal = await pay(ali, { domainRenew: { domainId: unavailable.id, years: 1 } }) }
  finally { beforeRenewalFulfillment = undefined; rejectRenewalRefundAction = undefined }
  assert.equal(unavailableRenewal.ok, true, JSON.stringify(unavailableRenewal))
  const unavailableOrderId = unavailableRenewal.data.orderId
  const refundHistoryKey = `renew:order:${unavailableOrderId}`
  const refundHistory = () => db.domainAction.findUnique({ where: { idempotencyKey: refundHistoryKey } })
  const refundEntry = () => db.walletTx.findUnique({ where: { idempotencyKey: `domain-refund:${unavailableOrderId}` } })
  const delayedRenewal = await db.fulfillmentJob.findFirstOrThrow({ where: { orderId: unavailableOrderId, kind: 'DOMAIN_RENEW' } })
  assert.equal(delayedRenewal.status, 'FAILED')
  assert.match(delayedRenewal.lastError, /synthetic renewal refund history failure/)
  assert.ok(afterUnavailableCharge < beforeUnavailable)
  assert.equal(await balance(ali), afterUnavailableCharge, 'the refund rolls back when its history cannot be written')
  assert.equal(await refundEntry(), null)
  assert.equal(await refundHistory(), null)
  const refundAttempts = await Promise.all([d.applyDomainRenewal(unavailableOrderId), d.applyDomainRenewal(unavailableOrderId)])
  assert.equal(refundAttempts.filter(result => result.refunded).length, 1)
  assert.equal(refundAttempts.filter(result => result.repeated).length, 1)
  assert.equal(await balance(ali), beforeUnavailable)
  const recordedRefund = await refundEntry()
  assert.equal(recordedRefund.userId, ali.id)
  assert.equal(recordedRefund.orderId, unavailableOrderId)
  assert.equal(recordedRefund.amountMinor, (beforeUnavailable - afterUnavailableCharge) * 10n)
  assert.equal((await refundHistory()).status, 'FAILED')
  assert.equal((await db.domain.findUniqueOrThrow({ where: { id: unavailable.id } })).status, 'CANCELLED')
  await db.fulfillmentJob.update({ where: { id: delayedRenewal.id }, data: { availableAt: new Date(0) } })
  assert.equal((await jobs.processFulfillmentJob(delayedRenewal.id)).ok, true)
  assert.equal((await db.fulfillmentJob.findUniqueOrThrow({ where: { id: delayedRenewal.id } })).status, 'DONE')
  assert.equal(await balance(ali), beforeUnavailable)

  const beforeRenewal = await balance(ali)
  beforeRenewalFulfillment = async jobId => {
    beforeRenewalFulfillment = undefined
    const job = await db.fulfillmentJob.findUniqueOrThrow({ where: { id: jobId } })
    assert.equal(job.kind, 'DOMAIN_RENEW')
    rejectRenewalNotice = `domain:${brand.id}:renewed:${job.orderId}`
  }
  let renewal
  try { renewal = await pay(ali, { domainRenew: { domainId: brand.id, years: 1 } }) }
  finally { beforeRenewalFulfillment = undefined; rejectRenewalNotice = undefined }
  assert.equal(renewal.ok, true, JSON.stringify(renewal))
  const renewalJob = await db.fulfillmentJob.findFirstOrThrow({ where: { orderId: renewal.data.orderId, kind: 'DOMAIN_RENEW' } })
  const renewalActionWhere = { idempotencyKey: `renew:order:${renewal.data.orderId}` }
  const renewalNoticeWhere = { dedupeKey: `domain:${brand.id}:renewed:${renewal.data.orderId}` }
  assert.equal(renewalJob.status, 'FAILED', 'checkout retains a retryable fulfillment when its notice cannot be stored')
  assert.match(renewalJob.lastError, /synthetic renewal inbox failure/)
  assert.equal((await db.domain.findUniqueOrThrow({ where: { id: brand.id } })).expiresAt.getTime(), expiry.getTime())
  assert.equal(await db.domainAction.findUnique({ where: renewalActionWhere }), null)
  assert.equal(await db.userNotification.findUnique({ where: renewalNoticeWhere }), null)
  assert.equal(await balance(ali), beforeRenewal - 160_000n)
  await db.fulfillmentJob.update({ where: { id: renewalJob.id }, data: { availableAt: new Date(0) } })
  const renewed = await Promise.all([jobs.processFulfillmentJob(renewalJob.id), d.applyDomainRenewal(renewal.data.orderId)])
  assert.equal(renewed[0].ok, true)
  assert.equal((await db.fulfillmentJob.findUniqueOrThrow({ where: { id: renewalJob.id } })).status, 'DONE')
  await d.applyDomainRenewal(renewal.data.orderId); await d.applyDomainRenewal(renewal.data.orderId)
  brand = await db.domain.findUniqueOrThrow({ where: { id: brand.id } })
  assert.equal(brand.expiresAt.getUTCFullYear(), expiry.getUTCFullYear() + 1, 'one year added to the expiry, once')
  const renewTask = await db.domainAction.findUniqueOrThrow({ where: renewalActionWhere })
  assert.equal(renewTask.status, 'WAITING')
  const renewalNotice = await db.userNotification.findUniqueOrThrow({ where: renewalNoticeWhere })
  assert.equal(renewalNotice.userId, ali.id)
  assert.equal(renewalNotice.titleFa, 'تمدید دامنه در انتظار ثبت است')
  assert.equal(renewalNotice.titleEn, 'Domain renewal is pending registry confirmation')
  const pendingCopy = domainRenewalNoticeCopy(renewalNotice, 'en')
  assert.match(pendingCopy.body, /Registry confirmation is pending/)
  assert.ok(pendingCopy.body.includes(brand.name))
  assert.ok((await memberDomainHistory(ali.id, brand.id, null)).rows.some(row => row.kind === 'RENEW' && row.status === 'WAITING'))
  const customerNote = 'fixture confirmation for the customer'
  const taskNoticeWhere = { dedupeKey: `domain:${brand.id}:task:${renewTask.id}` }
  rejectRenewalNotice = taskNoticeWhere.dedupeKey
  try { await assert.rejects(d.completeDomainTask(renewTask.id, ali.id, customerNote), /synthetic renewal inbox failure/) }
  finally { rejectRenewalNotice = undefined }
  assert.equal((await db.domainAction.findUniqueOrThrow({ where: { id: renewTask.id } })).status, 'WAITING')
  assert.equal(await db.domainAction.count({ where: { domainId: brand.id, kind: 'NOTE', detail: customerNote } }), 0)
  assert.equal(await db.userNotification.findUnique({ where: taskNoticeWhere }), null)
  const completions = await Promise.allSettled([
    d.completeDomainTask(renewTask.id, ali.id, customerNote), d.completeDomainTask(renewTask.id, ali.id, customerNote),
  ])
  assert.equal(completions.filter(result => result.status === 'fulfilled').length, 1)
  assert.equal(completions.find(result => result.status === 'rejected').reason.status, 409)
  assert.equal(await db.domainAction.count({ where: { domainId: brand.id, kind: 'NOTE', detail: customerNote } }), 1)
  assert.ok((await memberDomainHistory(ali.id, brand.id, null)).rows.some(row => row.kind === 'RENEW' && row.status === 'DONE'))
  assert.equal(await memberDomainHistory(sara.id, brand.id, null), null)
  assert.equal(await balance(ali), beforeRenewal - 160_000n)
  const taskNotice = await db.userNotification.findUniqueOrThrow({ where: taskNoticeWhere })
  assert.equal(taskNotice.userId, ali.id)
  assert.equal(taskNotice.kind, 'HOSTING')
  assert.equal(taskNotice.href, `/dashboard/domains/${brand.id}`)
  assert.equal(taskNotice.titleFa, 'درخواست دامنه انجام شد')
  assert.equal(taskNotice.bodyFa, `${renewTask.detail} برای ${brand.name} انجام شد. ${customerNote}`)
  const confirmedCopy = domainRenewalNoticeCopy(taskNotice, 'en')
  assert.match(confirmedCopy.body, /was recorded at the registry/)
  assert.equal(confirmedCopy.note, customerNote)
  assert.equal(taskNotice.titleEn, 'Domain request completed')
  assert.equal(taskNotice.bodyEn, `Your request for ${brand.name} has been completed. View the domain details for more information.`)
  assert.equal((await pay(sara, { domainRenew: { domainId: brand.id, years: 1 } })).code, 'DOMAIN_NOT_FOUND', 'nobody renews another member\'s domain')

  // ---- Customer: name servers, transfer code once a day, ownership.
  assert.deepEqual((await d.requestNameservers(ali.id, brand.id, 'ns1.host.ir\nns2.host.ir')).nameservers, ['ns1.host.ir', 'ns2.host.ir'])
  assert.equal(await db.domainAction.count({ where: { domainId: brand.id, kind: 'NAMESERVERS', status: 'WAITING' } }), 1)
  await d.requestNameservers(ali.id, brand.id, ['ns3.host.ir', 'ns4.host.ir'])
  assert.equal(await db.domainAction.count({ where: { domainId: brand.id, kind: 'NAMESERVERS', status: 'WAITING' } }), 1, 'a newer request replaces the waiting one')
  await d.requestAuthCode(ali.id, brand.id)
  await assert.rejects(d.requestAuthCode(ali.id, brand.id), /امروز/)
  assert.equal(await d.memberDomain(sara.id, brand.id), null)
  await assert.rejects(d.requestNameservers(sara.id, brand.id, 'ns1.a.ir ns2.a.ir'), /پیدا نشد/)
  assert.ok(!('authCode' in (await d.memberDomain(ali.id, brand.id))))
  const transferCode = 'synthetic-epp-only-42'
  const authTask = await db.domainAction.findFirstOrThrow({ where: { domainId: brand.id, kind: 'AUTHCODE', status: 'WAITING' } })
  const authNoticeWhere = { dedupeKey: `domain:${brand.id}:task:${authTask.id}` }
  const fixtureCredentialKey = process.env.PANEL_CREDENTIAL_KEY
  delete process.env.PANEL_CREDENTIAL_KEY
  try { await assert.rejects(d.completeDomainTask(authTask.id, sara.id, transferCode), { status: 503 }) }
  finally { process.env.PANEL_CREDENTIAL_KEY = fixtureCredentialKey }
  assert.equal((await db.domainAction.findUniqueOrThrow({ where: { id: authTask.id } })).detail, authTask.detail)
  rejectRenewalNotice = authNoticeWhere.dedupeKey
  try { await assert.rejects(d.completeDomainTask(authTask.id, sara.id, transferCode), /synthetic renewal inbox failure/) }
  finally { rejectRenewalNotice = undefined }
  assert.equal((await db.domainAction.findUniqueOrThrow({ where: { id: authTask.id } })).detail, authTask.detail)
  await assert.rejects(d.revealDomainTransferCode(ali.id, brand.id, async () => {}), { status: 409 })
  const authFinish = await Promise.allSettled([
    d.completeDomainTask(authTask.id, sara.id, transferCode), d.completeDomainTask(authTask.id, sara.id, transferCode),
  ])
  assert.equal(authFinish.filter(result => result.status === 'fulfilled').length, 1)
  assert.equal(authFinish.find(result => result.status === 'rejected').reason.status, 409)
  const authNotice = await db.userNotification.findUniqueOrThrow({ where: authNoticeWhere })
  const { domainTransferNoticeCopy } = load('src/modules/notifications/domain/domain-transfer-notice-copy.ts')
  assert.match(domainTransferNoticeCopy(authNotice, 'en').body, /was saved when this request was closed/)
  assert.equal(authNotice.bodyFa.includes(transferCode), false, 'a transfer code must not appear in the completion notice')
  const result = await db.domainAction.findUniqueOrThrow({ where: { id: authTask.id } })
  assert.equal(result.status, 'DONE')
  assert.match(result.detail, /:encv1:/)
  assert.equal(result.detail.includes(transferCode), false)
  assert.equal(await db.domainAction.count({ where: { domainId: brand.id, kind: 'NOTE', detail: transferCode } }), 0)
  const transferHistory = await memberDomainHistory(ali.id, brand.id, null)
  assert.ok(transferHistory.rows.some(row => row.kind === 'AUTHCODE' && row.status === 'DONE'))
  const privateView = await d.memberDomain(ali.id, brand.id)
  assert.equal(privateView.hasTransferCode, true)
  const staffView = await d.adminDomains({ q: brand.name })
  for (const payload of [transferHistory, privateView, staffView, authNotice]) {
    const serialized = JSON.stringify(payload)
    assert.ok(!serialized.includes(transferCode) && !serialized.includes(result.detail))
  }
  await assert.rejects(d.revealDomainTransferCode(sara.id, brand.id, async () => {}), { status: 404 })
  await assert.rejects(d.revealDomainTransferCode(ali.id, brand.id, async () => { throw Error('fixture audit unavailable') }), /fixture audit unavailable/)
  assert.equal(await d.revealDomainTransferCode(ali.id, brand.id, async () => {}), transferCode)
  await db.domainAction.update({ where: { id: authTask.id }, data: { idempotencyKey: `authcode:${brand.id}:2000-01-01` } })
  await d.requestAuthCode(ali.id, brand.id)
  assert.equal((await d.memberDomain(ali.id, brand.id)).hasTransferCode, false)
  await assert.rejects(d.revealDomainTransferCode(ali.id, brand.id, async () => {}), { status: 409 })
  const noCodeTask = await db.domainAction.findFirstOrThrow({ where: { domainId: brand.id, kind: 'AUTHCODE', status: 'WAITING' } })
  await d.completeDomainTask(noCodeTask.id, sara.id)
  const noCodeNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: `domain:${brand.id}:task:${noCodeTask.id}` } })
  assert.match(domainTransferNoticeCopy(noCodeNotice, 'en').body, /without saving a code/)
  assert.equal((await d.memberDomain(ali.id, brand.id)).hasTransferCode, false)
  await assert.rejects(d.revealDomainTransferCode(ali.id, brand.id, async () => {}), { status: 409 })

  // ---- Lifecycle: reminder, wallet renewal from three days before, expiry.
  const now = new Date()
  await db.domain.update({ where: { id: brand.id }, data: { expiresAt: new Date(now.getTime() + 29.5 * DAY) } })
  await d.runDomainLifecycle(now); await d.runDomainLifecycle(now)
  assert.equal(await db.userNotification.count({ where: { userId: ali.id, dedupeKey: { contains: `domain:${brand.id}:due:30:` } } }), 1)
  const optIn = 'تمدید خودکار از کیف پول روشن شد'
  const optInRows = () => db.domainAction.count({ where: { domainId: brand.id, kind: 'NOTE', detail: optIn } })
  const optInBefore = await optInRows()
  const walletBeforeOptIn = await balance(ali)
  rejectAutoRenewAction = brand.id
  try {
    await assert.rejects(d.setDomainAutoRenew(ali.id, brand.id, true), /synthetic domain renewal history failure/)
  } finally { rejectAutoRenewAction = undefined }
  assert.equal((await db.domain.findUniqueOrThrow({ where: { id: brand.id } })).autoRenew, false)
  assert.equal(await optInRows(), optInBefore)
  await assert.rejects(d.setDomainAutoRenew(sara.id, brand.id, true), error => error.status === 404)
  assert.deepEqual(await Promise.all([d.setDomainAutoRenew(ali.id, brand.id, true), d.setDomainAutoRenew(ali.id, brand.id, true)]),
    [{ autoRenew: true }, { autoRenew: true }])
  assert.equal(await optInRows(), optInBefore + 1)
  assert.equal(await balance(ali), walletBeforeOptIn)
  const soon = new Date(now.getTime() + 2 * DAY)
  await db.domain.update({ where: { id: brand.id }, data: { expiresAt: soon } })
  const wallet = await balance(ali)
  const automaticKey = `domain-renew-${brand.id}-${soon.getTime()}`
  const currentDomain = () => db.domain.findUniqueOrThrow({ where: { id: brand.id } })
  const noAutomaticPayment = async () => {
    assert.equal(await balance(ali), wallet)
    assert.equal(await db.order.findUnique({ where: { idempotencyKey: automaticKey } }), null)
    assert.equal(await db.invoice.findUnique({ where: { idempotencyKey: 'checkout:' + automaticKey + ':invoice' } }), null)
    assert.equal(await db.userNotification.count({ where: { userId: ali.id, dedupeKey: { startsWith: `domain:${brand.id}:renew-failed:` } } }), 0)
  }
  onScheduledCheckout = async () => {
    onScheduledCheckout = undefined
    await d.setDomainAutoRenew(ali.id, brand.id, false)
  }
  await d.runDomainLifecycle(now)
  assert.equal(onScheduledCheckout, undefined, 'the worker reached checkout after observing consent')
  await noAutomaticPayment()
  assert.equal((await currentDomain()).expiresAt.getTime(), soon.getTime())
  await d.setDomainAutoRenew(ali.id, brand.id, true)
  const nextTerm = new Date(now.getTime() + 365 * DAY)
  onScheduledCheckout = async () => {
    onScheduledCheckout = undefined
    await db.domain.update({ where: { id: brand.id }, data: { expiresAt: nextTerm } })
  }
  await d.runDomainLifecycle(now)
  assert.equal(onScheduledCheckout, undefined)
  await noAutomaticPayment()
  assert.equal((await currentDomain()).expiresAt.getTime(), nextTerm.getTime())
  await db.domain.update({ where: { id: brand.id }, data: { expiresAt: soon } })
  failRenewalEnqueue = true
  try { await d.runDomainLifecycle(now) } finally { failRenewalEnqueue = false }
  await noAutomaticPayment()
  assert.equal((await currentDomain()).expiresAt.getTime(), soon.getTime())
  await d.runDomainLifecycle(now); await d.runDomainLifecycle(now)
  assert.equal(await balance(ali), wallet - 160_000n, 'renewed from the wallet once')
  assert.ok((await db.domain.findUniqueOrThrow({ where: { id: brand.id } })).expiresAt > new Date(now.getTime() + 300 * DAY))

  const { readServiceHistoryCursor } = load('src/modules/hosting/server/service-history.ts')
  const walletRow = await db.walletAccount.findUniqueOrThrow({ where: { userId_currency: { userId: ali.id, currency: 'IRR' } } })
  await db.walletAccount.update({ where: { id: walletRow.id }, data: { balanceMinor: 10n } })
  const lowFundsTerm = new Date(now.getTime() + 1.5 * DAY)
  await db.domain.update({ where: { id: brand.id }, data: { expiresAt: lowFundsTerm } })
  const oldTerms = Array.from({ length: 22 }, (_, i) => new Date(Date.UTC(2025, 0, i + 1)).toISOString())
  const oldNotice = term => ({ userId: ali.id, kind: 'HOSTING', createdAt: new Date(+now - 1000),
    dedupeKey: `domain:${brand.id}:renew-failed:${term}`, href: '/dashboard', titleFa: 'private-domain-notice', titleEn: 'private-domain-notice' })
  await db.userNotification.createMany({ data: [
    ...oldTerms.map(oldNotice), { ...oldNotice('bad-term') },
    { ...oldNotice('2025-02-01T00:00:00.000Z'), userId: sara.id },
  ] })
  await Promise.all([d.runDomainLifecycle(now), d.runDomainLifecycle(now)])
  const failureKey = `domain:${brand.id}:renew-failed:${lowFundsTerm.toISOString()}`
  const failureNotice = await db.userNotification.findUniqueOrThrow({ where: { dedupeKey: failureKey } })
  assert.match(domainRenewalNoticeCopy(failureNotice, 'en').body, /balance was too low/)
  const action = await db.domainAction.findUniqueOrThrow({ where: { idempotencyKey: `renew:wallet-failed:${brand.id}:${lowFundsTerm.toISOString()}` } })
  assert.equal(action.domainId, brand.id)
  assert.equal(action.createdAt.toISOString(), failureNotice.createdAt.toISOString())
  assert.equal(await balance(ali), 1n, 'failed attempts leave the wallet untouched')
  assert.equal((await db.domain.findUniqueOrThrow({ where: { id: brand.id } })).expiresAt.toISOString(), lowFundsTerm.toISOString())
  const history = []
  let cursor = null
  for (let index = 0; index < 3; index++) {
    const page = await memberDomainHistory(ali.id, brand.id, cursor)
    history.push(...page.rows)
    if (!page.next) break
    cursor = readServiceHistoryCursor(page.next)
    assert.ok(cursor, 'domain history accepts cursors from each ledger')
  }
  const failures = history.filter(row => row.kind === 'RENEW' && row.status === 'FAILED')
  assert.equal(failures.length, 23, 'new and retained past failures appear once each')
  assert.equal(new Set(failures.map(row => row.source + ':' + row.id)).size, 23)
  assert.equal(failures[0].source, 'record')
  assert.equal(failures[0].id, String(action.id))
  assert.equal(failures[0].createdAt, failureNotice.createdAt.toISOString())
  assert.equal(failures.filter(row => row.source === 'notice').length, 22)
  assert.doesNotMatch(JSON.stringify(history), /private-domain-notice|renew-failed:/)
  assert.equal(await memberDomainHistory(sara.id, brand.id, null), null)
  await db.walletAccount.update({ where: { id: walletRow.id }, data: { balanceMinor: walletRow.balanceMinor } })
  const past = new Date(now.getTime() - DAY)
  const expiryKey = `domain:${brand.id}:expired:${past.toISOString()}`
  const expiryRows = () => db.domainAction.findMany({ where: { domainId: brand.id, kind: 'EXPIRE' } })
  const expiryInbox = () => db.userNotification.findUnique({ where: { dedupeKey: expiryKey } })
  const beforeExpiry = await balance(ali)
  await db.domain.update({ where: { id: brand.id }, data: { expiresAt: past, autoRenew: false } })
  for (const fail of ['history', 'inbox']) {
    rejectExpiryAction = fail === 'history' ? brand.id : undefined
    rejectExpiryNotice = fail === 'inbox' ? expiryKey : undefined
    try { assert.ok((await d.runDomainLifecycle(now)).failed > 0) }
    finally { rejectExpiryAction = undefined; rejectExpiryNotice = undefined }
    assert.equal((await currentDomain()).status, 'ACTIVE', 'expiry failure rolls back the status')
    assert.deepEqual(await expiryRows(), [])
    assert.equal(await expiryInbox(), null)
  }
  await Promise.all([d.runDomainLifecycle(now), d.runDomainLifecycle(now)])
  assert.equal((await currentDomain()).status, 'EXPIRED')
  const expired = await expiryRows()
  assert.equal(expired.length, 1)
  assert.equal(expired[0].actor, 'SYSTEM')
  assert.equal(expired[0].finishedAt.toISOString(), now.toISOString())
  assert.equal((await expiryInbox()).userId, ali.id)
  assert.equal(await balance(ali), beforeExpiry)
  assert.ok((await memberDomainHistory(ali.id, brand.id, null)).rows.some(row => row.kind === 'EXPIRE' && row.status === 'DONE'))
  assert.equal(await memberDomainHistory(sara.id, brand.id, null), null)

  // ---- A price-list row with domains is kept; recovery finds a lost order.
  await assert.rejects(d.deleteTld(tldIr.id), /دامنهٔ ثبت‌شده/)
  const lost = await pay(sara, { domainOrder: { name: `unknown-lost.${com}`, years: 1 } })
  assert.equal(lost.ok, true, JSON.stringify(lost))
  await db.domainAction.deleteMany({ where: { domain: { orderId: lost.data.orderId } } })
  await db.domain.deleteMany({ where: { orderId: lost.data.orderId } })
  await db.fulfillmentJob.deleteMany({ where: { orderId: lost.data.orderId } })
  assert.ok((await d.domainOrdersWithoutDelivery(50)).some((row) => row.orderId === lost.data.orderId))
  const again = await jobs.enqueueOrderFulfillment({ orderId: lost.data.orderId, invoiceId: lost.data.invoiceId })
  await jobs.processFulfillmentJob(again.id)
  assert.ok(await db.domain.findUnique({ where: { orderId: lost.data.orderId } }))
  console.log('domains: price list, search, ordering, transfer, race, staff registration and cancellation, renewal, name servers, lifecycle and recovery verified')
}

main().catch((error) => { console.error(error.stack || error); process.exitCode = 1 }).finally(async () => {
  try {
    const ids = owned.users
    const orders = (await db.order.findMany({ where: { userId: { in: ids } }, select: { id: true } })).map((row) => row.id)
    const notes = (await db.userNotification.findMany({ where: { userId: { in: ids } }, select: { id: true } })).map((row) => row.id)
    for (const id of notes) await db.backgroundJob.deleteMany({ where: { kind: 'notification.deliver', payload: { startsWith: `{"notificationId":${id},` } } })
    await db.userNotification.deleteMany({ where: { userId: { in: ids } } })
    await db.domain.deleteMany({ where: { userId: { in: ids } } })
    await db.fulfillmentJob.deleteMany({ where: { orderId: { in: orders } } })
    await db.orderEvent.deleteMany({ where: { orderId: { in: orders } } }).catch(() => undefined)
    await db.payment.deleteMany({ where: { userId: { in: ids } } })
    await db.walletTx.deleteMany({ where: { userId: { in: ids } } })
    await db.invoice.deleteMany({ where: { userId: { in: ids } } })
    await db.order.deleteMany({ where: { id: { in: orders } } })
    await db.domainTld.deleteMany({ where: { id: { in: owned.tlds } } })
    await db.walletAccount.deleteMany({ where: { userId: { in: ids } } })
    await db.user.deleteMany({ where: { id: { in: ids } } })
  } finally { await db.$disconnect() }
})
