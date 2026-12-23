'use client'

import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '@/i18n/LocaleProvider'
import { PrizeShop, type PrizeOffer } from './PrizeShop'
import ClubGoals from './ClubGoals'
import ClubMissionPanel from './ClubMissionPanel'
import ClubLeaderboard from './ClubLeaderboard'
import ClubMedals from './ClubMedals'
import type { ClubMission } from '@/modules/store/domain/club-missions'
import { DEFAULT_TIERS, type Tier } from '@/modules/store/domain/marketing'
import ClubRedemption from './ClubRedemption'
import ClubCoupons, { type ClubCoupon } from './ClubCoupons'
import Link from '@/components/AppLink'

const TIER_BADGES = new Map([['bronze', '🥉'], ['silver', '🥈'], ['gold', '🥇'], ['diamond', '💎'], ['legendary', '👑']])
const EN_TIERS = new Map([
  ['bronze', { name: 'Bronze', perks: 'Base points on each purchase' }],
  ['silver', { name: 'Silver', perks: '25% more points' }],
  ['gold', { name: 'Gold', perks: '50% more points and priority support' }],
  ['diamond', { name: 'Diamond', perks: 'Double points' }],
  ['legendary', { name: 'Legendary', perks: 'Highest club tier with double points' }],
])
type Club = {
  coupons?: ClubCoupon[]
  memberId: number
  membership?: boolean
  prizes: PrizeOffer[]
  missions?: ClubMission[]
  daily?: { eligible: boolean; claimed: boolean; points: number; streakDays?: number } | null
  enabled: boolean; balance: number; lifetime: number; tier: Tier; next: Tier | null; toNext: number; tiers: Tier[]; balanceValue: number
  rules: { earnPoints: number; earnStepToman: number; pointValueToman: number; minRedeem: number; signupBonus: number; reviewBonus: number }
  history: { id: number; points: number; kind: string; note: string; createdAt: string }[]
}

const KIND = new Map([
  ['EARN_ORDER', { en: 'Purchase', fa: 'خرید' }],
  ['REVERSE_ORDER', { en: 'Reversed purchase', fa: 'برگشت خرید' }],
  ['PRIZE', { en: 'Prize', fa: 'جایزه' }],
  ['REDEEM', { en: 'Credit redemption', fa: 'تبدیل به اعتبار' }],
  ['ADMIN', { en: 'Staff adjustment', fa: 'تنظیم مدیر' }],
  ['BONUS', { en: 'Bonus', fa: 'هدیه' }],
])

type FailedResponse = { status?: number; message?: string }
type VisitResult = { kind: 'claimed'; points: number } | { kind: 'already' } | { kind: 'failed'; error: FailedResponse } | { kind: 'unknown' }

function failureMessage(error: FailedResponse, locale: 'fa' | 'en', fallback: { en: string; fa: string }) {
  if (locale === 'fa') return error.message || fallback.fa
  if (error.status === 401) return 'Sign in to continue.'
  if (error.status === 429) return 'Please wait a moment before trying again.'
  return fallback.en
}

