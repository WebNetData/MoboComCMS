import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { consumeInventoryReservation, ensureInventoryReservation } from '@/modules/catalog/server/inventory'
import { provisionFromOrder } from '@/modules/subscriptions/server/provision'
import { getPanelAdapter } from '@/modules/providers/server/panels'
import { notifySubscriptionReady } from '@/modules/notifications/server/telegram'
import { emitExtensionEvent } from '@/extensions/server/runtime'
import { serverPlugins } from '@/extensions/generated/server-registry'
import { isExtensionEnabled } from '@/extensions/server/state'
import { enqueueExtensionJob, extensionStorage } from '@/extensions/sdk/server'
import { logEvent } from '@/platform/observability/logger'
import { applyPaidRenewal } from '@/modules/subscriptions/server/renewal'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { legacyNumber, toMinor } from '@/shared/money'
import { fulfillMembershipOrder, grantGiftForOrder } from '@/modules/membership/server/membership'
import { recordStoreSale } from '@/modules/store/server/orders'
import { fulfillContentOrder } from '@/modules/paywall/server/paywall'

export type FulfillmentKind = 'PROVISION_SUBSCRIPTION' | 'RENEW_SUBSCRIPTION' | 'DELIVER_PRODUCT' | 'RESELLER_PROVISION' | 'TRIAL_PROVISION' | 'EXTENSION_JOB' | 'FORM_PAID' | 'GRANT_MEMBERSHIP' | 'GRANT_CONTENT' | 'HOSTING_PROVISION' | 'HOSTING_RENEW' | 'HOSTING_ADDON' | 'DOMAIN_ORDER' | 'DOMAIN_RENEW'

type JobPayload = Record<string, unknown>
export class FulfillmentAdmissionError extends Error {}

