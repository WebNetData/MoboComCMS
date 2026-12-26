'use client'

import { useId, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import type { StoreCheckoutLocale } from '@/modules/checkout/domain/language'
import { checkoutCopyLanguage, checkoutText, type CheckoutCopy } from '@/modules/checkout/domain/checkout-copy'

type Scope = 'STORE' | 'MEMBERSHIP'
type Prize = { id: string; name: string; toman: number; points: number; days: number; reward: Scope }
type Coupon = { code: string; name: string; toman: number }
type Rewards = { memberId: number; balance: number; coupons: Coupon[]; prizes: Prize[] }

export default function CheckoutClubRewards({ scope, subtotal, locale, disabled, onCode, copy }: {
  scope: Scope; subtotal: number; locale: StoreCheckoutLocale; disabled: boolean; onCode: (code: string) => void; copy?: CheckoutCopy
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [rewards, setRewards] = useState<Rewards | null>(null)
  const [selected, setSelected] = useState<Prize | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const english = locale === 'en'
  const L = checkoutText(locale, copy)
  const { numbers } = checkoutCopyLanguage(locale, copy)
  const format = (value: number) => value.toLocaleString(numbers)
  const applicable = (item: { toman: number }) => item.toman <= subtotal
  const coupons = rewards?.coupons.filter(applicable) || []
  const prizes = rewards?.prizes.filter(applicable) || []
  const currentPrize = selected && prizes.some(prize => prize.id === selected.id) ? selected : null

  async function readRewards() {
    const response = await fetch('/api/store/club?view=checkout-rewards&scope=' + scope, { cache: 'no-store' }).catch(() => null)
    const data = await response?.json().catch(() => null)
    if (!response?.ok || !Number.isSafeInteger(data?.memberId) || !Array.isArray(data?.coupons) || !Array.isArray(data?.prizes)) return null
    return data as Rewards
  }

  async function showRewards() {
    if (open) { setOpen(false); setSelected(null); return }
    setOpen(true)
    setBusy(true)
    setMessage('')
    setRewards(null)
    const data = await readRewards()
    setRewards(data)
    if (!data) setMessage(L('جوایز باشگاه در دسترس نیست. دوباره تلاش کنید.', 'Club rewards are unavailable. Try again.'))
    setBusy(false)
  }

  async function redeem(prize: Prize) {
    if (!rewards || disabled || lock.current) return
    lock.current = true
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/store/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'prize', memberId: rewards.memberId, id: prize.id, points: prize.points, toman: prize.toman, days: prize.days, reward: prize.reward }),
      }).catch(() => null)
      const data = await response?.json().catch(() => null)
      const updated = await readRewards()
      setRewards(updated?.memberId === rewards.memberId ? updated : null)
      if (updated && updated.memberId !== rewards.memberId) {
        setMessage(L('حساب کاربری تغییر کرده است. جوایز باشگاه را دوباره باز کنید.', 'Your account changed. Reopen your club rewards.'))
        return
      }
      if (response?.ok && data?.issued === true && typeof data.coupon === 'string') {
        setMessage(L('کد صادر شد و در حساب شما ذخیره شد. آن را برای این سفارش انتخاب کنید.', 'The code was issued and saved to your account. Select it for this order.'))
      } else if (response?.ok && data?.issued === false) {
        setMessage(L('این جایزه قبلاً دریافت شده است. کدهای خود را بررسی کنید.', 'You have already claimed this reward. Check your codes.'))
      } else if (!response || response.status >= 500) {
        setMessage(L('نتیجهٔ درخواست مشخص نیست. پیش از تلاش دوباره، کدهای باشگاه را بررسی کنید.', 'We could not confirm the outcome. Check your club codes before trying again.'))
      } else {
        setMessage(english ? 'This reward could not be claimed. Check the current offers.' : data?.error || 'دریافت جایزه انجام نشد.')
      }
    } finally {
      lock.current = false
      setBusy(false)
      setSelected(null)
    }
  }

  return <div className="sx-code">
    <button className="btn btn-ghost btn-sm" type="button" aria-expanded={open} aria-controls={id} disabled={disabled || busy} onClick={() => void showRewards()}>
      {L('استفاده از جوایز باشگاه', 'Use club rewards')}
    </button>
    <div id={id} hidden={!open}>
      {busy && <p role="status">{L('در حال دریافت اطلاعات باشگاه…', 'Loading your club rewards…')}</p>}
      {!busy && rewards && <p className="muted">{L('موجودی باشگاه', 'Club balance')} · {format(rewards.balance)} {L('امتیاز', 'points')}</p>}
      {coupons.map(coupon => <p key={coupon.code}>
        <button className="btn btn-ghost btn-sm" type="button" disabled={disabled || busy} onClick={() => onCode(coupon.code)}>
          {L('اعمال کد', 'Apply code')} · <bdi>{coupon.name}</bdi> · {format(coupon.toman)} {L('تومان', 'toman')}
        </button>
      </p>)}
      {prizes.map(prize => currentPrize?.id === prize.id ? <div className="sh-notice" key={prize.id}>
        <p>{L('امتیاز با صدور کد کم می‌شود. اگر خرید را ادامه ندهید، کد تا انقضا در باشگاه در دسترس است.', 'Issuing the code spends the points. If you leave checkout, the code stays in your club account until it expires.')}</p>
        <button type="button" className="btn btn-primary btn-sm" disabled={disabled || busy} onClick={() => void redeem(prize)}>
          {L('تأیید کسر', 'Confirm spending')} {format(prize.points)} {L('امتیاز', 'points')}
        </button>{' '}
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setSelected(null)}>{L('انصراف', 'Cancel')}</button>
      </div> : <p key={prize.id}>
        <button type="button" className="btn btn-ghost btn-sm" disabled={disabled || busy} onClick={() => setSelected(prize)}>
          {L('دریافت', 'Claim')} <bdi>{prize.name}</bdi> · {format(prize.toman)} {L('تومان', 'toman')} · {format(prize.points)} {L('امتیاز', 'points')}
        </button>
      </p>)}
      {!busy && rewards && !coupons.length && !prizes.length && <p>{L('برای مبلغ فعلی خرید، کد یا جایزهٔ قابل استفاده‌ای ندارید.', 'You have no club codes or rewards for the current purchase amount.')}</p>}
      {message && <p role="status">{message}</p>}
      <Link href="/dashboard/club" className="btn btn-ghost btn-sm">{L('باشگاه من', 'My club')}</Link>
    </div>
  </div>
}
