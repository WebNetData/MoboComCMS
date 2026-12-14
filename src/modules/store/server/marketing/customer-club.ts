import { prizeShelf } from './prizes'
import { tehranDay } from '@/shared/time/day'
import { randomInt } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { logEvent } from '@/platform/observability/logger'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { MarketingError, pointsFor, redeemValue, reversalPoints, tierFor, tomanOf, type LoyaltySettings } from '@/modules/store/domain/marketing'
import { getLoyaltySettings, notify, positive } from '@/modules/store/server/marketing/core'
import { cleanText } from '@/modules/store/server/marketing/gift-cards'
import { runStockAlerts } from '@/modules/store/server/marketing/back-in-stock'
import { runCartRecovery } from '@/modules/store/server/marketing/abandoned-carts'
import { minorToDecimal } from '@/shared/money'
import { storeAdjustmentPayment } from '@/modules/billing/server/store-adjustments'
import { deskId, deskPage, deskWindow } from '@/modules/store/domain/marketing-desk'

/** Counter composes the same points ledger/rules inside its financial transaction. */
export async function counterClub(tx: Prisma.TransactionClient, input: { userId: number; orderId: number; totalMinor: bigint; currency: string; redeem: number; key: string }, phase: 'REDEEM' | 'EARN') {
  const settings = await getLoyaltySettings()
  if (phase === 'REDEEM') {
    if (!input.redeem) return 0n
    if (!settings.enabled || input.currency !== 'IRT' || !settings.pointValueToman || input.redeem < settings.minRedeem) throw new MarketingError('تبدیل این تعداد امتیاز برای فروش تومانی فعال نیست')
    const changed=await tx.loyaltyAccount.updateMany({where:{userId:input.userId,balance:{gte:input.redeem}},data:{balance:{decrement:input.redeem}}})
    if(changed.count!==1)throw new MarketingError('امتیاز کافی ندارید',409)
    const creditMinor=redeemValue(settings,input.redeem)
    const entry=await tx.loyaltyEntry.create({data:{userId:input.userId,orderId:input.orderId,kind:'REDEEM',points:-input.redeem,note:'تبدیل امتیاز در صندوق به اعتبار کیف پول',idempotencyKey:`${input.key}:points`}})
    const credit=await moveWallet({userId:input.userId,amount:minorToDecimal(creditMinor,'IRT'),currency:'IRT',type:'LOYALTY',orderId:input.orderId,idempotencyKey:`loyalty:redeem:${entry.id}`},tx)
    if(!credit.ok)throw new MarketingError(credit.message||'تبدیل امتیاز انجام نشد',409)
    return creditMinor
  }
  if(!settings.enabled || !settings.since || new Date(settings.since)>new Date())return 0n
  const account=await tx.loyaltyAccount.findUnique({where:{userId:input.userId}})
  const points=pointsFor(settings,tomanOf(input.totalMinor,input.currency),tierFor(settings,account?.lifetime||0).tier.multiplier)
  if(await tx.loyaltyEntry.findUnique({where:{idempotencyKey:`order:${input.orderId}`}}))return 0n
  await tx.loyaltyEntry.create({data:{userId:input.userId,orderId:input.orderId,points,kind:'EARN_ORDER',note:`خرید حضوری #${input.orderId}`,idempotencyKey:`order:${input.orderId}`}})
  await tx.loyaltyAccount.upsert({where:{userId:input.userId},create:{userId:input.userId,balance:points,lifetime:points},update:{balance:{increment:points},lifetime:{increment:points}}})
  return BigInt(points)
}

/** Adds a ledger entry once per key and keeps the account totals in step. */
async function addPoints(userId: number, points: number, kind: string, key: string, note: string, orderId: number | null = null) {
  if (!points) return null
  try {
    return await db.$transaction(async (tx) => {
      const entry = await tx.loyaltyEntry.create({ data: { userId, points, kind, note: note.slice(0, 200), orderId, idempotencyKey: key } })
      const earned = points > 0 && (kind === 'EARN_ORDER' || kind === 'BONUS')
      await tx.loyaltyAccount.upsert({ where: { userId }, create: { userId, balance: points, lifetime: earned ? points : 0 }, update: { balance: { increment: points }, ...(earned ? { lifetime: { increment: points } } : kind === 'REVERSE_ORDER' ? { lifetime: { increment: points } } : {}) } })
      return entry
    })
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return null // already recorded
    throw error
  }
}

async function tierOf(settings: LoyaltySettings, userId: number) {
  const account = await db.loyaltyAccount.findUnique({ where: { userId } })
  return { account, ...tierFor(settings, account?.lifetime || 0) }
}