export default function CustomerClub() {
  const { locale, dir } = useI18n()
  const isPersian = locale === 'fa'
  const L = (en: string, fa: string) => isPersian ? fa : en
  const dateLocale = isPersian ? 'fa-IR' : 'en-US'
  const format = (value: number) => value.toLocaleString(dateLocale)
  const points = (value: number) => L(`${format(value)} ${value === 1 ? 'point' : 'points'}`, `${format(value)} امتیاز`)
  const [data, setData] = useState<Club | null>(null)
  const [error, setError] = useState<FailedResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [visitResult, setVisitResult] = useState<VisitResult>()
  const load = useCallback(async () => {
    const response = await fetch('/api/store/club', { cache: 'no-store' }).catch(() => null)
    const body = await response?.json().catch(() => null)
    if (response?.ok) {
      setData(body)
      setError(null)
    } else {
      setError({ status: response?.status, message: body?.error })
    }
  }, [])
  useEffect(() => { void load() }, [load])

  async function claimVisit() {
    if (busy) return
    setBusy(true)
    try {
      const response = await fetch('/api/store/club', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'daily' }) })
      const result = await response.json()
      if (response.ok) {
        setVisitResult(result.claimed ? { kind: 'claimed', points: result.points } : { kind: 'already' })
        await load()
      } else {
        setVisitResult({ kind: 'failed', error: { status: response.status, message: result.error } })
      }
    } catch {
      setVisitResult({ kind: 'unknown' })
    } finally {
      setBusy(false)
    }
  }

  function visitMessage() {
    switch (visitResult?.kind) {
      case 'claimed': return L(`You earned ${points(visitResult.points)}.`, `${points(visitResult.points)} ثبت شد.`)
      case 'already': return L('You already claimed today’s reward.', 'پاداش امروز قبلاً ثبت شده است.')
      case 'failed': return failureMessage(visitResult.error, locale, {
        en: visitResult.error.status === 403 ? 'Today’s reward is unavailable for this account.' : 'Could not claim today’s reward.',
        fa: 'دریافت پاداش ممکن نشد.',
      })
      case 'unknown': return L('We could not verify the result. Refresh this page to check your reward.', 'نتیجه مشخص نیست. برای بررسی، صفحه را تازه کنید.')
    }
  }

  const title = L('Customer Club', 'باشگاه مشتریان')
  const intro = L('Earn points on purchases, move up through the tiers, and redeem points for shopping credit.', 'با هر خرید امتیاز بگیرید، سطح‌تان را بالا ببرید و امتیازها را به اعتبار خرید تبدیل کنید.')
  if (error) return <p className="gc-notice is-bad" role="alert" dir={dir}>{failureMessage(error, locale, {
    en: error.status === 404 ? 'The Customer Club is unavailable.' : 'Could not load the Customer Club.',
    fa: 'بارگذاری نشد',
  })}</p>
  if (!data) return <div className="gc-skeleton" aria-busy="true" aria-label={L('Loading the Customer Club', 'در حال بارگذاری باشگاه مشتریان')} />
  if (!data.enabled) return <div className="dt-page" dir={dir}>
    <header className="dt-head"><div><h1>{title}</h1><p>{L('Earn points on purchases, move up through the tiers, and spend your points.', 'با هر خرید امتیاز بگیرید، سطح‌تان را بالا ببرید و امتیازها را خرج کنید.')}</p></div></header>
    <div className="dt-empty"><b>{L('The Customer Club is not active', 'باشگاه مشتریان فعلاً فعال نیست')}</b><span>{L('Your tier and points will appear here when the club opens.', 'وقتی فعال شود، سطح و امتیاز شما همین‌جا نمایش داده می‌شود.')}</span></div>
    <ClubLeaderboard enabled={false} />
    <ClubCoupons coupons={data.coupons ?? []} />
  </div>
  const span = data.next ? data.next.minLifetime - data.tier.minLifetime : 1
  const progress = data.next ? Math.min(100, Math.round(((data.lifetime - data.tier.minLifetime) / span) * 100)) : 100
  function tierName(tier: Tier) {
    const shipped = DEFAULT_TIERS.find(item => item.id === tier.id)
    return !isPersian && shipped?.name === tier.name ? EN_TIERS.get(tier.id)?.name ?? tier.name : tier.name
  }
  function tierPerks(tier: Tier) {
    const shipped = DEFAULT_TIERS.find(item => item.id === tier.id)
    return !isPersian && shipped?.perks === tier.perks && shipped.multiplier === tier.multiplier
      ? EN_TIERS.get(tier.id)?.perks ?? tier.perks
      : tier.perks
  }
  return <div className="lc-page" dir={dir}>
    <header className="gc-head"><h1 className="h2">{title}</h1><p className="muted">{intro}</p></header>
    <section className="lc-hero" style={{ ['--tier' as string]: data.tier.color }}>
      <div className="lc-tier">
        <span className="lc-badge" aria-hidden="true">{TIER_BADGES.get(data.tier.id) || '★'}</span>
        <div><small>{L('Your tier', 'سطح شما')}</small><b dir="auto">{tierName(data.tier)}</b><span className="muted" dir="auto">{tierPerks(data.tier)}</span></div>
      </div>
      <div className="lc-balance"><small>{L('Available points', 'امتیاز قابل استفاده')}</small><b className="num">{format(data.balance)}</b><span className="muted">{L(`Worth ${format(data.balanceValue)} toman`, `معادل ${format(data.balanceValue)} تومان`)}</span></div>
      <div className="lc-progress">
        <div className="lc-bar" {...(data.next ? { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': progress, 'aria-label': L('Progress to the next tier', 'پیشرفت تا سطح بعد') } : { 'aria-hidden': true })}><i style={{ inlineSize: `${progress}%` }} /></div>
        <small>{data.next
          ? <>{L(`${points(data.toNext)} to`, `${points(data.toNext)} دیگر تا سطح`)} <bdi><b>{tierName(data.next)}</b></bdi> {L(`(${format(data.lifetime)} lifetime points)`, `(مجموع امتیاز کسب‌شده: ${format(data.lifetime)})`)}</>
          : L('You reached the highest club tier', 'شما در بالاترین سطح باشگاه هستید')}</small>
      </div>
    </section>

    <PrizeShop key={data.memberId} memberId={data.memberId} items={data.prizes ?? []} balance={data.balance} membership={data.membership === true} onRefresh={load}/>
    <ClubCoupons coupons={data.coupons ?? []} />
    {data.daily && <section className="card lc-redeem" aria-labelledby="club-daily-visit">
      <h2 id="club-daily-visit">{L('Daily mission · Club visit', 'مأموریت امروز · بازدید باشگاه')}</h2>
      <p>{L('Members who have earned purchase points can claim once a day, Tehran time.', 'برای اعضای دارای سابقهٔ امتیاز خرید، یک‌بار در روز به وقت تهران')}</p>
      {data.daily.eligible && data.daily.streakDays !== undefined && <p>
        {data.daily.streakDays > 0
          ? <>{L('Visit streak', 'زنجیرهٔ حضور')} <b>{L(`${format(data.daily.streakDays)} ${data.daily.streakDays === 1 ? 'day' : 'days'} in a row`, `${format(data.daily.streakDays)} روز پیاپی`)}</b></>
          : L('Claim the daily reward to start your visit streak.', 'با دریافت پاداش روزانه، زنجیرهٔ حضور را شروع کنید.')}
      </p>}
      <button type="button" className="btn btn-primary" disabled={busy || !data.daily.eligible || data.daily.claimed} onClick={() => void claimVisit()}>
        {data.daily.claimed
          ? L('Today’s reward claimed', 'پاداش امروز ثبت شد')
          : data.daily.eligible
            ? L(`Claim ${points(data.daily.points)}`, `دریافت ${points(data.daily.points)}`)
            : L('Available after you earn purchase points', 'پس از کسب امتیاز خرید فعال می‌شود')}
      </button>
      <p role="status">{visitMessage()}</p>
    </section>}
    <ClubMissionPanel missions={data.missions ?? []} onRefresh={load} />
    <ClubLeaderboard enabled={data.enabled} />
    <ClubMedals />
    <ClubGoals rules={data.rules} multiplier={data.tier.multiplier} balance={data.balance} toNext={data.toNext} />
    <div className="lc-grid">
      <ClubRedemption key={data.memberId} memberId={data.memberId} balance={data.balance} rate={data.rules.pointValueToman} minimum={data.rules.minRedeem} membership={data.membership === true} onRefresh={load} />

      <section className="card lc-rules">
        <h2>{L('How do I earn points?', 'چطور امتیاز بگیرم؟')}</h2>
        <ul>
          <li><b>{L('Purchases:', 'خرید:')}</b> {L(
            `${points(data.rules.earnPoints)} per ${format(data.rules.earnStepToman)} toman spent (your tier multiplier is ×${format(data.tier.multiplier)})`,
            `هر ${format(data.rules.earnStepToman)} تومان خرید = ${points(data.rules.earnPoints)} (ضریب سطح شما: ×${format(data.tier.multiplier)})`,
          )}</li>
          {data.rules.reviewBonus > 0 && <li><b>{L('Reviews:', 'ثبت نظر:')}</b> {L(`${points(data.rules.reviewBonus)} per approved review`, `${points(data.rules.reviewBonus)} برای هر نظر تأییدشده`)}</li>}
          {data.rules.signupBonus > 0 && <li><b>{L('Welcome bonus:', 'هدیهٔ عضویت:')}</b> {L(`${points(data.rules.signupBonus)} after your first purchase`, `${points(data.rules.signupBonus)} پس از اولین خرید`)}</li>}
          <li>{L('Points earned on cancelled or returned purchases are reversed.', 'امتیاز خریدهای لغو یا مرجوع‌شده کم می‌شود.')}</li>
        </ul>
        <ol className="lc-tiers" aria-label={L('Club tiers', 'سطح‌های باشگاه')}>{data.tiers.map((tier) => <li key={tier.id} aria-current={tier.id === data.tier.id || undefined} className={tier.id === data.tier.id ? 'is-current' : ''} style={{ ['--tier' as string]: tier.color }}>
          <span className="lc-dot" aria-hidden="true" /><b dir="auto">{tierName(tier)}</b><small>{L(`From ${points(tier.minLifetime)}`, `از ${points(tier.minLifetime)}`)} · ×{format(tier.multiplier)}</small>
        </li>)}</ol>
      </section>
    </div>

    <section className="card lc-history">
      <h2>{L('Points history', 'تاریخچهٔ امتیاز')}</h2>
      {data.history.length ? <table className="data"><thead><tr><th>{L('Date', 'تاریخ')}</th><th>{L('Type', 'نوع')}</th><th>{L('Description', 'شرح')}</th><th>{L('Points', 'امتیاز')}</th></tr></thead><tbody>
        {data.history.map((row) => <tr key={row.id}><td className="num">{new Date(row.createdAt).toLocaleDateString(dateLocale)}</td><td dir="auto">{KIND.get(row.kind)?.[locale] || row.kind}</td><td dir="auto">{row.note}</td><td className={`num ${row.points > 0 ? 'success-text' : 'error-text'}`}>{row.points > 0 ? '+' : '−'}{format(Math.abs(row.points))}</td></tr>)}
      </tbody></table> : <p className="muted">{L('Earn your first points with a purchase.', 'هنوز امتیازی ندارید؛ با اولین خرید شروع کنید.')} <Link href={L('/en/products', '/products')}>{L('Go to the store', 'رفتن به فروشگاه')}</Link></p>}
    </section>
  </div>
}
