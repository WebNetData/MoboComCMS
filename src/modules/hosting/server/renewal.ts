// Renewal of fixed-term hosting services: the price the customer pays to extend, applying a paid renewal once,
// automatic renewal from the wallet, reminders, suspension and termination by due date. Spec slice 3.
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { logEvent } from '@/platform/observability/logger'
import { getModuleSettings, isModuleEnabled } from '@/extensions/server/modules'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { legacyNumber, normalizeCurrency } from '@/shared/money'
import { cycleMeta } from '@/modules/hosting/domain/catalog'
import { lifecycleSettings, lifecycleStep, renewedDue, type LifecycleSettings } from '@/modules/hosting/domain/services'
import { renewalWalletReasonLabels } from '@/modules/hosting/domain/workspace'
import { walletRenewalFailureActionPrefix, walletRenewalFailureDetail } from '@/modules/hosting/domain/service-history'
import { findCurrentRenewalInvoices } from './renewal-workspace'
import { hasUnappliedPaidRenewal, matchesRenewalTerm, renewalTermOrders } from './renewal-terms'
import { cancelWaitingServiceActions } from './termination-actions'
import { HostingRefusal } from '@/modules/hosting/server/services'
import { cloudManaged,queueServiceOperation,recoverCloudOperations } from '@/modules/hosting/server/cloud-operations'

const DAY = 86_400_000
const parseMeta = (value: string): Record<string, unknown> => { try { return JSON.parse(value || '{}') } catch { return {} } }
type NoticeCopy = { titleFa: string; titleEn: string; bodyFa: string; bodyEn: string }
const hostingNotice = (userId: number, serviceId: number, key: string, copy: NoticeCopy) =>
  ({ userId, kind: 'HOSTING', dedupeKey: `hosting:${serviceId}:${key}`, ...copy, href: `/dashboard/services/${serviceId}` })
const notify = (userId: number, serviceId: number, key: string, copy: NoticeCopy) =>
  createInboxEvent(hostingNotice(userId, serviceId, key, copy))
    .then(() => 1).catch((error) => { logEvent('error', 'hosting.notify_failed', { serviceId, key, error }); return 0 })

/** Whether the service's current suspension is the system's, for an unpaid term (not staff, e.g. for abuse). */
async function unpaidSuspension(serviceId: number, reader: Pick<Prisma.TransactionClient, 'hostingAction'> = db) {
  const last = await reader.hostingAction.findFirst({ where: { serviceId, kind: { in: ['SUSPEND', 'UNSUSPEND'] } }, orderBy: { id: 'desc' }, select: { kind: true, actor: true } })
  return last?.kind === 'SUSPEND' && last.actor === 'SYSTEM'
}

// ============ Checkout ============

/** Extending one of the customer's own services by one term, at the price fixed when it was bought. */
export async function hostingRenewalQuote(serviceId: number, userId: number, reader: Pick<Prisma.TransactionClient, 'hostingService'> = db) {
  const service = await reader.hostingService.findFirst({ where: { id: serviceId, userId }, select: { id: true, status: true, cycle: true, priceMinor: true, currency: true, label: true, nextDueAt: true } })
  if (!service) throw new HostingRefusal('سرویس پیدا نشد', 404, 'HOSTING_SERVICE_NOT_FOUND')
  if (!['ACTIVE', 'SUSPENDED'].includes(service.status)) throw new HostingRefusal('این سرویس قابل تمدید نیست', 409, 'HOSTING_NOT_RENEWABLE')
  if (service.cycle === 'HOURLY' || !service.nextDueAt) throw new HostingRefusal('سرویس ساعتی تمدید ندارد و از کیف پول کم می‌شود', 409, 'HOSTING_NOT_RENEWABLE')
  if (service.priceMinor <= 0n) throw new HostingRefusal('مبلغ تمدید این سرویس تعیین نشده است؛ با پشتیبانی تماس بگیرید', 409, 'HOSTING_NO_PRICE')
  return {
    currency: service.currency,
    amountMinor: service.priceMinor,
    label: `تمدید ${service.label}`,
    meta: { kind: 'hosting-renewal', serviceId: service.id, cycle: service.cycle, priceMinor: service.priceMinor.toString(), productName: service.label, dueAt: service.nextDueAt.toISOString(), contentPath: `/dashboard/services/${service.id}` },
  }
}