async function signupBonus(settings: LoyaltySettings, userId: number) {
  if (!settings.enabled || !settings.signupBonus || !settings.since) return
  const user = await db.user.findUnique({ where: { id: userId }, select: { createdAt: true } })
  if (user && user.createdAt >= new Date(settings.since)) await addPoints(userId, settings.signupBonus, 'BONUS', `signup:${userId}`, 'هدیهٔ عضویت در باشگاه')
}

/**
 * Points for every paid order since the club started (idempotent per order).
 * The recent orders are read in id pages, so orders that already have their
 * points never hide the ones that do not; one failing order does not stop the rest.
 */
export async function runLoyaltyAwards(now = new Date(), limit = 500) {
  const settings = await getLoyaltySettings()
  if (!settings.enabled || !settings.since) return { awarded: 0 }
  const where = { status: { in: ['PAID', 'COMPLETED'] }, createdAt: { gte: new Date(settings.since) }, updatedAt: { gte: new Date(now.getTime() - 3 * 86_400_000) } }
  let awarded = 0
  for (let after = 0, handled = 0; handled < limit;) {
    const orders = await db.order.findMany({ where: { ...where, id: { gt: after } }, select: { id: true, userId: true, totalMinor: true, currency: true, meta: true }, orderBy: { id: 'asc' }, take: 500 })
    if (!orders.length) break
    after = orders[orders.length - 1].id
    const done = new Set((await db.loyaltyEntry.findMany({ where: { orderId: { in: orders.map((order) => order.id) }, kind: 'EARN_ORDER' }, select: { orderId: true } })).map((row) => row.orderId))
    for (const order of orders) {
      if (order.userId === null) continue
      if (done.has(order.id)) continue
      if (handled++ >= limit) break
      try {
        if (await awardOrder(settings, { ...order, userId: order.userId })) awarded++
      } catch (error) {
        logEvent('warn', 'store.loyalty_award_failed', { orderId: order.id, error: String(error) })
      }
    }
  }
  return { awarded }
}

async function awardOrder(settings: LoyaltySettings, order: { id: number; userId: number; totalMinor: bigint; currency: string; meta: string | null }) {
  let shipping = 0n
  try { shipping = BigInt(JSON.parse(order.meta || '{}').shippingMinor || 0) } catch { shipping = 0n }
  const before = await tierOf(settings, order.userId)
  const points = pointsFor(settings, tomanOf(order.totalMinor - shipping, order.currency), before.tier.multiplier)
  const awarded = await db.$transaction(async tx => {
    if (/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL || '')) await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${order.id} FOR UPDATE`
    if (!await tx.order.count({ where: { id: order.id, status: { in: ['PAID', 'COMPLETED'] } } })) return 0
    const key = `order:${order.id}`
    if (await tx.loyaltyEntry.findUnique({ where: { idempotencyKey: key } })) return 0
    // Zero-point orders receive a ledger row so later batches skip them.
    await tx.loyaltyEntry.create({ data: { userId: order.userId, points, kind: 'EARN_ORDER', note: `خرید سفارش #${order.id}`, orderId: order.id, idempotencyKey: key } })
    if (!points) return 0
    await tx.loyaltyAccount.upsert({
      where: { userId: order.userId }, create: { userId: order.userId, balance: points, lifetime: points },
      update: { balance: { increment: points }, lifetime: { increment: points } },
    })
    const adjustments = await tx.payment.findMany({
      where: { ...storeAdjustmentPayment, orderId: order.id }, select: { amountMinor: true, eventKey: true }, orderBy: { id: 'asc' },
    })
    let remaining = points
    for (const payment of adjustments) {
      remaining -= await reverseStoreAdjustmentPoints(tx, order, -payment.amountMinor, payment.eventKey!, points)
    }
    return remaining
  })
  if (!awarded) return false
  await signupBonus(settings, order.userId)
  const after = await tierOf(settings, order.userId)
  const upgraded = after.tier.id !== before.tier.id
  await notify({
    userId: order.userId, kind: 'LOYALTY', dedupeKey: `loyalty:order:${order.id}`,
    titleFa: upgraded ? `تبریک! به سطح ${after.tier.name} باشگاه مشتریان رسیدید` : `${awarded.toLocaleString('fa-IR')} امتیاز باشگاه مشتریان گرفتید`,
    titleEn: upgraded ? `You reached ${after.tier.name}` : `You earned ${awarded} points`,
    bodyFa: `بابت سفارش #${order.id}. موجودی امتیاز: ${(after.account?.balance || 0).toLocaleString('fa-IR')}`, bodyEn: '', href: '/dashboard/club',
  })
  return true
}

