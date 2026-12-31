'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import { useI18n } from '@/i18n/LocaleProvider'
import { membershipPlansPath } from '@/modules/membership/domain/presentation'

export type ClubCoupon = { name: string; code: string; scope: 'STORE' | 'MEMBERSHIP'; toman: number; endsAt: string; status: 'AVAILABLE' | 'RESERVED' | 'USED' | 'UNAVAILABLE' }
const dateOptions = { timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' } as const
const formats = {
  fa: { amount: new Intl.NumberFormat('fa-IR'), date: new Intl.DateTimeFormat('fa-IR', dateOptions) },
  en: { amount: new Intl.NumberFormat('en-US'), date: new Intl.DateTimeFormat('en-US', dateOptions) },
}
const statuses: Record<ClubCoupon['status'], { fa: string; en: string }> = {
  AVAILABLE: { fa: 'آمادهٔ استفاده', en: 'Available' },
  RESERVED: { fa: 'در انتظار پرداخت', en: 'Awaiting payment' },
  USED: { fa: 'استفاده‌شده', en: 'Used' },
  UNAVAILABLE: { fa: 'غیرفعال یا منقضی', en: 'Inactive or expired' },
}

export default function ClubCoupons({ coupons }: { coupons: ClubCoupon[] }) {
  const { locale } = useI18n()
  const lang = locale === 'fa' ? 'fa' : 'en'
  const fa = lang === 'fa'
  const { amount, date } = formats[lang]
  const [copied, setCopied] = useState<{ name: string } | false>()
  if (!coupons.length) return null
  async function copy(code: string, name: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied({ name })
    } catch {
      setCopied(false)
    }
  }

  return <section className="card lc-history lc-coupons" aria-labelledby="club-coupons">
    <h2 id="club-coupons">{fa ? 'کدهای تخفیف من' : 'My discount codes'}</h2>
    <ul className="lc-medal-list">
      {coupons.map(coupon => {
        const membership = coupon.scope === 'MEMBERSHIP'
        const scopeLabel = membership ? (fa ? 'اشتراک ویژه' : 'VIP membership') : (fa ? 'کالای فروشگاه' : 'Store products')
        const destination = membership ? (fa ? 'مشاهدهٔ اشتراک‌ها' : 'View memberships') : (fa ? 'رفتن به سبد خرید' : 'Go to cart')
        const href = membership ? membershipPlansPath(locale) : (fa ? '/cart' : '/cart?locale=en')
        const expires = date.format(new Date(coupon.endsAt))
        return <li key={coupon.code}>
          <strong dir="auto">{coupon.name}</strong>
          <span>{statuses[coupon.status][lang]}</span>
          <p>{amount.format(coupon.toman)} {fa ? 'تومان تخفیف' : 'toman discount'} · {scopeLabel}</p>
          <p className="muted">{fa ? `مهلت استفاده تا ${expires} به وقت تهران` : `Valid until ${expires} (Tehran time)`}</p>
          <code dir="ltr">{coupon.code}</code>
          {coupon.status === 'AVAILABLE' && <div className="lc-redemption-links lc-coupon-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copy(coupon.code, coupon.name)}>{fa ? 'کپی کد' : 'Copy code'}</button>
            <Link href={href}>{destination}</Link>
          </div>}
        </li>
      })}
    </ul>
    <p role="status">{copied === false
      ? (fa ? 'کپی ممکن نشد. متن کد را انتخاب کنید.' : 'Could not copy the code. Select it to copy manually.')
      : copied && (fa ? <>کد «<bdi>{copied.name}</bdi>» کپی شد.</> : <>Copied the code for <bdi>{copied.name}</bdi>.</>)}</p>
  </section>
}