async function lockRenewalService(tx: Prisma.TransactionClient, serviceId: number, userId: number) {
  if (!process.env.DATABASE_URL?.startsWith('file:')) {
    await tx.$queryRaw`SELECT id FROM "HostingService" WHERE id = ${serviceId} AND "userId" = ${userId} FOR UPDATE`
  }
}

/** Serialize renewal order and invoice creation for the still-current term. */
export async function claimRenewalCheckout(tx: Prisma.TransactionClient, userId: number, serviceId: number, dueAt: unknown, priceMinor: bigint, currency: string, automaticRenewalTerm?: string) {
  if (!await isModuleEnabled('hosting', tx)) throw new HostingRefusal('تمدید سرویس غیرفعال است', 403, 'HOSTING_DISABLED')
  await lockRenewalService(tx, serviceId, userId)
  if (automaticRenewalTerm !== undefined && !await tx.hostingService.findFirst({
    where: { id: serviceId, userId, autoRenew: true, nextDueAt: new Date(automaticRenewalTerm) }, select: { id: true },
  })) throw new HostingRefusal('تمدید خودکار خاموش شده یا سررسید تغییر کرده است.', 409, 'AUTOMATIC_RENEWAL_CHANGED')
  const current = await hostingRenewalQuote(serviceId, userId, tx)
  if (current.meta.dueAt !== dueAt || current.amountMinor !== priceMinor || normalizeCurrency(current.currency) !== currency) {
    throw new HostingRefusal('سررسید یا مبلغ تمدید تغییر کرده است. صفحهٔ سرویس را تازه کنید.', 409, 'HOSTING_RENEWAL_CHANGED')
  }
  const now = new Date()
  const candidates = await tx.order.findMany({
    where: {
      ...renewalTermOrders(userId, current.meta.dueAt),
      OR: [
        { status: 'PAID', invoice: { is: { userId, status: 'PAID' } } },
        { status: 'PENDING', invoice: { is: { userId, status: 'UNPAID', OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } } },
      ],
    },
    orderBy: [{ status: 'asc' }, { id: 'desc' }],
    select: { id: true, meta: true },
  })
  return candidates.find(order => matchesRenewalTerm(order, serviceId, current.meta.dueAt))?.id ?? null
}

// ============ Fulfilment ============

/**
 * A paid renewal adds one term to the due date, once per order (the action's unique key). A service suspended by
 * the system for this unpaid term opens again; one suspended by staff stays suspended. If the service was
 * terminated while the payment was on its way, the money goes back to the wallet instead.
 */
