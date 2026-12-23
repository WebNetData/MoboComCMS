'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/LocaleProvider'
import { latinDigits } from '@/shared/text/digits'
import { pointsFor } from '@/modules/store/domain/marketing'
import s from '@/components/Growth.module.css'

type Rules = { earnPoints: number; earnStepToman: number; pointValueToman: number; minRedeem: number }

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
  const { locale } = useI18n()
  const L = (en: string, fa: string) => locale === 'fa' ? fa : en
  const format = (value: number) => value.toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US')
  const points = (value: number) => L(`${format(value)} ${value === 1 ? 'point' : 'points'}`, `${format(value)} امتیاز`)
  const [amount, setAmount] = useState('')
  const earned = pointsFor(rules, BigInt(amount || '0'), multiplier)
  const short = Math.max(0, rules.minRedeem - balance - earned)
  return (
    <section className={s.desk} data-hue="iris">
      <h2>{L('My next purchase', 'خرید بعدی من')}</h2>
      <p>{L('Estimate points for an eligible purchase at your current earning rate.', 'امتیاز خرید واجد شرایط را با ضریب فعلی باشگاه تخمین بزنید.')}</p>
      <div className={s.tools}>
        <label>
          {L('Purchase amount in toman', 'مبلغ خرید به تومان')}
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
            {L('Use the minimum purchase amount', 'یک پلهٔ امتیاز')}
          </button>
        )}
        <button type="button" onClick={() => setAmount('')}>
          {L('Clear', 'پاک کردن')}
        </button>
      </div>
      <div className={s.grid} aria-live="polite">
        <div className={s.metric}>
          <small>{L('Points for this purchase', 'امتیاز این خرید')}</small>
          <strong>{format(earned)}</strong>
        </div>
        <div className={s.metric}>
          <small>{L('Estimated balance', 'ماندهٔ احتمالی')}</small>
          <strong>{points(balance + earned)}</strong>
          <small>{short
            ? L(`${points(short)} to the redemption minimum`, `${points(short)} تا حداقل تبدیل`)
            : L('You have enough points to redeem', 'حداقل امتیاز تبدیل را دارید')}</small>
        </div>
        {toNext > 0 && (
          <div className={s.metric}>
            <small>{L('To the next tier', 'تا سطح بعدی')}</small>
            <strong>{earned >= toNext ? L('This purchase reaches the next tier', 'هدف محقق می‌شود') : points(toNext - earned)}</strong>
          </div>
        )}
      </div>
      <p>{L('Points are based on the final amount paid and the status of your order. This estimate does not change your balance.', 'این برآورد موجودی را تغییر نمی‌دهد. مبلغ نهایی پرداخت‌شده و وضعیت سفارش مبنای ثبت امتیاز هستند.')}</p>
    </section>
  )
}
