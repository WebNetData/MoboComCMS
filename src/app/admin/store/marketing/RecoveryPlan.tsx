'use client'

import { useState } from 'react'
import { dueStep, type RecoverySettings } from '@/modules/store/domain/marketing'
import s from '@/components/Growth.module.css'

type Cart = { id: number; updatedAt: string; reminders: number; user: unknown; items: number }
const fa = (value: number) => value.toLocaleString('fa-IR')
const dateFormat = new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'})

export default function RecoveryPlan({ settings, carts }: { settings: RecoverySettings; carts: Cart[] }) {
  const [hours, setHours] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const when = new Date(now + hours * 3600000)
  const eligible = carts
    .flatMap((cart) => {
      if (!cart.user || !cart.items) return []
      const step = dueStep(settings, { updatedAt: new Date(cart.updatedAt), reminderCount: cart.reminders }, when)
      return step === null
        ? []
        : [{ id: cart.id, step, deadline: Date.parse(cart.updatedAt) + settings.maxAgeDays * 86400000 }]
    })
    .sort((a, b) => a.deadline - b.deadline)
  return (
    <section className={s.desk} data-hue="sea">
      <div className={s.head}>
        <h2>برنامهٔ بازیابی سبدها</h2>
        <button type="button" onClick={() => setNow(Date.now())}>
          به‌روز کردن ساعت
        </button>
      </div>
      {!settings.enabled ? (
        <p>بازیابی سبد در تنظیمات خاموش است.</p>
      ) : (
        <>
          <p>
            برآورد شرط زمانی برای سبدهای فیلترشده با فرض ثابت ماندن وضعیت. مبلغ، موجودی و سایر شرایط هنگام ارسال
            بررسی می‌شوند.
          </p>
          <div className={s.tools}>
            {[0, 6, 12, 24, 48].map((h) => (
              <button key={h} type="button" aria-pressed={h === hours} onClick={() => setHours(h)}>
                {h ? fa(h) + ' ساعت بعد' : 'اکنون'}
              </button>
            ))}
          </div>
          <div className={s.grid} aria-live="polite">
            <div className={s.metric}>
              <small>سبدهای رسیده به زمان یادآوری</small>
              <strong>
                {fa(eligible.length)} از {fa(carts.length)}
              </strong>
            </div>
            {settings.steps.map((step, index) => (
              <div className={s.metric} key={step.afterHours}>
                <small>
                  مرحلهٔ {fa(index + 1)} · پس از {fa(step.afterHours)} ساعت
                </small>
                <strong>{fa(eligible.filter((item) => item.step === index).length)} سبد</strong>
              </div>
            ))}
          </div>
          {!!eligible.length && (
            <details>
              <summary>نزدیک‌ترین مهلت‌های پایان بازیابی</summary>
              {eligible.slice(0, 8).map((item) => (
                <div key={item.id} className={s.row}>
                  <b>
                    سبد {fa(item.id)} · مرحلهٔ {fa(item.step + 1)}
                  </b>
                  <time dateTime={new Date(item.deadline).toISOString()}>
                    {dateFormat.format(new Date(item.deadline))}
                  </time>
                </div>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  )
}
