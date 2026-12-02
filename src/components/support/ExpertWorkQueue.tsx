'use client'

import { useState, type FormEvent } from 'react'
import { EXPERT_WORK_LIMITS, EXPERT_WORK_POLICY_FIELDS, EXPERT_WORK_VIEWS, type ExpertWorkQueue as Queue, type ExpertWorkSource, type ExpertWorkView } from '@/modules/support/domain/expert-work-sla'
import s from './ExpertWorkQueue.module.css'

const fieldLabels = { claimMinutes: 'برداشتن سفارش', replyMinutes: 'پاسخ به مشتری', deliveryMinutes: 'تحویل سفارش' }
const deadlineLabels = { claim: 'برداشتن', reply: 'پاسخ', delivery: 'تحویل', followup: 'بازبینی توقف' }
const viewLabels = { all: 'همهٔ کارهای باز', available: 'بدون مسئول', mine: 'کارهای من', waiting: 'منتظر مشتری', overdue: 'دیرکرد', followup: 'موعد پیگیری' }
const ticketLabels = { OPEN: 'منتظر پاسخ کارشناس', PENDING: 'منتظر اقدام مشتری', CLOSED: 'گفت‌وگو بسته شده' }
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })
const number = (value: number) => value.toLocaleString('fa-IR')
type Item = Queue['items'][number]

