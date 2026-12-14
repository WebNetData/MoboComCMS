'use client'

import { useState } from 'react'
import type { TransferMonitor } from '@/modules/billing/domain/pay-transfer-operations'
import { latinDigits } from '@/shared/text/digits'
import s from '@/components/Growth.module.css'

const fa = (value: number | bigint) => value.toLocaleString('fa-IR')

export default function CapacityPlanner({ pools }: { pools: TransferMonitor['pools'] }) {
  const [principal, setPrincipal] = useState('')
  const [daily, setDaily] = useState('')
  const pool = pools.find((item) => item.principalRial === principal)
  if (!pools.length) return null
  const rate = /^[0-9]{1,6}$/.test(latinDigits(daily)) ? Number(latinDigits(daily)) : 0

  return (
    <details className={s.desk} data-hue="sea">
      <summary>برآورد زمان باقی‌مانده تا تکمیل ظرفیت</summary>
      <p>تعداد رزرو روزانهٔ همین مبلغ را برای مجموع کارت‌ها وارد کنید. انقضای فاکتور ظرفیت را آزاد نمی‌کند.</p>
      <div className={s.tools}>
        <label>
          مبلغ پایه به ریال
          <select value={pool?.principalRial ?? ''} onChange={(event) => setPrincipal(event.target.value)}>
            <option value="">انتخاب مبلغ</option>
            {pools.map(({ principalRial }) => (
              <option key={principalRial} value={principalRial}>
                {fa(BigInt(principalRial))}
              </option>
            ))}
          </select>
        </label>
        <label>
          تعداد رزرو روزانه
          <input
            inputMode="numeric"
            value={daily}
            maxLength={6}
            onChange={(event) => setDaily(event.target.value)}
            aria-invalid={daily !== '' && rate === 0}
          />
        </label>
      </div>
      <p role="status">
        {daily && !rate
          ? 'عدد صحیح مثبت وارد کنید.'
          : !pool || !rate
            ? 'این محاسبه فقط برای برآورد است.'
            : pool.remaining === 0
              ? 'ظرفیت این مبلغ تمام شده است.'
              : `با نرخ ثابت، ظرفیت برای ${fa(Math.floor(pool.remaining / rate))} روز کامل و ${fa(pool.remaining % rate)} رزرو اضافه کافی است.`}
      </p>
    </details>
  )
}