export async function enqueueOrderFulfillment(input: {
  orderId: number
  invoiceId?: number | null
  planId?: number | null
  productId?: number | null
  productHoldMinutes?: number
}, transaction?: Prisma.TransactionClient) {
  const reader = transaction || db
  if (input.productId) {
    const reserved = await ensureInventoryReservation({ orderId: input.orderId, holdMinutes: input.productHoldMinutes ?? 60 }, transaction)
    if (!reserved.ok) throw new FulfillmentAdmissionError(reserved.message || 'out of stock')
    return enqueueFulfillment({
      kind: 'DELIVER_PRODUCT',
      dedupeKey: `DELIVER_PRODUCT:order:${input.orderId}`,
      orderId: input.orderId,
      invoiceId: input.invoiceId ?? null,
    }, transaction)
  }
  if (input.planId) {
    const order = await reader.order.findUnique({ where: { id: input.orderId }, select: { meta: true } })
    let renewal: Record<string, unknown> = {}
    try { renewal = JSON.parse(order?.meta || '{}') } catch {}
    if (renewal.kind === 'renewal' && Number(renewal.subscriptionId)) {
      return enqueueFulfillment({ kind: 'RENEW_SUBSCRIPTION', dedupeKey: `RENEW_SUBSCRIPTION:order:${input.orderId}`, orderId: input.orderId, invoiceId: input.invoiceId, subscriptionId: Number(renewal.subscriptionId), payload: renewal }, transaction)
    }
    // A reseller's sale is an account for the reseller's customer, with the allowance the reseller chose.
    // Queued as an ordinary order it would be provisioned for the reseller's own user at the plan's defaults.
    if (renewal.kind === 'reseller') {
      const customerUserId = Number(renewal.customerUserId), resellerId = Number(renewal.resellerId)
      if (!customerUserId || !resellerId) throw new Error('reseller order has no customer or reseller')
      return enqueueFulfillment({
        kind: 'RESELLER_PROVISION', dedupeKey: `RESELLER_PROVISION:order:${input.orderId}`, orderId: input.orderId, invoiceId: input.invoiceId ?? null,
        payload: { customerUserId, resellerId, planId: input.planId, username: String(renewal.username || ''), trafficGB: Number(renewal.trafficGB), days: Number(renewal.days), deviceLimit: Number(renewal.deviceLimit) },
      }, transaction)
    }
    return enqueueFulfillment({
      kind: 'PROVISION_SUBSCRIPTION',
      dedupeKey: `PROVISION_SUBSCRIPTION:order:${input.orderId}`,
      orderId: input.orderId,
      invoiceId: input.invoiceId ?? null,
    }, transaction)
  }
  // VIP membership orders carry neither a plan nor a product.
  const order = await reader.order.findUnique({ where: { id: input.orderId }, select: { meta: true } })
  let meta: Record<string, unknown> = {}
  try { meta = JSON.parse(order?.meta || '{}') } catch {}
  if (meta.kind === 'membership') {
    return enqueueFulfillment({ kind: 'GRANT_MEMBERSHIP', dedupeKey: `GRANT_MEMBERSHIP:order:${input.orderId}`, orderId: input.orderId, invoiceId: input.invoiceId ?? null }, transaction)
  }
  if (meta.kind === 'form') {
    return enqueueFulfillment({ kind: 'FORM_PAID', dedupeKey: `FORM_PAID:order:${input.orderId}`, orderId: input.orderId, invoiceId: input.invoiceId ?? null }, transaction)
  }
  if (meta.kind === 'domain') {
    return enqueueFulfillment({ kind: 'DOMAIN_ORDER', dedupeKey: `DOMAIN_ORDER:order:${input.orderId}`, orderId: input.orderId, invoiceId: input.invoiceId ?? null }, transaction)
  }
  if (meta.kind === 'domain-renewal') {
    return enqueueFulfillment({ kind: 'DOMAIN_RENEW', dedupeKey: `DOMAIN_RENEW:order:${input.orderId}`, orderId: input.orderId, invoiceId: input.invoiceId ?? null }, transaction)
  }
  if (meta.kind === 'hosting-addon') {
    return enqueueFulfillment({ kind: 'HOSTING_ADDON', dedupeKey: `HOSTING_ADDON:order:${input.orderId}`, orderId: input.orderId, invoiceId: input.invoiceId ?? null }, transaction)
  }
  if (meta.kind === 'hosting-renewal') {
    return enqueueFulfillment({ kind: 'HOSTING_RENEW', dedupeKey: `HOSTING_RENEW:order:${input.orderId}`, orderId: input.orderId, invoiceId: input.invoiceId ?? null }, transaction)
  }
  if (meta.kind === 'hosting') {
    return enqueueFulfillment({ kind: 'HOSTING_PROVISION', dedupeKey: `HOSTING_PROVISION:order:${input.orderId}`, orderId: input.orderId, invoiceId: input.invoiceId ?? null }, transaction)
  }
  if (meta.kind === 'content') {
    return enqueueFulfillment({ kind: 'GRANT_CONTENT', dedupeKey: `GRANT_CONTENT:order:${input.orderId}`, orderId: input.orderId, invoiceId: input.invoiceId ?? null }, transaction)
  }
  return null
}

export async function enqueueFulfillment(input: {
  kind: FulfillmentKind
  dedupeKey: string
  payload?: JobPayload
  orderId?: number | null
  invoiceId?: number | null
  subscriptionId?: number | null
}, client: Pick<Prisma.TransactionClient, 'fulfillmentJob'> = db) {
  return client.fulfillmentJob.upsert({
    where: { dedupeKey: input.dedupeKey },
    create: {
      kind: input.kind,
      dedupeKey: input.dedupeKey,
      payload: JSON.stringify(input.payload || {}),
      orderId: input.orderId ?? null,
      invoiceId: input.invoiceId ?? null,
      subscriptionId: input.subscriptionId ?? null,
    },
    update: {},
  })
}

function retryDelayMs(attempts: number) {
  return Math.min(60 * 60_000, 15_000 * 2 ** Math.min(8, Math.max(0, attempts - 1)))
}

