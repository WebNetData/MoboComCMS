import type { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { auditAdmin, auditAdminStrict } from '@/platform/audit/server'
import { clientIp, rateLimitStrict } from '@/platform/http/rate-limit'
import { isModuleEnabled, moduleGuard } from '@/extensions/server/modules'
import { requirePerm, requireUser } from '@/modules/identity/server/access'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { MarketingError } from '@/modules/store/domain/marketing'
import { memberClubCoupons } from '@/modules/promotions/server/club-coupons'
import { readClubMedals } from '@/modules/store/server/marketing/medals'
import { checkoutClubRewards } from '@/modules/store/server/marketing/prizes'
import { readClubLeaderboard, setClubLeaderboardConsent } from '@/modules/store/server/marketing/leaderboard'
import { claimClubMission, getMissionSettings, saveMissionSettings } from '@/modules/store/server/marketing/missions'
import {
  claimPrize, claimDailyVisit, adjustPoints, adminCartRecovery, adminGiftCards, adminLoyalty, adminStockAlerts, issueGiftCards, loyaltyOverview, myGiftCards, purchaseGiftCard,
  redeemGiftCard, redeemPoints, revealGiftCard, runMarketingJobs, saveGiftSettings, saveLoyaltySettings, saveRecoverySettings, setGiftCardStatus,
  stockAlertStatus, subscribeStockAlert, unsubscribeStockAlert,
} from '@/modules/store/server/marketing'

function failure(error: unknown) {
  if (error instanceof MarketingError) return err(error.message, error.status, { code: error.code })
  console.error('[store-marketing]', error)
  return err('خطای داخلی؛ دوباره تلاش کنید', 500)
}

async function customer(req: NextRequest) {
  const off = await moduleGuard('store')
  if (off) return { response: off }
  const user = await requireUser(req)
  if (!user) return { response: err('ابتدا وارد حساب خود شوید', 401, { code: 'NEED_LOGIN' }) }
  return { user }
}

// ------------------------------------------------------------------ back in stock

/** GET/POST/DELETE /api/store/stock-alerts?productId=&variantId= */
export async function GET_stockAlert(req: NextRequest) {
  const who = await customer(req)
  if ('response' in who) return who.response
  const q = req.nextUrl.searchParams
  return ok(await stockAlertStatus(who.user.id, q.get('productId'), q.get('variantId')))
}
export async function POST_stockAlert(req: NextRequest) {
  const who = await customer(req)
  if ('response' in who) return who.response
  const body = (await req.json().catch(() => null)) || {}
  try { return ok(await subscribeStockAlert(who.user.id, body.productId, body.variantId)) } catch (error) { return failure(error) }
}
export async function DELETE_stockAlert(req: NextRequest) {
  const who = await customer(req)
  if ('response' in who) return who.response
  const q = req.nextUrl.searchParams
  return ok(await unsubscribeStockAlert(who.user.id, q.get('productId'), q.get('variantId')))
}

// ------------------------------------------------------------------ gift cards

/** GET /api/store/gift-cards — my purchased and redeemed cards. */
export async function GET_giftCards(req: NextRequest) {
  const who = await customer(req)
  if ('response' in who) return who.response
  return ok(await myGiftCards(who.user.id))
}

/** POST /api/store/gift-cards {op:'redeem', code} | {op:'buy', toman, recipientName?, recipientEmail?, message?, idempotencyKey} */
export async function POST_giftCards(req: NextRequest) {
  const who = await customer(req)
  if ('response' in who) return who.response
  const body = (await req.json().catch(() => null)) || {}
  try {
    if (body.op === 'redeem') {
      // Codes are 80-bit random, but guessing is still throttled per account and IP.
      const limit = await rateLimitStrict(`gift-redeem:${who.user.id}`, 8, 10 * 60_000)
      const ipLimit = await rateLimitStrict(`gift-redeem-ip:${clientIp(req.headers)}`, 20, 10 * 60_000)
      if (!limit.ok || !ipLimit.ok) return err('تلاش‌های زیادی انجام شد؛ چند دقیقهٔ دیگر دوباره امتحان کنید', 429)
      return ok(await redeemGiftCard(who.user.id, body.code))
    }
    if (body.op === 'buy') return ok(await purchaseGiftCard(who.user.id, body))
    return err('عملیات نامعتبر است')
  } catch (error) { return failure(error) }
}

// ------------------------------------------------------------------ customer club

function privateClubResponse(response: Response) {
  response.headers.set('cache-control', 'private, no-store')
  return response
}

async function getPrivateClubView(req: NextRequest, view: 'leaderboard' | 'medals'): Promise<Response> {
  const who = await customer(req)
  if (who.response) return who.response
  try {
    const load = view === 'medals' ? readClubMedals : readClubLeaderboard
    return ok(await load(who.user.id))
  } catch (error) { return failure(error) }
}

export async function GET_club(req: NextRequest) {
  const view = req.nextUrl.searchParams.get('view')
  if (view === 'leaderboard' || view === 'medals') return privateClubResponse(await getPrivateClubView(req, view))
  const who = await customer(req)
  if (who.response) return privateClubResponse(who.response)
  if (view === 'checkout-rewards') {
    const scope = req.nextUrl.searchParams.get('scope')
    if (scope !== 'STORE' && scope !== 'MEMBERSHIP') return privateClubResponse(err('نوع پاداش نامعتبر است'))
    if (scope === 'MEMBERSHIP' && !await isModuleEnabled('membership')) return privateClubResponse(err('فروش اشتراک ویژه فعال نیست', 403))
    return privateClubResponse(ok(await checkoutClubRewards(who.user.id, scope)))
  }
  const [club, membership, coupons] = await Promise.all([loyaltyOverview(who.user.id), isModuleEnabled('membership'), memberClubCoupons(who.user.id)])
  return privateClubResponse(ok({ ...club, membership, coupons, memberId: who.user.id }))
}

async function updateLeaderboardConsent(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return err('ابتدا وارد حساب خود شوید', 401, { code: 'NEED_LOGIN' })
  const { optIn } = (await req.json().catch(() => null)) || {}
  if (typeof optIn !== 'boolean') return err('وضعیت مشارکت نامعتبر است')
  if (!(await rateLimitStrict(`club-leaderboard:${user.id}`, 10, 60_000)).ok) return err('کمی صبر کنید', 429)
  try {
    return ok(await setClubLeaderboardConsent(user.id, optIn, async tx => {
      const current = await requireUser(req, tx)
      return current?.id === user.id && (!optIn || await isModuleEnabled('store', tx))
    }))
  } catch (error) { return failure(error) }
}

/** POST /api/store/club handles rewards, redemption and leaderboard consent. */
export async function POST_club(req: NextRequest) {
  if (req.nextUrl.searchParams.get('view') === 'leaderboard') return privateClubResponse(await updateLeaderboardConsent(req))
  const who = await customer(req)
  if ('response' in who) return who.response
  const body = (await req.json().catch(() => null)) || {}
  if (body.op !== 'redeem' && body.op !== 'daily' && body.op !== 'prize' && body.op !== 'mission') return err('عملیات نامعتبر است')
  if ((body.op === 'redeem' || body.op === 'prize') && body.memberId !== undefined && body.memberId !== who.user.id) {
    return privateClubResponse(err('حساب کاربری تغییر کرده است. دوباره وارد باشگاه شوید.', 409, { code: 'CLUB_MEMBER_CHANGED' }))
  }
  const daily = body.op === 'daily'
  const action = daily ? 'visit' : body.op === 'mission' ? 'mission' : 'redeem'
  const key = `club-${action}:${who.user.id}`
  if (!(await rateLimitStrict(key, daily ? 6 : 10, 60_000)).ok) return err('کمی صبر کنید', 429)
  try {
    if (body.op === 'prize') return privateClubResponse(ok(await claimPrize(who.user.id, body, async tx => {
      const user = await requireUser(req, tx)
      return user?.id === who.user.id && await isModuleEnabled('store', tx)
    })))
    if (body.op === 'mission') return ok(await claimClubMission(who.user.id, body, async tx => {
      const user = await requireUser(req, tx)
      return user?.id === who.user.id && await isModuleEnabled('store', tx)
    }))
    if (daily) return ok(await claimDailyVisit(who.user.id))
    return privateClubResponse(ok(await redeemPoints(who.user.id, body.points, {
      requestId: body.requestId, pointValueToman: body.pointValueToman,
    }, async tx => {
      const current = await requireUser(req, tx)
      return current?.id === who.user.id && await isModuleEnabled('store', tx)
    })))
  } catch (error) { return failure(error) }
}

// ------------------------------------------------------------------ admin

const marketingAdmin = (req: NextRequest) => adminGuard(req, 'store', ['orders.manage', 'settings.manage'])
const missionAdmin = (req: NextRequest) => adminGuard(req, 'store', ['settings.manage'])

/** GET /api/admin/store/marketing?view=alerts|carts|gifts|club&status=&page= */
export async function GET_adminMarketing(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const guard = await (q.get('view') === 'missions' ? missionAdmin(req) : marketingAdmin(req))
  if ('response' in guard) return guard.response
  try {
    switch (q.get('view')) {
      case 'alerts': return ok(await adminStockAlerts())
      case 'carts': return ok(await adminCartRecovery())
      case 'gifts': return ok(await adminGiftCards({ status: q.get('status'), page: q.get('page'), q: q.get('q'), source: q.get('source'), expiry: q.get('expiry'), days: q.get('days'), sort: q.get('sort') }))
      case 'club': return ok(await adminLoyalty(q.get('desk') === '1' ? q : undefined))
      case 'missions': {
        const response = ok(await getMissionSettings())
        response.headers.set('cache-control', 'private, no-store')
        return response
      }
      default: return err('نمای نامعتبر')
    }
  } catch (error) { return failure(error) }
}

/** POST /api/admin/store/marketing {op, …} */
export async function POST_adminMarketing(req: NextRequest) {
  const guard = await marketingAdmin(req)
  if ('response' in guard) return guard.response
  const admin = guard.admin
  const body = (await req.json().catch(() => null)) || {}
  const audit = (action: string, targetId: unknown, metadata?: Record<string, unknown>) => auditAdmin({ req, actor: admin, action: `store.${action}`, targetType: 'marketing', targetId: String(targetId ?? ''), metadata })
  try {
    switch (body.op) {
      case 'mission-settings': {
        const access = await missionAdmin(req)
        if ('response' in access) return access.response
        return ok(await saveMissionSettings(body.version, body.rules, async (tx, before, after) => {
          const actor = await requirePerm(req, 'settings.manage', tx)
          if (actor?.id !== access.admin.id || !await isModuleEnabled('store', tx)) {
            throw new MarketingError('دسترسی مجاز نیست', 403)
          }
          await auditAdminStrict({
            req, actor, action: 'store.club_missions.update', targetType: 'marketing', targetId: 'club-missions',
            metadata: { before, after },
          }, tx)
        }))
      }
      case 'recovery-settings': { const r = await saveRecoverySettings(body.settings); await audit('cart_recovery_settings', '', { enabled: r.enabled }); return ok(r) }
      case 'loyalty-settings': {
        const r = await saveLoyaltySettings(body.settings, async tx => {
          const actor = await requirePerm(req, 'promotions.manage', tx)
          if (actor?.id !== admin.id || !await isModuleEnabled('store', tx)) return false
          await auditAdminStrict({ req, actor, action: 'store.club_coupon_rules.update', targetType: 'marketing', targetId: 'club-coupons' }, tx)
          return true
        }, body.expectedTiers)
        await audit('loyalty_settings', '', { enabled: r.enabled })
        return ok(r)
      }
      case 'gift-settings': { const r = await saveGiftSettings(body.settings); await audit('gift_settings', ''); return ok(r) }
      case 'gift-issue': { const r = await issueGiftCards(body, admin.id); await audit('gift_issue', r.cards.map((card) => card.id).join(','), { count: r.cards.length, toman: r.toman }); return ok(r) }
      case 'gift-status': { await setGiftCardStatus(body.id, body.disabled === true); await audit('gift_status', body.id, { disabled: body.disabled === true }); return ok({ done: true }) }
      case 'gift-reveal': { const r = await revealGiftCard(body.id); await audit('gift_reveal', body.id); return ok(r) }
      case 'points-adjust': { const balance = await adjustPoints(body.userId, body.points, body.note, admin.id); await audit('points_adjust', body.userId, { points: body.points, note: body.note }); return ok({ balance }) }
      case 'run-now': return ok({ results: await runMarketingJobs() })
      default: return err('عملیات نامعتبر است')
    }
  } catch (error) { return failure(error) }
}
