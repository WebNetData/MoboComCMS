import { useEffect, useState, type FormEvent } from 'react'
import JalaliDateInput from '@/components/date/JalaliDateInput'
import Link from '@/components/AppLink'
import type { DailyBankEntry, PayDiscrepancyCaseView, PayDiscrepancyKind, PayDiscrepancyQueue } from '@/modules/billing/domain/pay-reconciliation-day'
import { jalaliDayLabel } from '@/shared/time/jalali'
import { api, json, money } from '../client'
import { Field } from '../shared'
import s from '../Pay.module.css'
import layout from '../WorkspaceContent.module.css'
import styles from './DiscrepancyCases.module.css'

export const discrepancyEndpoint = '/api/admin/mobocom-pay/discrepancy-cases'
export type DiscrepancySelection = { kind: PayDiscrepancyKind; day: string; entry: DailyBankEntry; title: string }

const titles: Record<PayDiscrepancyKind, string> = {
  NO_EVIDENCE: 'پرداخت بدون مدرک بانکی',
  AMOUNT_MISMATCH: 'مغایرت مبلغ',
  UNLINKED_BANK: 'واریز بانک بدون تطبیق',
  UNLINKED_SMS: 'پیامک واریز بدون تطبیق',
  DATE_SHIFT: 'اختلاف روز واریز و تأیید',
  BANK_ATTESTED: 'مدرک بانکی بدون تطبیق نهایی',
}

const evidenceClock = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'short', timeStyle: 'short' })

function Evidence({ entry }: { entry: DailyBankEntry }) {
  return <div className={styles.evidence}>
    <strong>{entry.bank}</strong>
    {entry.paymentId && <Link href={'/admin/mobocom-pay/payments?payment=' + encodeURIComponent(entry.paymentId)}>پرداخت <bdi>{entry.order || entry.paymentId}</bdi></Link>}
    {entry.invoice && <span>فاکتور <bdi>{entry.invoice}</bdi></span>}
    {entry.expected !== null && <span>ثبت‌شده <bdi>{money(entry.expected)}</bdi></span>}
    {entry.observed !== null && <span>مدرک {entry.source === 'SMS' ? 'پیامک' : 'بانک'} <bdi>{money(entry.observed)}</bdi></span>}
    <time dateTime={entry.at}>{evidenceClock.format(new Date(entry.at))}</time>
    {entry.evidenceAt && <span>زمان مدرک <time dateTime={entry.evidenceAt}>{evidenceClock.format(new Date(entry.evidenceAt))}</time></span>}
    {entry.reference && <span>پیگیری <bdi>{entry.reference}</bdi></span>}
    {entry.source && <Link href={entry.source === 'SMS' ? '/admin/mobocom-pay/reconciliation' : '/admin/mobocom-pay/bank-events'}>سوابق {entry.source === 'SMS' ? 'تطبیق پیامک' : 'بانک'}</Link>}
  </div>
}