async function handle(job: { id: number; kind: string; orderId: number | null; subscriptionId: number | null; payload: string }) {
  let payload: JobPayload = {}
  try { payload = JSON.parse(job.payload || '{}') } catch {}

  if (job.kind === 'EXTENSION_JOB') {
    const pluginId = String(payload.pluginId || '')
    const jobName = String(payload.jobName || '')
    const jobPayload = payload.payload && typeof payload.payload === 'object' && !Array.isArray(payload.payload) ? payload.payload as Record<string, unknown> : {}
    const plugin = serverPlugins[pluginId]
    const handler = plugin?.jobs?.[jobName]
    if (!plugin || !handler || !(await isExtensionEnabled(pluginId))) throw new Error('extension job handler unavailable')
    await handler(jobPayload, { pluginId, storage: extensionStorage(pluginId), enqueueJob: (nextName, nextPayload, dedupeKey) => enqueueExtensionJob(pluginId, nextName, nextPayload, dedupeKey) })
    return
  }

  if (job.kind === 'DELIVER_PRODUCT') {
    if (!job.orderId) throw new Error('product delivery job has no orderId')
    const order = await db.order.findUnique({ where: { id: job.orderId }, select: { status: true, meta: true } })
    // Refunded or cancelled while this job waited for a retry: there is nothing left to deliver.
    if (order && ['REFUNDED', 'CANCELLED'].includes(order.status)) return
    const result = await consumeInventoryReservation(job.orderId)
    if (!result.ok) throw new Error(result.message || 'inventory delivery failed')
    let meta: Record<string, unknown> = {}
    try { meta = JSON.parse(order?.meta || '{}') } catch {}
    const delivery = (meta.delivery && typeof meta.delivery === 'object' ? meta.delivery : {}) as { date?: unknown; slot?: { label?: unknown } }
    await db.productDelivery.upsert({ where: { orderId: job.orderId }, create: {
      orderId: job.orderId,
      address: meta.shippingAddress ? JSON.stringify(meta.shippingAddress) : '',
      scheduledDate: typeof delivery.date === 'string' ? delivery.date : '',
      scheduledSlot: typeof delivery.slot?.label === 'string' ? delivery.slot.label : '',
    }, update: {} })
    await import('@/modules/store/server/express-service').then(m => m.assignReservedExpressOrder(job.orderId!))
    await recordStoreSale(job.orderId).catch((error) => logEvent('error', 'store.sale_record_failed', { orderId: job.orderId, error }))
    // Marketplace: seller share and commission of each seller line.
    await import('@/modules/marketplace/server/marketplace').then((m) => m.recordMarketplaceSale(job.orderId!)).catch((error) => logEvent('error', 'marketplace.sale_record_failed', { orderId: job.orderId, error }))
    await grantGiftForOrder(job.orderId).catch((error) => logEvent('error', 'membership.gift_failed', { orderId: job.orderId, error }))
    // Products with their own code pool deliver themselves. A failure here fails the job, so it is tried again:
    // every step above is safe to repeat and a code is given to a line once.
    await import('@/modules/store/server/digital-codes').then((m) => m.deliverDigitalCodes(job.orderId!))
    await import('@/modules/store/server/product-files').then(m => m.deliverProductFiles(job.orderId!))
    return
  }

  if (job.kind === 'GRANT_MEMBERSHIP') {
    if (!job.orderId) throw new Error('membership job has no orderId')
    await fulfillMembershipOrder(job.orderId)
    return
  }

  if (job.kind === 'FORM_PAID') {
    if (!job.orderId) throw new Error('form job has no orderId')
    await (await import('@/modules/forms/server/paid')).fulfillFormOrder(job.orderId)
    return
  }

  if (job.kind === 'DOMAIN_ORDER' || job.kind === 'DOMAIN_RENEW') {
    if (!job.orderId) throw new Error('domain job has no orderId')
    const domains = await import('@/modules/hosting/server/domains')
    if (job.kind === 'DOMAIN_ORDER') await domains.fulfillDomainOrder(job.orderId)
    else await domains.applyDomainRenewal(job.orderId)
    return
  }

  if (job.kind === 'HOSTING_ADDON') {
    if (!job.orderId) throw new Error('hosting add-on job has no orderId')
    await (await import('@/modules/hosting/server/addons')).applyHostingAddon(job.orderId)
    return
  }

  if (job.kind === 'HOSTING_RENEW') {
    if (!job.orderId) throw new Error('hosting renewal job has no orderId')
    await (await import('@/modules/hosting/server/renewal')).applyHostingRenewal(job.orderId)
    return
  }

  if (job.kind === 'HOSTING_PROVISION') {
    // An hourly service has no order: its job names the service.
    if (Number(payload.serviceId)) { await (await import('@/modules/hosting/server/services')).provisionService(Number(payload.serviceId)); return }
    if (!job.orderId) throw new Error('hosting job has no orderId')
    await (await import('@/modules/hosting/server/services')).fulfillHostingOrder(job.orderId)
    return
  }

  if (job.kind === 'GRANT_CONTENT') {
    if (!job.orderId) throw new Error('content job has no orderId')
    await fulfillContentOrder(job.orderId)
    return
  }

  if (job.kind === 'PROVISION_SUBSCRIPTION') {
    if (!job.orderId) throw new Error('provision job has no orderId')
    const order = await db.order.findUnique({ where: { id: job.orderId } })
    if (!order?.planId || order.userId === null) throw new Error('order/plan/buyer not found')
    const existing = await db.subscription.findFirst({ where: { orderId: order.id } })
    if (existing && existing.status === 'ACTIVE' && existing.username !== 'pending') return
    const result = await provisionFromOrder({ orderId: order.id, userId: order.userId, planId: order.planId })
    if (!result.ok) throw new Error(result.message || 'provisioning failed')
    await grantGiftForOrder(order.id).catch((error) => logEvent('error', 'membership.gift_failed', { orderId: order.id, error }))
    return
  }

  if (job.kind === 'RESELLER_PROVISION') {
    if (!job.orderId) throw new Error('reseller provision job has no orderId')
    const order = await db.order.findUnique({ where: { id: job.orderId } })
    const customerUserId = Number(payload.customerUserId)
    const resellerId = Number(payload.resellerId)
    const planId = Number(payload.planId || order?.planId)
    if (!order || !customerUserId || !resellerId || !planId) throw new Error('reseller provision payload is incomplete')
    const existing = await db.subscription.findFirst({ where: { orderId: order.id } })
    if (existing && existing.status === 'ACTIVE' && existing.username !== 'pending') {
      const { deliverResellerSale } = await import('@/modules/reseller/server/sale-delivery')
      await deliverResellerSale(order.id).catch(() => {})
      return
    }
    const { provisionSubscription } = await import('@/modules/subscriptions/server/provision')
    const result = await provisionSubscription({
      userId: customerUserId,
      planId,
      orderId: order.id,
      username: typeof payload.username === 'string' ? payload.username : undefined,
      resellerId,
      trafficGB: Number(payload.trafficGB),
      days: Number(payload.days),
      deviceLimit: Number(payload.deviceLimit),
    })
    if (!result.ok || !result.subscriptionId) throw new Error(result.message || 'reseller provisioning failed')
    await notifySubscriptionReady(result.subscriptionId).catch(() => {})
    const { deliverResellerSale } = await import('@/modules/reseller/server/sale-delivery')
    await deliverResellerSale(order.id).catch(() => {})
    return
  }

  if (job.kind === 'TRIAL_PROVISION') {
    if (!job.orderId) throw new Error('trial job has no orderId')
    const claim = await db.trialClaim.findUnique({ where: { orderId: job.orderId } })
    const order = await db.order.findUnique({ where: { id: job.orderId } })
    if (!claim || !order?.planId || order.userId !== claim.userId || order.status !== 'PAID') throw new Error('trial claim is invalid')
    let terms: { trafficGB?: number; days?: number; deviceLimit?: number } = {}
    try { terms = JSON.parse(order.meta || '{}') } catch {}
    const { provisionSubscription } = await import('@/modules/subscriptions/server/provision')
    const result = await provisionSubscription({ userId: claim.userId, planId: order.planId, orderId: order.id, trafficGB: Number(terms.trafficGB), days: Number(terms.days), deviceLimit: Number(terms.deviceLimit) })
    if (!result.ok || !result.subscriptionId) throw new Error(result.message || 'trial provisioning failed')
    await db.trialClaim.update({ where: { id: claim.id }, data: { status: 'ACTIVE', subscriptionId: result.subscriptionId } })
    return
  }

  if (job.kind === 'RENEW_SUBSCRIPTION') {
    const subId = await applyPaidRenewal(job)
    await notifySubscriptionReady(subId, 'renewed').catch(() => {})
    return
  }

  throw new Error(`unknown fulfillment kind: ${job.kind}`)
}

