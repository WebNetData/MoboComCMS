'use client'

import { useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { useI18n } from '@/i18n/LocaleProvider'
import type { ClubPrize } from '@/modules/store/domain/marketing'
import s from '@/components/Growth.module.css'

export type PrizeOffer = ClubPrize & { earned: number; remaining: number; claimed: boolean; days: number }
type PrizeResult = { refreshFailed?: boolean } & (
  | { status: 'awarded'; award: { name: string; toman: number; coupon: boolean } }
  | { status: 'error'; error?: string; code?: string }
  | { status: 'duplicate' | 'unknown' }
)

function prizeMessage(result: PrizeResult, fa: boolean) {
  switch (result.status) {
    case 'awarded': return result.award.coupon
      ? (fa ? 'کد تخفیف آماده است.' : 'Your discount code is ready.')
      : (fa ? 'کارت هدیه آماده است.' : 'Your gift card is ready.')
    case 'duplicate': return fa ? 'این جایزه را قبلاً دریافت کرده‌اید.' : 'You have already claimed this prize.'
    case 'unknown': return fa
      ? 'پاسخ دریافت نشد. کارت‌های هدیه و کدهای تخفیف خود را بررسی کنید.'
      : 'The result is unknown. Check your gift cards and discount codes.'
    case 'error': return fa
      ? result.error || 'دریافت جایزه انجام نشد.'
      : result.code === 'CLUB_MEMBER_CHANGED' ? 'Your account changed. Reopen the club to claim a prize.' : 'Could not claim the prize. Refresh to check availability.'
  }
}

function prizeUnavailableReason(prize: PrizeOffer, balance: number, membership: boolean, fa: boolean, format: (n: number) => string) {
  if (prize.claimed) return fa ? 'دریافت شد' : 'Claimed'
  if (prize.reward === 'MEMBERSHIP' && !membership) return fa ? 'فروش اشتراک غیرفعال است' : 'VIP memberships are unavailable'
  if (!prize.remaining) return fa ? 'تمام شد' : 'Sold out'
  const need = prize.purchases - prize.earned
  if (need > 0) return fa
    ? `${format(need)} خرید امتیازدار دیگر`
    : `${format(need)} more eligible ${need === 1 ? 'purchase' : 'purchases'} needed`
  if (balance < prize.points) return fa
    ? `${format(prize.points - balance)} امتیاز دیگر`
    : `${format(prize.points - balance)} more points needed`
  return ''
}

export function PrizeShop({
  memberId,
  items,
  balance,
  membership,
  onRefresh,
}: {
  memberId: number
  items: PrizeOffer[]
  balance: number
  membership: boolean
  onRefresh: () => Promise<void>
}) {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const currency = fa ? 'تومان' : 'toman'
  const format = (n: number) => n.toLocaleString(fa ? 'fa-IR' : 'en-US')
  const [selected, select] = useState<PrizeOffer | null>(null)
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const [result, report] = useState<PrizeResult>()
  const award = result?.status === 'awarded' ? result.award : undefined
  if (!items.length) return null
  async function claim({ id, points, toman, days, name, reward }: PrizeOffer) {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    report(undefined)
    try {
      const response = await fetch('/api/store/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'prize', memberId, id, points, toman, days, reward }),
      })
      const body = await response.json()
      if (response.ok && body.issued === true) {
        const coupon = typeof body.coupon === 'string' && body.coupon.length > 0
        report({ status: 'awarded', award: { name, toman, coupon } })
      } else {
        report(response.ok && body.issued === false ? { status: 'duplicate' } : { status: 'error', error: body.error, code: body.code })
      }
    } catch {
      report({ status: 'unknown' })
    } finally {
      select(null)
      try {
        await onRefresh()
      } catch {
        report(current => current && { ...current, refreshFailed: true })
      } finally {
        submitting.current = false
        setBusy(false)
      }
    }
  }
  return (
    <section className={`${s.desk} lc-prize-shop`} data-hue="iris" aria-labelledby="club-prizes">
      <div className={s.head}>
        <h2 id="club-prizes">{fa ? 'فروشگاه جوایز' : 'Prize shop'}</h2>
        <Link href="/dashboard/gift-cards" className={s.link}>
          {fa ? 'کارت‌های هدیهٔ من' : 'My gift cards'}
        </Link>
      </div>
      <p>{fa
        ? `هر جایزه را یک بار می‌توانید دریافت کنید. موجودی شما ${format(balance)} امتیاز است.`
        : `Each prize can be claimed once. Your balance is ${format(balance)} points.`}</p>
      <div className={s.grid}>
        {items.map((p) => {
          const reason = prizeUnavailableReason(p, balance, membership, fa, format)
          return (
            <article className={`${s.metric} lc-prize-card`} key={p.id}>
              <h3 dir="auto">{p.name}</h3>
              <strong>{format(p.toman)} {currency}</strong>
              {p.reward && <p>{p.reward === 'STORE'
                ? (fa ? 'کد تخفیف کالای فروشگاه' : 'Product discount code')
                : (fa ? 'کد تخفیف اشتراک ویژه' : 'VIP membership discount code')}</p>}
              <p>
                {fa
                  ? `${format(p.remaining)} ${p.reward ? 'کد' : 'کارت'} باقی مانده · ${p.days ? format(p.days) + ' روز اعتبار' : 'بدون انقضا'}`
                  : `${format(p.remaining)} remaining · ${p.days ? `Valid for ${format(p.days)} ${p.days === 1 ? 'day' : 'days'}` : 'No expiry'}`}
              </p>
              <p>
                {fa ? `خریدهای امتیازدار شما ${format(p.earned)} از ${format(p.purchases)}` : `Eligible purchases: ${format(p.earned)} of ${format(p.purchases)}`}
              </p>
              {selected === p && !reason ? (
                <div className={s.tools}>
                  <button className={s.primary} type="button" disabled={busy} onClick={() => void claim(p)}>
                    {fa ? `تأیید کسر ${format(p.points)} امتیاز` : `Confirm use of ${format(p.points)} points`}
                  </button>
                  <button type="button" disabled={busy} onClick={() => select(null)}>
                    {fa ? 'انصراف' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button type="button" disabled={!!reason || busy} onClick={() => select(p)}>
                  {reason || (fa ? `دریافت با ${format(p.points)} امتیاز` : `Claim for ${format(p.points)} points`)}
                </button>
              )}
            </article>
          )
        })}
      </div>
      <div role="status" className={award ? 'lc-prize-receipt' : undefined}>
        {award && <div className="lc-prize-receipt-title">
          <span className="lc-prize-confirmation" aria-hidden="true">✓</span>
          <strong><bdi>{award.name}</bdi> · {format(award.toman)} {currency}</strong>
        </div>}
        <p>{result && prizeMessage(result, fa)}{result?.refreshFailed && (fa ? ' برای به‌روزرسانی موجودی، صفحه را تازه کنید.' : ' Refresh the page to update your balance.')}</p>
      </div>
      {award && (award.coupon
        ? <a href="#club-coupons" className={s.link}>{fa ? 'مشاهدهٔ کد تخفیف' : 'View discount code'}</a>
        : <Link href="/dashboard/gift-cards" className={s.link}>{fa ? 'مشاهدهٔ کارت هدیه' : 'View gift card'}</Link>)}
    </section>
  )
}

export function PrizeEditor({ items, onChange }: { items: ClubPrize[]; onChange: (items: ClubPrize[]) => void }) {
  const fields = {
    points: 'هزینه به امتیاز',
    toman: 'ارزش جایزه به تومان',
    stock: 'سقف کل صدور',
    purchases: 'حداقل خرید امتیازدار',
  }
  return (
    <fieldset className="sa-fieldset">
      <legend>فروشگاه جوایز</legend>
      <p className="sa-hint">
        هر جایزه یک بار برای هر عضو صادر می‌شود. حذف جایزه کارت یا کد قبلی را باطل نمی‌کند.
        برای کد تخفیف فقط خریدهای معتبر با امتیاز خالص مثبت شمرده می‌شوند.
      </p>
      {items.map((p) => {
        const patch = (change: Partial<Pick<ClubPrize, 'name' | 'points' | 'toman' | 'stock' | 'purchases'>>) =>
          onChange(items.map((i) => (i.id === p.id ? { ...i, ...change } : i)))
        const reward = (choice: string, days = p.validityDays || 30) =>
          onChange(items.map(i => i.id !== p.id ? i : choice === 'STORE' || choice === 'MEMBERSHIP'
            ? { ...i, reward: choice, validityDays: days }
            : { ...i, reward: undefined, validityDays: undefined }))
        return (
          <div className="sa-tier-row" key={p.id}>
            <label>
              نام جایزه
              <input
                className="input"
                required
                maxLength={60}
                value={p.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label>نوع جایزه
              <select className="input" value={p.reward || 'GIFT'} onChange={e => reward(e.target.value)}>
                <option value="GIFT">کارت هدیه</option>
                <option value="STORE">تخفیف کالای فروشگاه</option>
                <option value="MEMBERSHIP">تخفیف اشتراک ویژه</option>
              </select>
            </label>
            {p.reward && <label>اعتبار کد به روز
              <input type="number" className="input num" required min={1} max={365}
                value={p.validityDays} onChange={e => reward(p.reward!, e.target.valueAsNumber)} />
            </label>}
            {(Object.keys(fields) as Array<keyof typeof fields>).map((k) => (
              <label key={k}>
                {fields[k]}
                <input
                  className="input num"
                  required
                  type="number"
                  min={k === 'toman' ? 1000 : 1}
                  value={p[k]}
                  onChange={(e) =>
                    patch({ [k]: Number.isSafeInteger(e.target.valueAsNumber) ? e.target.valueAsNumber : 0 })
                  }
                />
              </label>
            ))}
            <button
              type="button"
              className="sa-link is-danger"
              onClick={() => onChange(items.filter((i) => i.id !== p.id))}
            >
              حذف جایزه
            </button>
          </div>
        )
      })}
      <button
        type="button"
        className="sa-link"
        disabled={items.length >= 20}
        onClick={() =>
          onChange([...items, { id: crypto.randomUUID(), name: '', points: 500, toman: 50000, stock: 1, purchases: 1 }])
        }
      >
        افزودن جایزه
      </button>
    </fieldset>
  )
}