export async function applyHostingRenewal(orderId: number) {
  const order = await db.order.findUnique({ where: { id: orderId }, select: { id: true, userId: true, status: true, meta: true, totalMinor: true, currency: true, invoice: { select: { id: true, number: true } } } })
  if (!order || order.status !== 'PAID' || order.userId === null) throw new Error('hosting renewal order is not paid')
  const buyerId = order.userId
  const meta = parseMeta(order.meta)
  const serviceId = Number(meta.serviceId)
  if (meta.kind !== 'hosting-renewal' || !serviceId) throw new Error('hosting renewal order has no service')
  const key = `renew:order:${order.id}`
  const outcome = await db.$transaction(async tx => {
    await lockRenewalService(tx, serviceId, buyerId)
    const service = await tx.hostingService.findUnique({ where: { id: serviceId } })
    if (!service || service.userId !== buyerId) throw new Error('hosting renewal service is missing or not the buyer\'s')

    const previous = await tx.hostingAction.findUnique({ where: { idempotencyKey: key }, select: { status: true } })
    if (previous) return { kind: 'repeated' as const, done: previous.status === 'DONE', service }

    const previousDue = service.nextDueAt
    const oldTerm = meta.renewalTermBound === true && previousDue?.toISOString() !== meta.dueAt
    if (service.status === 'TERMINATED' || !previousDue || oldTerm) {
      const reason = service.status === 'TERMINATED' || !previousDue ? 'سرویس حذف شده بود' : 'سررسید سرویس پس از ساخت فاکتور تغییر کرده بود'
      const refund = await moveWallet({
        userId: buyerId, amount: legacyNumber(order.totalMinor, normalizeCurrency(order.currency)), currency: order.currency,
        type: 'REFUND', description: `برگشت تمدید ${service.label} (${reason})`, orderId: order.id,
        invoiceId: order.invoice?.id ?? null, idempotencyKey: `hosting-renew-refund:${order.id}`,
      }, tx)
      if (!refund.ok) throw new Error(`renewal refund failed: ${refund.message || ''}`)
      await tx.hostingAction.create({ data: { serviceId: service.id, actorId: order.userId, actor: 'SYSTEM', kind: 'RENEW', status: 'FAILED', idempotencyKey: key, detail: `${reason}؛ مبلغ به کیف پول برگشت`, finishedAt: new Date() } })
      return { kind: 'refunded' as const, reason, service }
    }

    const reopen = service.status === 'SUSPENDED' && await unpaidSuspension(service.id, tx)
    const remote = reopen && await cloudManaged(service.providerId, tx)
    const nextDueAt = renewedDue(previousDue, service.cycle)
    const now = new Date()
    const reopened = reopen && !remote
    await tx.hostingAction.create({ data: { serviceId: service.id, actorId: order.userId, actor: 'CUSTOMER', kind: 'RENEW', status: 'DONE', idempotencyKey: key, detail: `تمدید ${cycleMeta(service.cycle)?.label || ''}`.trim(), finishedAt: now } })
    const updated = await tx.hostingService.updateMany({
      where: { id: service.id, nextDueAt: service.nextDueAt, status: service.status },
      data: { nextDueAt, ...(reopened ? { status: 'ACTIVE', suspendedAt: null } : {}) },
    })
    if (updated.count !== 1) throw new Error('hosting service changed during renewal; retry')
    if (reopened) await tx.hostingAction.create({ data: { serviceId: service.id, actor: 'SYSTEM', kind: 'UNSUSPEND', detail: 'تمدید پرداخت شد', finishedAt: now } })
    return { kind: 'applied' as const, service, remote, reopened, nextDueAt }
  })

  const { service } = outcome
  if (outcome.kind === 'repeated') {
    if (outcome.done && service.status === 'SUSPENDED' && service.nextDueAt && service.nextDueAt > new Date() && await unpaidSuspension(service.id) && await cloudManaged(service.providerId)) {
      await queueServiceOperation(service.id, 'UNSUSPEND', { key: 'renew:' + order.id })
    }
    return { applied: false, repeated: true }
  }
  if (outcome.kind === 'refunded') {
    await notify(order.userId, service.id, `renew-refund:${order.id}`, {
      titleFa: 'تمدید انجام نشد و مبلغ برگشت',
      titleEn: 'Renewal could not be completed and was refunded',
      bodyFa: `«${service.label}»: ${outcome.reason}؛ مبلغ تمدید به کیف پول شما برگشت.`,
      bodyEn: `We couldn’t renew “${service.label}”. The renewal payment was refunded to your wallet.`,
    })
    return { applied: false, refunded: true }
  }

  const { nextDueAt, reopened, remote } = outcome
  const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', dateStyle: 'long' }).format(nextDueAt)
  const dateEn = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tehran', dateStyle: 'long' }).format(nextDueAt)
  await notify(order.userId, service.id, `renewed:${order.id}`, {
    titleFa: 'سرویس شما تمدید شد',
    titleEn: 'Your hosting service was renewed',
    bodyFa: `«${service.label}» تا ${date} تمدید شد.${reopened ? ' دسترسی دوباره باز شد.' : remote ? ' بازگشایی دسترسی در انتظار پاسخ میزبان است.' : ''}`,
    bodyEn: `“${service.label}” was renewed through ${dateEn}.${reopened ? ' Access has been restored.' : remote ? ' We’re waiting for the hosting provider to restore access.' : ''}`,
  })
  if (remote) await queueServiceOperation(service.id, 'UNSUSPEND', { key: 'renew:' + order.id })
  return { applied: true, nextDueAt, reopened }
}