/** Claim a job with a lease so crashed workers become retryable. */
export async function processFulfillmentJob(jobId: number) {
  const leaseCutoff = new Date(Date.now() - 5 * 60_000)
  const claim = await db.fulfillmentJob.updateMany({
    where: {
      id: jobId,
      OR: [
        { status: { in: ['PENDING', 'FAILED'] }, availableAt: { lte: new Date() } },
        { status: 'PROCESSING', lockedAt: { lt: leaseCutoff } },
      ],
    },
    data: { status: 'PROCESSING', lockedAt: new Date(), attempts: { increment: 1 }, lastError: '' },
  })
  if (claim.count !== 1) return { ok: true as const, skipped: true }

  const job = await db.fulfillmentJob.findUnique({ where: { id: jobId } })
  if (!job) return { ok: false as const, message: 'job disappeared' }
  try {
    await handle(job)
    await db.fulfillmentJob.update({ where: { id: job.id }, data: { status: 'DONE', completedAt: new Date(), lockedAt: null, lastError: '' } })
    logEvent('info', 'fulfillment.completed', { jobId: job.id, kind: job.kind, orderId: job.orderId, invoiceId: job.invoiceId, subscriptionId: job.subscriptionId, attempts: job.attempts })
    await emitExtensionEvent('fulfillment.completed', { jobId: job.id, kind: job.kind, orderId: job.orderId, invoiceId: job.invoiceId, subscriptionId: job.subscriptionId })
    return { ok: true as const }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await db.fulfillmentJob.update({
      where: { id: job.id },
      data: { status: 'FAILED', lockedAt: null, lastError: message.slice(0, 2000), availableAt: new Date(Date.now() + retryDelayMs(job.attempts)) },
    })
    if (job.invoiceId) {
      const invoice = await db.invoice.findUnique({ where: { id: job.invoiceId }, select: { number: true, userId: true, status: true } }).catch(() => null)
      if (invoice?.status === 'PAID' && invoice.userId !== null) await createInboxEvent({
        userId: invoice.userId, kind: 'DELIVERY_DELAYED', dedupeKey: `fulfillment:${job.id}:delayed`,
        titleEn: 'Service activation delayed', titleFa: 'فعال‌سازی سرویس با تأخیر روبه‌رو شد',
        bodyEn: `Payment for invoice ${invoice.number} is confirmed. We are retrying delivery.`,
        bodyFa: `پرداخت فاکتور ${invoice.number} تأیید شده است. تحویل سرویس دوباره تلاش می‌شود.`,
        href: `/invoice/${encodeURIComponent(invoice.number)}`,
      }).catch(() => {})
    }
    logEvent('error', 'fulfillment.failed', { jobId: job.id, kind: job.kind, orderId: job.orderId, invoiceId: job.invoiceId, subscriptionId: job.subscriptionId, attempts: job.attempts, error })
    return { ok: false as const, message }
  }
}

