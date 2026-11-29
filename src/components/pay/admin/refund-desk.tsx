'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from '@/components/AppLink'
import { payRefundStatuses, type PayRefundQueueItem } from '@/modules/billing/domain/pay-refund'
import { api, date, json, money } from '../client'
import { ErrorNotice, Field } from '../shared'
import s from '../Pay.module.css'
import layout from './AdminWorkspace.module.css'

type Queue = { items: PayRefundQueueItem[]; hasMore: boolean; canExecute: boolean }
const refundBlocks = {
  ASSET: 'ثبت انتقال فعلاً برای پرداخت با اعتبار ریالی در دسترس است.',
  SELF: 'رسیدگی مالی این پرداخت باید با مدیر تسویهٔ دیگری انجام شود.',
  OPERATOR: 'ثبت انتقال با مسئول رزرو این درخواست است.',
}

export default function RefundDesk() {
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('OPEN')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [loaded, setLoaded] = useState<{ key: string; data: Queue }>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const key = new URLSearchParams({ status: filter, page: String(page) }).toString()
  const data = loaded?.key === key ? loaded.data : undefined
  useEffect(() => {
    if (location.hash === '#pay-refunds') setOpen(true)
  }, [])
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    api<Queue>('/api/admin/mobocom-pay/refunds?' + key, { signal: controller.signal, cache: 'no-store' })
      .then(data => { if (!controller.signal.aborted) setLoaded({ key, data }) })
      .catch(failure => {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'دریافت صف ممکن نشد')
      })
    return () => controller.abort()
  }, [open, key, revision])

  return <details id="pay-refunds" className={layout.panel} open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>صف بازگشت وجه</summary>
    {open && <div className={s.stack}>
      <p className={s.muted}>نتیجه در فاکتور مشتری نمایش داده می‌شود. پس از رزرو، مسئول تسویه انتقال را در بانک انجام می‌دهد و شناسهٔ پیگیری را اینجا ثبت می‌کند.</p>
      <div className={s.actions}>
        <Field label="وضعیت درخواست"><select value={filter} onChange={event => { setFilter(event.target.value); setPage(1); setError(''); setMessage('') }}>
          <option value="OPEN">باز و در حال رسیدگی</option>
          <option value="ALL">همهٔ درخواست‌ها</option>
          {Object.entries(payRefundStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></Field>
        <button type="button" className={s.secondary} onClick={() => { setError(''); setMessage(''); setRevision(value => value + 1) }}>به‌روزرسانی صف</button>
      </div>
      <ErrorNotice error={error} />
      {message && <p role="status">{message}</p>}
      {!data && !error && <p role="status">در حال دریافت صف…</p>}
      {data && data.items.length === 0 && <p>درخواستی در این صفحه وجود ندارد.</p>}
      {data && data.items.length > 0 && <ul className={s.stack}>
        {data.items.map(row => <RefundRow key={row.id + ':' + row.version} row={row} canExecute={data.canExecute} onChanged={() => { setError(''); setMessage('وضعیت درخواست به‌روز شد.'); setRevision(value => value + 1) }} />)}
      </ul>}
      {data && (page > 1 || data.hasMore) && <div className={s.actions}>
        <button className={s.secondary} disabled={page === 1} type="button" onClick={() => { setError(''); setPage(page - 1) }}>صفحهٔ قبل</button>
        <span>صفحهٔ {page.toLocaleString('fa-IR')}</span>
        <button className={s.secondary} disabled={!data.hasMore} type="button" onClick={() => { setError(''); setPage(page + 1) }}>صفحهٔ بعد</button>
      </div>}
    </div>}
  </details>
}

function RefundRow({ row, onChanged, canExecute }: { row: PayRefundQueueItem; onChanged: () => void; canExecute: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const action = row.status === 'REQUESTED' ? 'review' : new FormData(event.currentTarget).get('action')
    const note = new FormData(event.currentTarget).get('note')
    setBusy(true); setError('')
    try {
      await api('/api/admin/mobocom-pay/refunds', json('PATCH', { id: row.id, version: row.version, action, note }))
      onChanged()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'تصمیم ثبت نشد')
    } finally { setBusy(false) }
  }
  return <li className={`${s.card} ${s.stack}`}>
    <div className={s.row}><strong dir="auto">{row.merchant}</strong><span>{payRefundStatuses[row.status]}</span></div>
    <p className={s.muted}>سفارش <bdi>{row.order}</bdi> · مبلغ فاکتور {money(row.amountRial)} · {date(row.createdAt)}</p>
    <p dir="auto">{row.reason}</p>
    <div><Link className={s.secondary} href={'/admin/mobocom-pay/payments?payment=' + row.paymentId}>پروندهٔ پرداخت</Link></div>
    {row.decisionNote && <p className={s.notice} dir="auto">{row.decisionNote}</p>}
    {row.execution && <p>مبلغ بازگشت وجه {money(row.execution.amountRial)} {row.execution.transferReference && <> · پیگیری <bdi>{row.execution.transferReference}</bdi> · {date(row.execution.completedAt!)}</>}</p>}
    {row.execution?.releasedAt && <p className={s.notice}>آزادسازی در {date(row.execution.releasedAt)} · <bdi>{row.releaseNote}</bdi></p>}
    {(row.status === 'READY' || row.status === 'FUNDED') && (canExecute && !row.executionBlock
      ? <RefundExecution row={row} onChanged={onChanged} />
      : <p className={s.muted}>{row.executionBlock ? refundBlocks[row.executionBlock] : 'این مرحله به دسترسی تسویه نیاز دارد.'}</p>)}
    {(row.status === 'REQUESTED' || row.status === 'REVIEWING') && <form className={s.stack} onSubmit={submit}>
      {row.status === 'REVIEWING' && <>
        <Field label="تصمیم"><select name="action"><option value="ready">آمادهٔ هماهنگی بازگشت وجه</option><option value="decline">رد درخواست</option></select></Field>
        <Field label="توضیح قابل مشاهده برای مشتری"><textarea name="note" required minLength={8} maxLength={400} rows={3} dir="auto" /></Field>
      </>}
      <div><button type="submit" className={s.button} disabled={busy}>{busy ? 'در حال ثبت…' : row.status === 'REQUESTED' ? 'شروع بررسی' : 'ثبت تصمیم'}</button></div>
      <ErrorNotice error={error} />
    </form>}
  </li>
}

