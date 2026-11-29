import type { PaySettlementCenter, PaySettlementCalendarItem } from '@/modules/billing/domain/pay-settlement-center'
import s from '../Pay.module.css'
import c from './SettlementCenter.module.css'
import { Badge } from '../shared'
import { money } from '../client'

const dayLabel = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'full' })
const timeLabel = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', timeStyle: 'short' })

export default function SettlementCalendar({ calendar, refresh }: { calendar: PaySettlementCenter['calendar']; refresh: () => void }) {
  const days = new Map<string, PaySettlementCalendarItem[]>()
  for (const item of calendar.items) {
    const day = dayLabel.format(new Date(item.scheduledFor))
    const items = days.get(day)
    if (items) items.push(item)
    else days.set(day, [item])
  }
  return <section className={`${s.card} ${s.stack}`} aria-labelledby="pay-settlement-calendar">
    <div className={c.calendarHeader}>
      <div><h3 id="pay-settlement-calendar">تقویم تسویه</h3><p className={s.muted}>درخواست‌های بازِ زمان‌دار به وقت تهران</p></div>
      <button type="button" className={s.secondary} onClick={refresh}>به‌روزرسانی تقویم و موجودی</button>
    </div>
    {!days.size && <p>درخواست تسویهٔ زمان‌دارِ باز ندارید.</p>}
    {calendar.hasMore && <p className={s.notice}>۱۰۰ درخواست اول نمایش داده می‌شود. همهٔ درخواست‌ها در فهرست تسویه‌ها در دسترس‌اند.</p>}
    {[...days].map(([day, items]) => <div className={c.calendarDay} key={day}>
      <h4>{day}</h4>
      <ul className={s.stack}>{items.map(item => <li className={c.calendarEntry} key={item.id}>
        <time dateTime={item.scheduledFor}>{timeLabel.format(new Date(item.scheduledFor))}</time>
        <strong className={c.calendarAmount}>{item.currency === 'IRR' ? money(item.amount) : <bdi>{item.amount} {item.currency}</bdi>}</strong>
        <Badge value={item.status} />
        {item.overdue && <span className={s.muted}>زمان برنامه رسیده است</span>}
        <a className={s.secondary} href={`/api/pay/settlement-receipt?id=${encodeURIComponent(item.id)}&format=html`}>گزارش درخواست</a>
      </li>)}</ul>
    </div>)}
  </section>
}