/** Paid renewal orders that never got their job (a crash between payment and enqueue). */
export async function renewalOrdersWithoutDelivery(limit = 20) {
  const orders = await db.order.findMany({ where: { status: 'PAID', meta: { contains: '"kind":"hosting-renewal"' }, invoice: { status: 'PAID' } }, orderBy: { id: 'desc' }, take: 200, select: { id: true, invoice: { select: { id: true } } } })
  if (!orders.length) return []
  const ids = orders.map((order) => order.id)
  const [jobs, actions] = await Promise.all([
    db.fulfillmentJob.findMany({ where: { orderId: { in: ids }, kind: 'HOSTING_RENEW' }, select: { orderId: true } }),
    db.hostingAction.findMany({ where: { idempotencyKey: { in: ids.map((id) => `renew:order:${id}`) } }, select: { idempotencyKey: true } }),
  ])
  const covered = new Set([...jobs.map((job) => job.orderId), ...actions.map((action) => Number(String(action.idempotencyKey).split(':').pop()))])
  return orders.filter((order) => !covered.has(order.id)).slice(0, limit).map((order) => ({ orderId: order.id, invoiceId: order.invoice?.id ?? null }))
}

// ============ Customer ============

export async function setServiceAutoRenew(userId: number, serviceId: number, on: boolean) {
  return db.$transaction(async tx => {
    await lockRenewalService(tx, serviceId, userId)
    const service = await tx.hostingService.findFirst({ where: { id: serviceId, userId }, select: { status: true, cycle: true, autoRenew: true } })
    if (!service) throw new HostingRefusal('سرویس پیدا نشد', 404)
    if (on && (!['ACTIVE', 'SUSPENDED'].includes(service.status) || service.cycle === 'HOURLY')) throw new HostingRefusal('تمدید خودکار برای این سرویس نیست', 409)
    if (service.autoRenew === on) return { autoRenew: on }
    const changed = await tx.hostingService.updateMany({ where: { id: serviceId, userId, ...service }, data: { autoRenew: on } })
    if (changed.count !== 1) throw new HostingRefusal('وضعیت سرویس تغییر کرد. صفحه را تازه کنید.', 409)
    await tx.hostingAction.create({ data: { serviceId, actorId: userId, actor: 'CUSTOMER', kind: 'NOTE', detail: on ? 'تمدید خودکار از کیف پول روشن شد' : 'تمدید خودکار خاموش شد', finishedAt: new Date() } })
    return { autoRenew: on }
  })
}

// ============ Scheduled ============

async function renewFromWallet(service: { id: number; userId: number; nextDueAt: Date }) {
  if ((await findCurrentRenewalInvoices(service.userId, [service], new Date())).has(service.id)) return false
  const { executeCheckout } = await import('@/modules/checkout/server/checkout')
  const { getSettings } = await import('@/modules/settings/server')
  // One key per service and due date: a repeated run finds the same order instead of charging again.
  const term = service.nextDueAt.toISOString()
  const outcome = await executeCheckout({ userId: service.userId, hostingRenewServiceId: service.id, hostingRenewalDueAt: term,
    payWith: 'wallet', idempotencyKey: `hosting-renew-${service.id}-${service.nextDueAt.getTime()}`,
    siteUrl: (await getSettings()).siteUrl || process.env.NEXTAUTH_URL || '' }, { automaticRenewalTerm: term })
  if (outcome.ok) return outcome.data.paid === true
  if (outcome.code === 'HOSTING_RENEWAL_CHANGED' || outcome.code === 'AUTOMATIC_RENEWAL_CHANGED') return false
  await db.$transaction(async tx => {
    await lockRenewalService(tx, service.id, service.userId)
    const current = await tx.hostingService.findFirst({
      where: { id: service.id, userId: service.userId, nextDueAt: service.nextDueAt, autoRenew: true, status: { in: ['ACTIVE', 'SUSPENDED'] } },
      select: { label: true },
    })
    if (!current) return

    const dueAt = service.nextDueAt.toISOString()
    const insufficient = outcome.code === 'INSUFFICIENT_FUNDS'
    const notice = await createInboxEvent({
      userId: service.userId,
      kind: 'HOSTING',
      dedupeKey: `hosting:${service.id}:renew-failed:${dueAt}`,
      href: `/dashboard/services/${service.id}`,
      titleFa: 'تمدید خودکار انجام نشد',
      titleEn: 'Automatic hosting renewal failed',
      bodyFa: `«${current.label}»: ${insufficient ? renewalWalletReasonLabels.balance : renewalWalletReasonLabels.payment} کیف پول را شارژ کنید یا از صفحهٔ سرویس دستی تمدید کنید.`,
      bodyEn: `“${current.label}”: ${insufficient ? 'Your wallet balance was too low.' : 'The payment could not be completed.'} Top up your wallet or renew manually from the service page.`,
    }, tx)
    const idempotencyKey = walletRenewalFailureActionPrefix(service.id) + dueAt
    await tx.hostingAction.upsert({
      where: { idempotencyKey },
      create: {
        serviceId: service.id, actor: 'SYSTEM', kind: 'RENEW', status: 'FAILED', idempotencyKey,
        detail: walletRenewalFailureDetail,
        createdAt: notice.createdAt, finishedAt: notice.createdAt,
      },
      update: {},
    })
  })
  return false
}