async function request<T>(url: string, method: 'GET' | 'POST' | 'PATCH' = 'GET', input?: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, {
    method, cache: 'no-store', ...(input && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error || 'ارتباط با صف رسیدگی برقرار نشد')
  return result
}

function PolicyForm({ data, busy, onSave }: { data: Queue; busy: boolean; onSave: (event: FormEvent<HTMLFormElement>) => void }) {
  return <details className={s.settings}>
    <summary>تنظیم مهلت‌های رسیدگی</summary>
    <form key={data.revision} className={s.form} onSubmit={onSave}>
      {EXPERT_WORK_POLICY_FIELDS.map(field => <label key={field}>
        <span>{fieldLabels[field]} (دقیقه)</span>
        <input className="input" name={field} type="number" min={EXPERT_WORK_LIMITS.min} max={EXPERT_WORK_LIMITS.max} defaultValue={data.policy[field]} required disabled={busy} />
      </label>)}
      <button className="btn btn-primary" type="submit" disabled={busy}>ذخیرهٔ مهلت‌ها</button>
    </form>
  </details>
}

function WorkCard({ item, manager, busy, onAssign }: { item: Item; manager: boolean; busy: boolean; onAssign: (item: Item, mode: 'take' | 'assign', target?: number | null) => void }) {
  const [target, setTarget] = useState(item.assigneeId === null ? '' : String(item.assigneeId))
  const overdue = item.deadlines.some(deadline => deadline.overdue)
  return <li className={s.item} data-overdue={overdue || undefined}>
    <div className={s.cardHead}>
      <div><a href={item.href}>{item.title}</a><p>شمارهٔ {number(item.id)} · {item.mine ? 'در کارتابل شما' : item.assignee || 'بدون مسئول'}</p></div>
      {overdue && <span className={s.tag}>دیرکرد</span>}
    </div>
    {item.ticket && <p className={s.ticket}>{ticketLabels[item.ticket]}</p>}
    <dl className={s.deadlines}>{item.deadlines.map(deadline => <div key={deadline.kind} data-overdue={deadline.overdue || undefined}>
      <dt>{deadlineLabels[deadline.kind]}{deadline.paused && ' · متوقف'}</dt>
      <dd><time dateTime={deadline.dueAt}>{date.format(new Date(deadline.dueAt))}</time></dd>
    </div>)}</dl>
    <div className={s.actions}>
      {item.assigneeId === null && <button type="button" className="btn btn-primary btn-sm" aria-label={`برداشتن سفارش ${item.title} ${number(item.id)}`} disabled={busy} onClick={() => onAssign(item, 'take')}>برداشتن سفارش</button>}
      {item.mine && <a href={item.href + '#expert-order-ticket'} className="btn btn-ghost btn-sm">{item.ticket ? 'گفت‌وگو با مشتری' : 'جزئیات و تیکت در صورت نیاز'}</a>}
    </div>
    {manager && <details className={s.assign}>
      <summary>{item.assigneeId === null ? 'سپردن به کارشناس' : 'تغییر کارشناس'}</summary>
      <form onSubmit={event => { event.preventDefault(); onAssign(item, 'assign', target ? Number(target) : null) }}>
        <label><span>کارشناس مسئول سفارش {number(item.id)}</span><select className="input" value={target} onChange={event => setTarget(event.target.value)} disabled={busy}>
          <option value="">بدون مسئول</option>
          {item.assigneeId && !item.staff?.some(person => person.id === item.assigneeId) && <option value={item.assigneeId} disabled>کارشناس فعلی در دسترس نیست</option>}
          {item.staff?.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select></label>
        <button type="submit" className="btn btn-ghost btn-sm" disabled={busy || target === String(item.assigneeId ?? '')}>ثبت واگذاری</button>
      </form>
    </details>}
  </li>
}

export default function ExpertWorkQueue({ source, onChange }: { source: ExpertWorkSource; onChange?: () => void }) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<ExpertWorkView>('all')
  const [cursors, setCursors] = useState<(number | null)[]>([null])
  const [data, setData] = useState<Queue>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const endpoint = '/api/admin/expert-work-sla?source=' + source
  const url = (view: ExpertWorkView, after?: number | null) => endpoint + '&view=' + view + (after ? '&after=' + after : '')

  async function load(nextView = view, nextCursors = cursors) {
    setBusy(true); setError('')
    try {
      setData(await request<Queue>(url(nextView, nextCursors.at(-1))))
      setView(nextView); setCursors(nextCursors)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'دریافت صف انجام نشد') }
    finally { setBusy(false) }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!data) return
    const values = new FormData(event.currentTarget)
    const policy = Object.fromEntries(EXPERT_WORK_POLICY_FIELDS.map(field => [field, Number(values.get(field))]))
    setBusy(true); setError(''); setNotice('')
    try {
      setData(await request<Queue>(url(view), 'POST', { ...policy, revision: data.revision }))
      setCursors([null]); setNotice('مهلت‌های رسیدگی ذخیره شد.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'ذخیرهٔ مهلت‌ها انجام نشد') }
    finally { setBusy(false) }
  }

  async function assign(item: Item, action: 'take' | 'assign', assigneeId?: number | null) {
    setBusy(true); setError(''); setNotice('')
    try {
      await request(endpoint, 'PATCH', { id: item.id, action, assigneeId, expectedAssigneeId: item.assigneeId })
      setNotice(action === 'take' ? 'سفارش به کارتابل شما اضافه شد.' : assigneeId === null ? 'سفارش برای واگذاری آزاد شد.' : 'کارشناس مسئول تغییر کرد.')
      onChange?.()
      await load(view, [null])
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'واگذاری سفارش انجام نشد') }
    finally { setBusy(false) }
  }

  return <section className={s.queue} aria-label="کارتابل سفارش‌های خدماتی">
    <header className={s.header}>
      <div><h2>کارتابل سفارش‌های خدماتی</h2><p>کار را بردارید، مهلت رسیدگی را ببینید و در صورت نیاز از تیکت همان سفارش پیام بدهید.</p></div>
      <button className="btn btn-ghost" type="button" aria-expanded={open} aria-controls={'expert-queue-' + source} onClick={() => {
        setOpen(!open)
        if (!open && !data && !busy) void load()
      }}>{open ? 'بستن کارتابل' : 'باز کردن کارتابل'}</button>
    </header>
    <div id={'expert-queue-' + source} className={s.content} hidden={!open} aria-busy={busy}>
      {error && <p className="sa-notice is-error" role="alert">{error}</p>}
      {notice && <p className="sa-notice is-ok" role="status">{notice}</p>}
      {busy && !data && <p role="status">در حال دریافت کارتابل…</p>}
      {data && <>
        <div className={s.filters} role="group" aria-label="فیلتر کارتابل سفارش‌ها">
          {EXPERT_WORK_VIEWS.filter(key => source === 'store' || key !== 'followup').map(key => <button key={key} type="button" className="btn btn-ghost btn-sm" aria-pressed={key === view} onClick={() => { setNotice(''); void load(key, [null]) }} disabled={busy}>{viewLabels[key]}</button>)}
        </div>
        {data.items.length ? <ul className={s.items}>{data.items.map(item =>
          <WorkCard key={item.id + ':' + item.assigneeId} item={item} manager={data.manager} busy={busy} onAssign={(row, mode, target) => void assign(row, mode, target)} />
        )}</ul> : <p className={s.empty} role="status">در این فیلتر سفارش بازی پیدا نشد.</p>}
        <div className={s.actions}>
          <button className="btn btn-ghost btn-sm" type="button" disabled={busy} onClick={() => { setNotice(''); void load() }}>تازه‌سازی صف</button>
          {cursors.length > 1 && <button className="btn btn-ghost btn-sm" type="button" disabled={busy} onClick={() => void load(view, cursors.slice(0, -1))}>صفحهٔ قبل</button>}
          {data.nextAfter && <button className="btn btn-ghost btn-sm" type="button" disabled={busy} onClick={() => void load(view, [...cursors, data.nextAfter])}>صفحهٔ بعد</button>}
        </div>
        {data.manager && <PolicyForm data={data} busy={busy} onSave={event => void save(event)} />}
      </>}
      {!data && error && <button className="btn btn-ghost" type="button" onClick={() => void load()}>تلاش دوباره</button>}
    </div>
  </section>
}
