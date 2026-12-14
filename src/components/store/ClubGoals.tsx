'use client'

import { useState } from 'react'
import { latinDigits } from '@/shared/text/digits'
import { pointsFor } from '@/modules/store/domain/marketing'
import s from '@/components/Growth.module.css'

type Rules = { earnPoints: number; earnStepToman: number; pointValueToman: number; minRedeem: number }
const fa = (value: number) => value.toLocaleString('fa-IR')

export default function ClubGoals({
  rules,
  multiplier,
  balance,
  toNext,
}: {
  rules: Rules
  multiplier: number
  balance: number
  toNext: number
}) {
  const [amount, setAmount] = useState('')
  const earned = pointsFor(rules, BigInt(amount || '0'), multiplier)
  const short = Math.max(0, rules.minRedeem - balance - earned)
  return (
    <section className={s.desk} data-hue="iris">
      <h2>خرید بعدی من</h2>
      <p>امتیاز خرید واجد شرایط را با ضریب فعلی باشگاه تخمین بزنید.</p>
      <div className={s.tools}>
        <label>
          مبلغ خرید به تومان
          <input
            dir="ltr"
            inputMode="numeric"
            placeholder="0"
            value={amount}
            onChange={(e) => {
              const value = latinDigits(e.target.value).replace(/[٬, ]/g, '')
              if (/^\d{0,10}$/.test(value)) setAmount(value)
            }}
          />
        </label>
        {rules.earnPoints > 0 && (
          <button type="button" onClick={() => setAmount(String(rules.earnStepToman))}>
            یک پلهٔ امتیاز
          </button>
        )}
        <button type="button" onClick={() => setAmount('')}>
          پاک کردن
        </button>
      </div>
      <div className={s.grid} aria-live="polite">
        <div className={s.metric}>
          <small>امتیاز این خرید</small>
          <strong>{fa(earned)}</strong>
        </div>
        <div className={s.metric}>
          <small>ماندهٔ احتمالی</small>
          <strong>{fa(balance + earned)} امتیاز</strong>
          <small>{short ? fa(short) + ' امتیاز تا حداقل تبدیل' : 'حداقل امتیاز تبدیل را دارید'}</small>
        </div>
        {toNext > 0 && (
          <div className={s.metric}>
            <small>تا سطح بعدی</small>
            <strong>{earned >= toNext ? 'هدف محقق می‌شود' : fa(toNext - earned) + ' امتیاز'}</strong>
          </div>
        )}
      </div>
      <p>این برآورد موجودی را تغییر نمی‌دهد. مبلغ نهایی پرداخت‌شده و وضعیت سفارش مبنای ثبت امتیاز هستند.</p>
    </section>
  )
}