async function applyUnpaidLifecycle(
  service: { id: number; userId: number; nextDueAt: Date },
  action: 'SUSPEND' | 'TERMINATE', now: Date, settings: LifecycleSettings, copy: NoticeCopy,
) {
  return db.$transaction(async tx => {
    await lockRenewalService(tx, service.id, service.userId)
    const current = await tx.hostingService.findFirst({
      where: { id: service.id, userId: service.userId, nextDueAt: service.nextDueAt },
      select: { cycle: true, status: true, suspendedAt: true, autoRenew: true, providerId: true },
    })
    if (!current || service.nextDueAt > now || await cloudManaged(current.providerId, tx)) return false
    const unpaid = current.status === 'SUSPENDED' && await unpaidSuspension(service.id, tx)
    const step = lifecycleStep({ ...current, nextDueAt: service.nextDueAt, unpaidSuspension: unpaid }, now, settings)
    if (step?.kind !== (action === 'SUSPEND' ? 'suspend' : 'terminate')) return false
    const stamp = service.nextDueAt.toISOString()
    if (await hasUnappliedPaidRenewal(tx, service.id, service.userId, stamp)) return false

    const claimed = await tx.hostingService.updateMany({
      where: { id: service.id, userId: service.userId, nextDueAt: service.nextDueAt, ...current },
      data: action === 'SUSPEND' ? { status: 'SUSPENDED', suspendedAt: now } : { status: 'TERMINATED', terminatedAt: now },
    })
    if (claimed.count !== 1) return false
    if (action === 'TERMINATE') await cancelWaitingServiceActions(tx, service.id, now)
    await tx.hostingAction.create({ data: {
      serviceId: service.id, actor: 'SYSTEM', kind: action, status: 'DONE',
      detail: action === 'SUSPEND' ? 'سررسید پرداخت نشد' : 'تمدید نشد', finishedAt: now,
    } })
    await createInboxEvent(hostingNotice(service.userId, service.id,
      (action === 'SUSPEND' ? 'suspended:' : 'terminated:') + stamp, copy), tx)
    return true
  })
}