/** Composed with the partial wallet refund under the canonical Order lock. */
export async function reverseStoreAdjustmentPoints(tx: Prisma.TransactionClient, order: { id: number; userId: number; totalMinor: bigint }, refundedMinor: bigint, key: string, knownEarned?: number) {
  const { id: orderId, userId, totalMinor } = order
  if (knownEarned === undefined) {
    await tx.loyaltyAccount.updateMany({ where: { userId }, data: { balance: { increment: 0 } } })
  }
  const idempotencyKey = `order:${orderId}:reverse:${key}`
  if (await tx.loyaltyEntry.findUnique({ where: { idempotencyKey } })) return 0
  const entries = await tx.loyaltyEntry.findMany({ where: { orderId }, select: { points: true, kind: true } })
  const earned = knownEarned ?? entries.filter(row => row.kind === 'EARN_ORDER').reduce((sum, row) => sum + row.points, 0)
  const reversed = -entries.filter(row => row.kind === 'REVERSE_ORDER').reduce((sum, row) => sum + row.points, 0)
  const points = Math.min(earned - reversed, reversalPoints(earned, refundedMinor, totalMinor))
  if (points <= 0) return 0
  await tx.loyaltyEntry.create({ data: { userId, points: -points, kind: 'REVERSE_ORDER', note: `اصلاح امتیاز سفارش #${orderId}`, orderId, idempotencyKey } })
  await tx.loyaltyAccount.update({ where: { userId }, data: { balance: { decrement: points }, lifetime: { decrement: points } } })
  return points
}

/** Takes back the points of a refunded part of an order (cancellation or return). */
export async function reverseOrderPoints(orderId: number, refundedMinor: bigint, key: string) {
  const order = await db.order.findUnique({ where: { id: orderId }, select: { userId: true, totalMinor: true } })
  if (!order || order.userId === null) return
  const buyerId = order.userId
  try {
    await db.$transaction(tx => reverseStoreAdjustmentPoints(tx, { id: orderId, userId: buyerId, totalMinor: order.totalMinor }, refundedMinor, key))
  } catch (error) {
    if ((error as { code?: string }).code !== 'P2002') throw error // this refund's reversal is already recorded
  }
}

export async function awardReviewBonus(userId: number, reviewId: number) {
  const settings = await getLoyaltySettings()
  if (settings.enabled && settings.reviewBonus) await addPoints(userId, settings.reviewBonus, 'BONUS', `review:${reviewId}`, 'امتیاز ثبت نظر')
}

// A daily visit is an opt-in bonus, not an automatic side effect of reading the club.
async function dailyVisit(userId:number, settings:LoyaltySettings) {
  if(!settings.enabled || !settings.dailyBonus) return null
  const key='visit:'+userId+':'+tehranDay()
  const [earned,claimed]=await Promise.all([
    db.loyaltyEntry.findFirst({where:{userId,kind:'EARN_ORDER',points:{gt:0},orderId:{not:null}},select:{id:true}}),
    db.loyaltyEntry.findUnique({where:{idempotencyKey:key},select:{id:true}}),
  ])
  return {key,eligible:!!earned,claimed:!!claimed,points:settings.dailyBonus}
}

export async function claimDailyVisit(userId:number) {
  const visit=await dailyVisit(userId,await getLoyaltySettings())
  if(!visit?.eligible) throw new MarketingError('پاداش امروز برای این حساب فعال نیست',403)
  if(visit.claimed) return {claimed:false,points:0}
  const entry=await addPoints(userId,visit.points,'BONUS',visit.key,'بازدید روزانهٔ باشگاه')
  return {claimed:!!entry,points:entry?.points??0}
}

export async function loyaltyOverview(userId: number) {
  const settings = await getLoyaltySettings()
  if (settings.enabled) await signupBonus(settings, userId)
  const { account, tier, next, toNext } = await tierOf(settings, userId)
  const history = await db.loyaltyEntry.findMany({ where: { userId, points: { not: 0 } }, orderBy: { id: 'desc' }, take: 40 })
  const balance = account?.balance || 0
  const visit=await dailyVisit(userId,settings)
  return {
    prizes:settings.enabled && settings.prizes?.length ? await prizeShelf(userId,settings.prizes) : [],
    daily:visit?{eligible:visit.eligible,claimed:visit.claimed,points:visit.points}:null,
    enabled: settings.enabled, balance, lifetime: account?.lifetime || 0, tier, next, toNext, tiers: settings.tiers,
    rules: { earnPoints: settings.earnPoints, earnStepToman: settings.earnStepToman, pointValueToman: settings.pointValueToman, minRedeem: settings.minRedeem, signupBonus: settings.signupBonus, reviewBonus: settings.reviewBonus },
    balanceValue: Number(redeemValue(settings, balance)),
    history: history.map((row) => ({ id: row.id, points: row.points, kind: row.kind, note: row.note, createdAt: row.createdAt })),
  }
}