export async function processFulfillmentBatch(limit = 20) {
  const cutoff = new Date(Date.now() - 5 * 60_000)
  const jobs = await db.fulfillmentJob.findMany({
    where: {
      OR: [
        { status: { in: ['PENDING', 'FAILED'] }, availableAt: { lte: new Date() } },
        { status: 'PROCESSING', lockedAt: { lt: cutoff } },
      ],
    },
    orderBy: [{ availableAt: 'asc' }, { id: 'asc' }],
    take: Math.max(1, Math.min(100, limit)),
  })
  let done = 0
  let failed = 0
  for (const job of jobs) {
    const result = await processFulfillmentJob(job.id)
    if (result.ok) done++
    else failed++
  }
  return { checked: jobs.length, done, failed }
}

/** Heal the gap if a webhook committed payment but crashed before enqueueing delivery. */
export async function recoverMissingPaidFulfillment(limit = 20) {
  const room = Math.max(1, Math.min(limit, 100))
  let checked = 0
  let enqueued = 0
  let failed = 0
  // Paid invoices are read newest first in pages, not as one fixed window: on a busy site more than
  // one page of newer, already fulfilled invoices must not hide a paid order that still has no job.
  for (let before = 0, pages = 0; pages < 6 && enqueued + failed < room; pages++) {
    const paid = await db.invoice.findMany({
      where: { status: 'PAID', orderId: { not: null }, OR: [{ planId: { not: null } }, { productId: { not: null } }], ...(before ? { id: { lt: before } } : {}) },
      orderBy: { id: 'desc' }, take: 500,
      select: { id: true, orderId: true, planId: true, productId: true },
    })
    if (!paid.length) break
    before = paid[paid.length - 1].id
    checked += paid.length
    const orderIds = paid.map(invoice => invoice.orderId).filter((id): id is number => id !== null)
    const [jobs, subscriptions] = await Promise.all([
      db.fulfillmentJob.findMany({ where: { orderId: { in: orderIds } }, select: { orderId: true } }),
      db.subscription.findMany({ where: { orderId: { in: orderIds }, status: 'ACTIVE', username: { not: 'pending' } }, select: { orderId: true } }),
    ])
    const covered = new Set([...jobs.map(job => job.orderId), ...subscriptions.map(sub => sub.orderId)])
    for (const invoice of paid) {
      if (enqueued + failed >= room) break
      if (!invoice.orderId || covered.has(invoice.orderId)) continue
      try {
        await enqueueOrderFulfillment({ orderId: invoice.orderId, invoiceId: invoice.id, planId: invoice.planId, productId: invoice.productId })
        covered.add(invoice.orderId)
        enqueued++
      } catch (error) {
        failed++
        logEvent('error', 'fulfillment.recovery_failed', { invoiceId: invoice.id, orderId: invoice.orderId, error })
      }
    }
    if (paid.length < 500) break
  }
  return { checked, enqueued, failed }
}