function CaseEditor({ selection, row, queue, onSaved }: {
  selection: DiscrepancySelection
  row: PayDiscrepancyCaseView | null
  queue: PayDiscrepancyQueue
  onSaved: (message: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const mayResolve = row?.status === 'OPEN' && (queue.fullAdmin || row.assigneeId === queue.actorId)
  const activeAssignee = queue.staff.some(person => person.id === row?.assigneeId)
  async function submit(event: FormEvent<HTMLFormElement>, action: 'ASSIGN' | 'RESOLVE') {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await api(discrepancyEndpoint, json('POST', {
        action, id: row?.id, version: row?.version, kind: selection.kind, day: selection.day, sourceId: selection.entry.id,
        assigneeId: Number(data.get('assignee')), dueDay: data.get('dueDay'), result: data.get('result'),
      }))
      onSaved(action === 'RESOLVE' ? 'نتیجهٔ بررسی ثبت شد.' : 'مسئول و مهلت پرونده ثبت شد.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'ذخیرهٔ پرونده ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }
  return <div className={styles.editor}>
    <div><h3>{selection.title}</h3><p>روز گزارش {jalaliDayLabel(row?.day ?? selection.day)}</p></div>
    <Evidence entry={row?.evidence ?? selection.entry} />
    {error && <p role="alert" className={s.notice}>{error}</p>}
    {row?.status === 'RESOLVED' ? <div><h4>نتیجهٔ بررسی</h4><p className={styles.result}>{row.result}</p></div> : <>
      <form className={styles.form} onSubmit={event => void submit(event, 'ASSIGN')}>
        <Field label="مسئول پیگیری">
          <select aria-label="مسئول پیگیری" name="assignee" required defaultValue={activeAssignee ? row?.assigneeId : row ? '' : queue.actorId}>
            <option value="" disabled>انتخاب کارشناس</option>
            {queue.staff.map(person => <option key={person.id} value={person.id}>{person.name || 'کارشناس ' + person.id.toLocaleString('fa-IR')}</option>)}
          </select>
        </Field>
        <Field label="مهلت پیگیری"><JalaliDateInput aria-label="مهلت پیگیری" name="dueDay" defaultValue={row?.dueDay ?? queue.today} required /></Field>
        <button className={s.button} disabled={busy} type="submit">ذخیرهٔ واگذاری</button>
      </form>
      {mayResolve && <form className={styles.form} onSubmit={event => void submit(event, 'RESOLVE')}>
        <Field label="نتیجهٔ بررسی"><textarea aria-label="نتیجهٔ بررسی" name="result" rows={3} maxLength={1000} required /></Field>
        <button className={s.secondary} disabled={busy} type="submit">ثبت نتیجه و بستن پرونده</button>
      </form>}
    </>}
  </div>
}

export default function DiscrepancyCases({ selection, select }: {
  selection: DiscrepancySelection | null
  select: (selection: DiscrepancySelection | null) => void
}) {
  const [status, setStatus] = useState<'OPEN' | 'RESOLVED'>('OPEN')
  const [offset, setOffset] = useState(0)
  const [version, setVersion] = useState(0)
  const [queue, setQueue] = useState<PayDiscrepancyQueue>()
  const [selected, setSelected] = useState<PayDiscrepancyCaseView | null>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    const load = async () => {
      setQueue(undefined)
      setSelected(undefined)
      setError('')
      try {
        const [list, item] = await Promise.all([
          api<PayDiscrepancyQueue>(discrepancyEndpoint + '?' + new URLSearchParams({ status, offset: String(offset) }), options),
          selection ? api<{ selected: PayDiscrepancyCaseView | null }>(discrepancyEndpoint + '?' + new URLSearchParams({ kind: selection.kind, sourceId: selection.entry.id }), options) : null,
        ])
        if (!controller.signal.aborted) {
          setQueue(list)
          setSelected(item?.selected ?? null)
          if (list.rows.length === 0 && offset > 0) setOffset(0)
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'دریافت پرونده‌ها ناموفق بود.')
      }
    }
    void load()
    return () => controller.abort()
  }, [status, offset, selection, version])
  return <section className={layout.panel} aria-labelledby="pay-discrepancy-title">
    <div className={layout.sectionHead}><div>
      <h2 id="pay-discrepancy-title" tabIndex={-1}>پرونده‌های مغایرت</h2>
      <p>مسئول، مهلت و نتیجهٔ بررسی مغایرت‌های بانکی در همهٔ روزها</p>
    </div></div>
    <div className={s.actions}>
      <button className={status === 'OPEN' ? s.button : s.secondary} type="button" aria-pressed={status === 'OPEN'} onClick={() => { setStatus('OPEN'); setOffset(0) }}>در حال پیگیری</button>
      <button className={status === 'RESOLVED' ? s.button : s.secondary} type="button" aria-pressed={status === 'RESOLVED'} onClick={() => { setStatus('RESOLVED'); setOffset(0) }}>بسته‌شده</button>
    </div>
    {notice && <p role="status" className={s.notice}>{notice}</p>}
    {error && <div className={s.actions}><p role="alert" className={s.notice}>{error}</p><button type="button" className={s.secondary} onClick={() => setVersion(value => value + 1)}>بارگذاری دوباره</button></div>}
    {!queue && !error && <p role="status">در حال دریافت پرونده‌ها…</p>}
    {selection && queue && selected !== undefined && <CaseEditor key={selection.entry.id + ':' + selection.kind + ':' + (selected?.version ?? 0)} selection={selection} row={selected} queue={queue} onSaved={message => {
      setNotice(message)
      setVersion(value => value + 1)
    }} />}
    {queue && queue.rows.length === 0 && <p className={styles.muted}>{status === 'OPEN' ? 'پروندهٔ بازی ثبت نشده است. برای واگذاری، یک مورد از تطبیق بانکی روزانه انتخاب کنید.' : 'پروندهٔ بسته‌شده‌ای ثبت نشده است.'}</p>}
    {Boolean(queue?.rows.length) && <ul className={styles.list}>{queue?.rows.map(row => <li key={row.id} className={styles.row}>
      <div><strong>{titles[row.kind]}</strong><p>{jalaliDayLabel(row.day)} · مهلت {jalaliDayLabel(row.dueDay)} · {queue.staff.find(person => person.id === row.assigneeId)?.name || 'کارشناس ' + row.assigneeId.toLocaleString('fa-IR')}{row.status === 'OPEN' && row.dueDay < queue.today && <strong className={styles.overdue}> · از مهلت گذشته</strong>}</p>
      <Evidence entry={row.evidence} /></div>
      <button type="button" className={s.secondary} onClick={() => { select({ kind: row.kind, day: row.day, entry: row.evidence, title: titles[row.kind] }); document.getElementById('pay-discrepancy-title')?.focus() }}>جزئیات پرونده</button>
    </li>)}</ul>}
    {(offset > 0 || queue?.nextOffset != null) && <div className={s.actions}>
      <button type="button" className={s.secondary} disabled={offset === 0 || !queue} onClick={() => setOffset(Math.max(0, offset - 25))}>صفحهٔ قبل</button>
      <button type="button" className={s.secondary} disabled={queue?.nextOffset == null} onClick={() => setOffset(queue?.nextOffset ?? 0)}>صفحهٔ بعد</button>
    </div>}
  </section>
}