function RefundExecution({ row, onChanged }: { row: PayRefundQueueItem; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [release, setRelease] = useState(false)
  const fund = row.status === 'READY'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setBusy(true); setError('')
    try {
      await api('/api/admin/mobocom-pay/refunds', json('PATCH', {
        id: row.id, version: row.version, action: fund ? 'fund' : release ? 'release' : 'complete',
        confirmed: fields.get('confirmed') === 'on', handover: fields.get('handover') === 'on', reference: fields.get('reference'),
        noTransfer: release && fields.get('confirmed') === 'on', note: fields.get('releaseNote'),
      }))
      onChanged()
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'ثبت عملیات ممکن نشد') }
    finally { setBusy(false) }
  }
  return <form className={s.stack} onSubmit={submit}>
    {!fund && <Field label="عملیات روی رزرو"><select value={release ? 'release' : 'complete'} onChange={event => { setRelease(event.target.value === 'release'); setError('') }}>
      <option value="complete">ثبت انتقال انجام‌شده</option><option value="release">آزادسازی بدون انتقال</option>
    </select></Field>}
    {!fund && !release && <Field label="شناسهٔ پیگیری انتقال بانکی"><input name="reference" dir="ltr" required minLength={6} maxLength={100} pattern="[A-Za-z0-9_\\-]{6,100}" /></Field>}
    {release && <Field label="دلیل آزادسازی برای مشتری"><textarea name="releaseNote" dir="auto" required minLength={8} maxLength={400} rows={3} /></Field>}
    <label key={release ? 'release' : 'transfer'}><input type="checkbox" name="confirmed" required /> {fund
      ? <>رزرو {money(row.amountRial)} از موجودی قابل برداشت پذیرنده را تأیید می‌کنم.</>
      : release ? 'پس از بررسی بانک تأیید می‌کنم که هیچ انتقالی انجام نشده و انتقالی در حال پردازش نیست.'
      : 'انتقال به پرداخت‌کننده انجام شده و شناسهٔ بانکی را بررسی کرده‌ام.'}</label>
    {row.requiresHandover && <label key={release ? 'release-handover' : 'transfer-handover'}><input type="checkbox" name="handover" required /> وضعیت انتقال و اقدام مسئول رزرو را تطبیق داده‌ام و مسئولیت این عملیات را می‌پذیرم.</label>}
    <div><button className={s.button} type="submit" disabled={busy}>{fund ? 'رزرو مبلغ بازگشت وجه' : release ? 'آزادسازی مبلغ رزروشده' : 'ثبت انتقال انجام‌شده'}</button></div>
    <ErrorNotice error={error} />
  </form>
}
