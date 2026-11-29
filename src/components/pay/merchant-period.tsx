'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { PayPeriodView } from '@/modules/billing/domain/pay-financial-period'
import { api, date, json, money } from './client'
import { ErrorNotice, Field } from './shared'
import s from './Pay.module.css'
import layout from './WorkspaceContent.module.css'

const tehranDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tehran' })
const endpoint = '/api/pay/financial-periods'

export default function MerchantPeriod({ from, to, selectRange }: { from: string; to: string; selectRange: (from: string, to: string) => void }) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<PayPeriodView>()
  const [revision, setRevision] = useState('')
  const [loadedRevision, setLoadedRevision] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const pendingLoad = useRef<AbortController | null>(null)
  const url = endpoint + '?' + new URLSearchParams({ from, to, ...(revision && { revision }) })
  useEffect(() => {
    if (!open || busy) return
    const controller = new AbortController()
    pendingLoad.current = controller
    api<PayPeriodView>(url, { cache: 'no-store', signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) { setData(value); setLoadedRevision(revision) } })
      .catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'دورهٔ مالی دریافت نشد') })
    return () => controller.abort()
  }, [open, url, revision, busy])
  const latest = data?.period
  const snapshot = revision ? loadedRevision === revision ? data?.selectedSnapshot : undefined : latest?.snapshot
  const eligible = to < tehranDay.format(new Date())

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!data || busy || !eligible || revision) return
    pendingLoad.current?.abort()
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await api<PayPeriodView>(endpoint, json('POST', { from, to, action: latest ? 'CORRECT' : 'CLOSE', version: latest?.version ?? 0, note }))
      setData(result); setNote('')
      setNotice(latest ? 'نسخهٔ اصلاحی ثبت شد.' : 'دورهٔ مالی بسته شد.')
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'ثبت دوره انجام نشد') }
    finally { setBusy(false) }
  }
  return <details className={layout.panel} onToggle={event => { setOpen(event.currentTarget.open); setError('') }}>
    <summary>بستن دورهٔ مالی پذیرنده</summary>
    {open && <div className={s.stack}>
      <p className={s.muted}>خلاصهٔ بازهٔ انتخاب‌شده ذخیره می‌شود. اصلاح بعدی نسخهٔ تازه‌ای می‌سازد و سابقهٔ قبلی قابل مشاهده می‌ماند.</p>
      <ErrorNotice error={error} />
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">در حال دریافت دوره…</p>}
      {revision && loadedRevision !== revision && !error && <p role="status">در حال دریافت نسخه…</p>}
      {latest && <Field label="نسخهٔ دوره"><select disabled={busy} value={revision} onChange={event => {
        setError(''); setNotice(''); setRevision(event.target.value)
      }}>
        <option value="">آخرین نسخه · {latest.version.toLocaleString('fa-IR')}</option>
        {latest.history.filter(row => row.version !== latest.version).map(row => <option key={row.version} value={row.version}>
          نسخهٔ {row.version.toLocaleString('fa-IR')} · {date(row.createdAt)}
        </option>)}
      </select></Field>}
      {snapshot && <dl className={s.priceSummary}>
        <div><dt>پرداخت‌های تأییدشده</dt><dd>{snapshot.totals.paidCount.toLocaleString('fa-IR')}</dd></div>
        <div><dt>مبلغ وصول</dt><dd>{money(snapshot.totals.receivedRial)}</dd></div>
        {snapshot.completedRefunds && <div><dt>برگشت وجه ثبت‌شده</dt><dd>{money(snapshot.completedRefunds.totalRial)} · {snapshot.completedRefunds.count.toLocaleString('fa-IR')} انتقال</dd></div>}
        {snapshot.closing.map(row => <div key={row.currency}><dt>تسویهٔ ثبت‌شده · {row.currency}</dt><dd>{row.currency === 'IRR' ? money(row.paid) : <bdi>{row.paid} USDT</bdi>}</dd></div>)}
      </dl>}
      {snapshot && <div><a className={s.secondary} href={url + '&format=snapshot'} download>دریافت نسخهٔ ذخیره‌شده (JSON)</a></div>}
      {latest && <p dir="auto">{latest.history.find(row => row.version === (revision ? Number(revision) : latest.version))?.note}</p>}
      {data && !eligible && <div className={s.actions}>
        <p className={s.notice}>برای بستن دوره، بازه‌ای انتخاب کنید که روز آخر آن گذشته باشد.</p>
        <button className={s.secondary} type="button" onClick={() => {
          const previousDay = tehranDay.format(new Date(Date.now() - 86400000))
          selectRange(previousDay, previousDay)
        }}>گزارش روز قبل</button>
      </div>}
      {data && eligible && !revision && <form className={s.stack} onSubmit={submit}>
        <Field label={latest ? 'دلیل اصلاح دورهٔ بسته‌شده' : 'توضیح بستن دوره'}><textarea dir="auto" rows={3} minLength={3} maxLength={500} required disabled={busy}
          value={note} onChange={event => setNote(event.target.value)} /></Field>
        <div><button type="submit" className={s.button} disabled={busy}>{busy ? 'در حال ثبت…' : latest ? 'ثبت نسخهٔ اصلاحی' : 'بستن این دوره'}</button></div>
      </form>}
      {data && data.recent.length > 0 && <section aria-label="دوره‌های بسته‌شدهٔ اخیر">
        <h3>دوره‌های بسته‌شدهٔ اخیر</h3>
        <div className={s.actions}>{data.recent.map(row => <button key={row.fromDay} className={s.secondary} type="button" disabled={busy || row.fromDay === from && row.toDay === to}
          onClick={() => selectRange(row.fromDay, row.toDay)}><bdi>{row.fromDay} — {row.toDay}</bdi></button>)}</div>
      </section>}
    </div>}
  </details>
}