/** Turns points into wallet credit. */
export async function redeemPoints(userId: number, pointsInput: unknown) {
  const settings = await getLoyaltySettings()
  if (!settings.enabled || !settings.pointValueToman) throw new MarketingError('تبدیل امتیاز در حال حاضر فعال نیست', 403)
  const points = Math.floor(Number(pointsInput))
  if (!Number.isSafeInteger(points) || points < settings.minRedeem) throw new MarketingError(`حداقل ${settings.minRedeem.toLocaleString('fa-IR')} امتیاز قابل تبدیل است`)
  const entry = await db.$transaction(async (tx) => {
    const taken = await tx.loyaltyAccount.updateMany({ where: { userId, balance: { gte: points } }, data: { balance: { decrement: points } } })
    if (!taken.count) throw new MarketingError('امتیاز کافی ندارید', 409)
    return tx.loyaltyEntry.create({ data: { userId, points: -points, kind: 'REDEEM', note: 'تبدیل به اعتبار کیف پول', idempotencyKey: `redeem:${userId}:${Date.now()}:${randomInt(1_000_000)}` } })
  })
  const toman = Number(redeemValue(settings, points))
  const credit = await moveWallet({ userId, amount: toman, currency: 'IRT', type: 'LOYALTY', description: `تبدیل ${points.toLocaleString('fa-IR')} امتیاز باشگاه`, idempotencyKey: `loyalty:redeem:${entry.id}` })
  if (!credit.ok) {
    await addPoints(userId, points, 'ADMIN', `redeem-undo:${entry.id}`, 'برگشت تبدیل ناموفق')
    throw new MarketingError('شارژ کیف پول انجام نشد؛ امتیاز برگشت داده شد', 500)
  }
  return { points, toman, balance: credit.balance }
}

/**
 * Finishes point redemptions that took the points but never reached the wallet (the process
 * stopped between the two). Looks at redemptions of the last week that are at least ten minutes
 * old, so a request still in flight is left to finish or undo itself. The wallet credit is keyed
 * by the ledger entry, so nothing is ever paid twice; a redemption that was undone is skipped.
 * When points no longer have a wallet value, they are given back instead.
 */
export async function recoverPointRedemptions(now = new Date()) {
  const settings = await getLoyaltySettings()
  const counters = { checked: 0, credited: 0, returned: 0, failed: 0 }
  const window = { gte: new Date(now.getTime() - 7 * 86_400_000), lte: new Date(now.getTime() - 10 * 60_000) }
  for (let after = 0, pages = 0; pages < 4; pages++) {
    const rows = await db.loyaltyEntry.findMany({ where: { kind: 'REDEEM', createdAt: window, id: { gt: after } }, orderBy: { id: 'asc' }, take: 500, select: { id: true, userId: true, points: true } })
    if (!rows.length) break
    after = rows[rows.length - 1].id
    const [paid, undone] = await Promise.all([
      db.walletTx.findMany({ where: { idempotencyKey: { in: rows.map((row) => `loyalty:redeem:${row.id}`) }, status: 'DONE' }, select: { idempotencyKey: true } }),
      db.loyaltyEntry.findMany({ where: { idempotencyKey: { in: rows.map((row) => `redeem-undo:${row.id}`) } }, select: { idempotencyKey: true } }),
    ])
    const settled = new Set([...paid.map((row) => String(row.idempotencyKey).replace('loyalty:redeem:', '')), ...undone.map((row) => row.idempotencyKey.replace('redeem-undo:', ''))])
    for (const row of rows) {
      if (settled.has(String(row.id)) || row.points >= 0) continue
      counters.checked++
      try {
        const points = -row.points
        const toman = Number(redeemValue(settings, points))
        if (toman > 0) {
          const credit = await moveWallet({ userId: row.userId, amount: toman, currency: 'IRT', type: 'LOYALTY', description: `تبدیل ${points.toLocaleString('fa-IR')} امتیاز باشگاه`, idempotencyKey: `loyalty:redeem:${row.id}` })
          if (!credit.ok) throw new Error(credit.message || 'wallet credit failed')
          counters.credited++
        } else if (await addPoints(row.userId, points, 'ADMIN', `redeem-undo:${row.id}`, 'برگشت تبدیل ناموفق')) counters.returned++
      } catch (error) {
        counters.failed++
        logEvent('error', 'store.point_redemption_recovery_failed', { entryId: row.id, error: String(error) })
      }
    }
    if (rows.length < 500) break
  }
  return counters
}