/**
 * Paid hosting orders carry neither a plan nor a product, so the recovery above does not see them. While the module
 * is on, one without a delivery job or service gets its job here.
 */
export async function recoverHostingOrders(limit = 20) {
  if (!await isExtensionEnabled('hosting')) return { checked: 0, enqueued: 0, failed: 0 }
  const missing = [...await (await import('@/modules/hosting/server/services')).hostingOrdersWithoutDelivery(limit), ...await (await import('@/modules/hosting/server/renewal')).renewalOrdersWithoutDelivery(limit), ...await (await import('@/modules/hosting/server/addons')).addonOrdersWithoutDelivery(limit), ...await (await import('@/modules/hosting/server/domains')).domainOrdersWithoutDelivery(limit)]
  let enqueued = 0, failed = 0
  for (const order of missing) {
    try { await enqueueOrderFulfillment({ orderId: order.orderId, invoiceId: order.invoiceId }); enqueued++ }
    catch (error) { failed++; logEvent('error', 'fulfillment.hosting_recovery_failed', { orderId: order.orderId, error }) }
  }
  return { checked: missing.length, enqueued, failed }
}

/** A paid top-up must not remain uncredited after a callback interruption. */
export async function recoverPaidWalletTopups(limit = 20) {
  const invoices = await db.invoice.findMany({ where: { status: 'PAID', kind: 'WALLET_TOPUP' }, orderBy: { id: 'desc' }, take: 500, select: { id: true, number: true, userId: true, total: true, totalMinor: true, currency: true } })
  const ledger = await db.walletTx.findMany({ where: { invoiceId: { in: invoices.map(invoice => invoice.id) }, type: 'TOPUP' }, select: { id: true, invoiceId: true, status: true } })
  const byInvoice = new Map<number | null, typeof ledger[number]>()
  for (const tx of ledger) if (tx.status === 'DONE' || !byInvoice.has(tx.invoiceId)) byInvoice.set(tx.invoiceId, tx)
  let credited = 0
  let failed = 0
  for (const invoice of invoices) {
    if (invoice.userId === null) continue
    if (credited + failed >= Math.max(1, Math.min(limit, 100))) break
    const pending = byInvoice.get(invoice.id)
    if (pending?.status === 'DONE') continue
    try {
      const result = await moveWallet({
        userId: invoice.userId, amount: legacyNumber(invoice.totalMinor || toMinor(invoice.total, invoice.currency), invoice.currency), currency: invoice.currency,
        type: 'TOPUP', description: `Wallet top-up ${invoice.number}`, invoiceId: invoice.id,
        txId: pending?.status === 'PENDING' ? pending.id : null,
        idempotencyKey: pending?.status === 'PENDING' ? undefined : `wallet-topup-invoice:${invoice.id}`,
      })
      if (!result.ok) throw new Error(result.message || 'top-up credit failed')
      credited++
    } catch (error) { failed++; logEvent('error', 'wallet.topup_recovery_failed', { invoiceId: invoice.id, error }) }
  }
  return { checked: invoices.length, credited, failed }
}