/** Reminders, wallet renewals, suspension and termination. Hourly; every step repeats safely. */
export async function runHostingLifecycle(now = new Date()) {
  const counters = { checked: 0, reminded: 0, renewed: 0, suspended: 0, warned: 0, terminated: 0, failed: 0 }
  if (!await isModuleEnabled('hosting')) return counters
  await recoverCloudOperations()
  const settings = lifecycleSettings(await getModuleSettings('hosting').catch(() => ({} as Record<string, unknown>)))
  const horizon = new Date(now.getTime() + (Math.max(...settings.reminderDays, 1) + 1) * DAY)
  const rows = await db.hostingService.findMany({
    where: { cycle: { not: 'HOURLY' }, OR: [{ status: 'ACTIVE', nextDueAt: { lte: horizon } }, { status: 'SUSPENDED' }] },
    select: { id: true, userId: true, label: true, status: true, cycle: true, nextDueAt: true, suspendedAt: true, autoRenew: true },
    orderBy: { id: 'asc' }, take: 2000,
  })
  for (const row of rows) {
    counters.checked++
    try {
      if(row.status==='SUSPENDED'&&row.nextDueAt&&row.nextDueAt>now&&await unpaidSuspension(row.id)){
        const full=await db.hostingService.findUniqueOrThrow({where:{id:row.id}})
        if(await cloudManaged(full.providerId)){await queueServiceOperation(row.id,'UNSUSPEND',{key:'paid-until:'+row.nextDueAt.toISOString()});continue}
      }
      const step = lifecycleStep({ ...row, unpaidSuspension: row.status === 'SUSPENDED' ? await unpaidSuspension(row.id) : false }, now, settings)
      if (!step || !row.nextDueAt) continue
      const stamp = row.nextDueAt.toISOString()
      if (step.kind === 'remind') counters.reminded += await notify(row.userId, row.id, `due:${step.days}:${stamp}`, {
        titleFa: 'زمان تمدید سرویس نزدیک است',
        titleEn: 'Your hosting renewal is due soon',
        bodyFa: `${step.days.toLocaleString('fa-IR')} روز تا سررسید «${row.label}» مانده است.${row.autoRenew ? ' از کیف پول تمدید می‌شود؛ موجودی را بررسی کنید.' : ' از صفحهٔ سرویس تمدید کنید.'}`,
        bodyEn: `“${row.label}” is due for renewal in ${step.days.toLocaleString('en-GB')} ${step.days === 1 ? 'day' : 'days'}.${row.autoRenew ? ' Check your wallet balance for automatic renewal.' : ' Renew from the service page.'}`,
      })
      else if (step.kind === 'renew') { if (await renewFromWallet({ ...row, nextDueAt: row.nextDueAt })) counters.renewed++ }
      else if (step.kind === 'suspend') {
        const providerId=(await db.hostingService.findUniqueOrThrow({where:{id:row.id}})).providerId
        if(await cloudManaged(providerId)){await queueServiceOperation(row.id,'SUSPEND',{key:'due:'+stamp});continue}
        const applied = await applyUnpaidLifecycle({ ...row, nextDueAt: row.nextDueAt }, 'SUSPEND', now, settings, {
          titleFa: 'سرویس شما معلق شد',
          titleEn: 'Your hosting service has been suspended',
          bodyFa: `سررسید «${row.label}» گذشت و پرداخت نشد. با تمدید از صفحهٔ سرویس دوباره فعال می‌شود؛ پس از ${settings.terminateDays.toLocaleString('fa-IR')} روز حذف می‌شود.`,
          bodyEn: `“${row.label}” was suspended because the renewal payment was overdue. Renew from the service page to restore access. The service will be removed after ${settings.terminateDays.toLocaleString('en-GB')} ${settings.terminateDays === 1 ? 'day' : 'days'} without renewal.`,
        })
        if (applied) counters.suspended++
      } else if (step.kind === 'warn-terminate') counters.warned += await notify(row.userId, row.id, `terminate-warn:${stamp}`, {
        titleFa: 'سرویس معلق شما به‌زودی حذف می‌شود',
        titleEn: 'Your suspended hosting service will be removed soon',
        bodyFa: `«${row.label}» تا ${step.days.toLocaleString('fa-IR')} روز دیگر حذف می‌شود و اطلاعات آن برنمی‌گردد. برای نگه داشتن، تمدید کنید.`,
        bodyEn: `“${row.label}” and its data will be permanently deleted in ${step.days.toLocaleString('en-GB')} ${step.days === 1 ? 'day' : 'days'}. Renew to keep the service.`,
      })
      else if (step.kind === 'terminate') {
        const providerId=(await db.hostingService.findUniqueOrThrow({where:{id:row.id}})).providerId
        if(await cloudManaged(providerId)){await queueServiceOperation(row.id,'TERMINATE',{key:'terminate:'+stamp});continue}
        const applied = await applyUnpaidLifecycle({ ...row, nextDueAt: row.nextDueAt }, 'TERMINATE', now, settings, {
          titleFa: 'سرویس شما حذف شد',
          titleEn: 'Your hosting service has been removed',
          bodyFa: `«${row.label}» به‌دلیل تمدید نشدن حذف شد.`,
          bodyEn: `“${row.label}” was removed because it wasn’t renewed.`,
        })
        if (applied) counters.terminated++
      }
    } catch (error) {
      counters.failed++
      logEvent('error', 'hosting.lifecycle_failed', { serviceId: row.id, error: String(error) })
    }
  }
  return counters
}