export async function adjustPoints(userIdInput: unknown, pointsInput: unknown, noteInput: unknown, adminId: number) {
  const userId = positive(userIdInput)
  const points = Math.round(Number(pointsInput))
  if (!userId || !Number.isSafeInteger(points) || !points || Math.abs(points) > 10_000_000) throw new MarketingError('کاربر یا مقدار امتیاز معتبر نیست')
  if (!await db.user.count({ where: { id: userId } })) throw new MarketingError('کاربر پیدا نشد', 404)
  await addPoints(userId, points, 'ADMIN', `admin:${adminId}:${Date.now()}:${randomInt(1_000_000)}`, cleanText(noteInput, 160) || 'تنظیم دستی مدیر')
  return (await db.loyaltyAccount.findUnique({ where: { userId } }))?.balance || 0
}

export async function adminLoyalty(filters?: URLSearchParams) {
  const settings = await getLoyaltySettings()
  const where: Prisma.LoyaltyEntryWhereInput = { points: { not: 0 } }
  const user = filters?.get('member')?.trim(), kind = filters?.get('kind') || '', direction = filters?.get('direction')
  if (user) where.userId = deskId(user)
  if (['EARN_ORDER', 'REVERSE_ORDER', 'REDEEM', 'PRIZE', 'ADMIN', 'BONUS'].includes(kind)) where.kind = kind
  if (direction === 'positive' || direction === 'negative') where.points = direction === 'positive' ? { gt: 0 } : { lt: 0 }
  const since = deskWindow(filters?.get('days'))
  if (since) where.createdAt = { gte: since }
  const [members, totals, top, ledger] = await Promise.all([
    db.loyaltyAccount.count(),
    db.loyaltyAccount.aggregate({ _sum: { balance: true, lifetime: true } }),
    db.loyaltyAccount.findMany({ orderBy: { lifetime: 'desc' }, take: 20 }),
    db.$transaction(async tx => {
      const total = filters ? await tx.loyaltyEntry.count({ where }) : 0
      const pages = Math.max(1, Math.ceil(total / 30)), page = Math.min(deskPage(filters?.get('page')), pages)
      const rows = await tx.loyaltyEntry.findMany({ where, orderBy: filters?.get('sort') === 'oldest' ? [{ createdAt: 'asc' }, { id: 'asc' }] : { id: 'desc' }, skip: (page - 1) * 30, take: 30,
        select: { id: true, userId: true, points: true, kind: true, note: true, createdAt: true } })
      return { rows, page, pages, total }
    }, { isolationLevel: 'RepeatableRead' }),
  ])
  const recent = ledger.rows
  const users = await db.user.findMany({ where: { id: { in: [...new Set([...top.map((row) => row.userId), ...recent.map((row) => row.userId)])] } }, select: { id: true, name: true, email: true } })
  const name = (id: number) => { const user = users.find((row) => row.id === id); return user ? user.name || user.email : `#${id}` }
  const tierCounts = settings.tiers.map((tier, index) => ({ ...tier, count: 0, next: settings.tiers[index + 1]?.minLifetime ?? null }))
  for (const tier of tierCounts) tier.count = await db.loyaltyAccount.count({ where: { lifetime: { gte: tier.minLifetime, ...(tier.next !== null ? { lt: tier.next } : {}) } } })
  return {
    settings, members, outstanding: totals._sum.balance || 0, lifetime: totals._sum.lifetime || 0, outstandingValue: Number(redeemValue(settings, totals._sum.balance || 0)),
    tiers: tierCounts,
    ...(filters && { ledger: { page: ledger.page, pages: ledger.pages, total: ledger.total } }),
    top: top.map((row) => ({ userId: row.userId, name: name(row.userId), balance: row.balance, lifetime: row.lifetime, tier: tierFor(settings, row.lifetime).tier.name })),
    recent: recent.map((row) => ({ id: row.id, userId: row.userId, name: name(row.userId), points: row.points, kind: row.kind, note: row.note, createdAt: row.createdAt })),
  }
}

/** Every minute from the job scheduler. */
export async function runMarketingJobs() {
  const results = await Promise.allSettled([runStockAlerts(), runCartRecovery(), runLoyaltyAwards(), recoverPointRedemptions()])
  for (const result of results) if (result.status === 'rejected') logEvent('error', 'store.marketing_job_failed', { error: String(result.reason) })
  return results.map((result) => (result.status === 'fulfilled' ? result.value : null))
}
