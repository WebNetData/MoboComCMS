'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import type { ClubPrize } from '@/modules/store/domain/marketing'
import s from '@/components/Growth.module.css'

export type PrizeOffer = ClubPrize & { earned: number; remaining: number; claimed: boolean; days: number }
const format = (n: number) => n.toLocaleString('fa-IR')

export function PrizeShop({
  items,
  balance,
  onRefresh,
}: {
  items: PrizeOffer[]
  balance: number
  onRefresh: () => Promise<void>
}) {
  const [selected, select] = useState<PrizeOffer | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, report] = useState('')
  if (!items.length) return null
  async function claim({ id, points, toman, days }: PrizeOffer) {
    if (busy) return
    setBusy(true)
    report('')
    try {
      const response = await fetch('/api/store/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'prize', id, points, toman, days }),
      })
      const result = await response.json()
      report(
        response.ok
          ? result.issued
            ? 'کارت در «کارت‌های هدیهٔ من» آماده است.'
            : 'این جایزه را قبلاً دریافت کرده‌اید.'
          : result.error || 'دریافت جایزه انجام نشد.',
      )
    } catch {
      report('پاسخ دریافت نشد. کارت‌های هدیه را بررسی کنید.')
    } finally {
      select(null)
      await onRefresh()
      setBusy(false)
    }
  }
  return (
    <section className={s.desk} data-hue="iris">
      <div className={s.head}>
        <h2>فروشگاه جوایز</h2>
        <Link href="/dashboard/gift-cards" className={s.link}>
          کارت‌های هدیهٔ من
        </Link>
      </div>
      <p>از هر جایزه یک کارت هدیه می‌توانید بگیرید. موجودی شما {format(balance)} امتیاز است.</p>
      <div className={s.grid}>
        {items.map((p) => {
          const need = p.purchases - p.earned
          const reason = p.claimed
            ? 'دریافت شد'
            : !p.remaining
              ? 'تمام شد'
              : need > 0
                ? format(need) + ' خرید امتیازدار دیگر'
                : balance < p.points
                  ? format(p.points - balance) + ' امتیاز دیگر'
                  : ''
          return (
            <article className={s.metric} key={p.id}>
              <h3>{p.name}</h3>
              <strong>{format(p.toman)} تومان</strong>
              <p>
                {format(p.remaining)} کارت باقی مانده · {p.days ? format(p.days) + ' روز اعتبار' : 'بدون انقضا'}
              </p>
              <p>
                خریدهای امتیازدار شما {format(p.earned)} از {format(p.purchases)}
              </p>
              {selected === p && !reason ? (
                <div className={s.tools}>
                  <button className={s.primary} type="button" disabled={busy} onClick={() => void claim(p)}>
                    تأیید کسر {format(p.points)} امتیاز
                  </button>
                  <button type="button" disabled={busy} onClick={() => select(null)}>
                    انصراف
                  </button>
                </div>
              ) : (
                <button type="button" disabled={!!reason || busy} onClick={() => select(p)}>
                  {reason || 'دریافت با ' + format(p.points) + ' امتیاز'}
                </button>
              )}
            </article>
          )
        })}
      </div>
      <p role="status">{message}</p>
    </section>
  )
}

export function PrizeEditor({ items, onChange }: { items: ClubPrize[]; onChange: (items: ClubPrize[]) => void }) {
  const fields = {
    points: 'هزینه به امتیاز',
    toman: 'ارزش کارت به تومان',
    stock: 'سقف کل صدور',
    purchases: 'حداقل خرید امتیازدار',
  }
  return (
    <fieldset className="sa-fieldset">
      <legend>فروشگاه جوایز</legend>
      <p className="sa-hint">
        هر جایزه یک بار برای هر عضو صادر می‌شود. سقف شامل کارت‌های صادرشده است. حذف جایزه کارت‌های قبلی را باطل نمی‌کند.
        خرید امتیازدار حتی پس از مرجوعی در شمارش می‌ماند.
      </p>
      {items.map((p) => {
        const patch = (change: Partial<ClubPrize>) =>
          onChange(items.map((i) => (i.id === p.id ? { ...i, ...change } : i)))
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
