'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import { DOMAIN_STATUS, type DomainStatus } from '@/modules/hosting/domain/domains'
import type { DomainDnsState, NameserverRequest } from '@/modules/hosting/domain/nameserver-state'
import { DNS_RECORD_ACTION, type DnsRecordChange, type DnsRecordEvidence, type DnsRecordRequest } from '@/modules/hosting/domain/dns-records'
import DnsRecordSummary from '@/components/hosting/workspace/dns-record-summary'
import { Notice, Pager, fa, faDate, send, useJson } from '../../store/shared'
import { HostingShell, toman } from '../shared'
import DnsRecordReadback from './DnsRecordReadback'

type Action = { id: number; kind: string; status: string; actor: string; detail: string; createdAt: string; dnsRecordChange?: DnsRecordChange; dnsRecordNote?: string; dnsRecordEvidence?: DnsRecordEvidence }
type Row = { id: number; name: string; display: string; status: string; kind: string; years: number; renewMinor: string; expiresAt: string | null; createdAt: string; handle: string; hasAuthCode: boolean; nameservers: string[]; dns?: DomainDnsState; pendingDnsRecord?: DnsRecordRequest | null; canObserveDnsRecord?: boolean; canQueueNameservers?: boolean; nameserverAutomation?: { id: string; status: string } | null; autoRenew: boolean; user: { email: string; name: string | null }; actions: Action[] }
type Data = { domains: Row[]; page: number; pages: number; total: number; tasks: number }
const ACTION: Record<string, string> = { REGISTER: 'ثبت', TRANSFER: 'انتقال', RENEW: 'تمدید در رجیستری', NAMESERVERS: 'نیم‌سرورها', [DNS_RECORD_ACTION]: 'رکورد DNS', AUTHCODE: 'کد انتقال', CANCEL: 'لغو', NOTE: 'یادداشت', EXPIRE: 'انقضا' }

export default function HostingDomainsPage() {
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const { data, error, reload } = useJson<Data>(`/api/admin/hosting/domains?status=${status}&q=${encodeURIComponent(query)}&page=${page}`)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<number | null>(null)

  async function run(body: Record<string, unknown>, done: string) {
    setBusy(true)
    const result = await send('/api/admin/hosting/domains', 'POST', body)
    setBusy(false)
    setNotice(result.ok ? { tone: 'ok', text: done } : { tone: 'error', text: result.error })
    if (result.ok) void reload()
  }
  const complete = (row: Row) => {
    const expiresAt = window.prompt(`«${row.display}» در رجیستری ${row.kind === 'TRANSFER' ? 'منتقل' : 'ثبت'} شد؟\nتاریخ انقضا (YYYY-MM-DD، خالی = ${fa(row.years)} سال از امروز):`, '')
    if (expiresAt === null) return
    void run({ op: 'complete', id: row.id, expiresAt: expiresAt.trim() || undefined }, 'دامنه فعال شد و به مشتری اطلاع داده شد.')
  }
  const cancel = (row: Row) => {
    const reason = window.prompt(`سفارش «${row.display}» لغو و مبلغ به کیف پول مشتری برگردد؟\nدلیل برای مشتری:`, 'دامنه پیش از ثبت گرفته شد')
    if (reason === null) return
    void run({ op: 'cancel', id: row.id, reason }, 'سفارش لغو شد و مبلغ برگشت.')
  }
  const task = (action: Action) => {
    const prompt = action.kind === 'AUTHCODE'
      ? 'کد انتقال را برای نمایش خصوصی در صفحهٔ دامنه وارد کنید. اگر ثبت‌کننده کد را مستقیماً به مالک تحویل داده، این کادر را خالی بگذارید.'
      : `«${action.detail}» انجام شد؟ یادداشت برای مشتری (اختیاری):`
    const note = window.prompt(prompt, '')
    if (note === null) return
    void run({ op: 'complete-task', id: action.id, note }, 'انجام شد و به مشتری اطلاع داده شد.')
  }
  const confirmNameservers = (domain: Row, request: NameserverRequest) => {
    const note = window.prompt(`اعمال نیم‌سرورهای زیر برای «${domain.display}» در ثبت‌کننده انجام شد؟\n${request.nameservers.join('\n')}\nیادداشت برای مشتری (اختیاری)`, '')
    if (note === null) return
    void run({ op: 'complete-task', id: request.id, note }, 'اعمال نیم‌سرورها ثبت شد.')
  }
  const sendNameservers = (domain: Row, request: NameserverRequest) => {
    if (!window.confirm(`این فهرست در ثبت‌کننده جایگزین نیم‌سرورهای «${domain.display}» شود؟\n${request.nameservers.join('\n')}`)) return
    void run({ op: 'queue-nameservers', id: request.id }, 'درخواست برای ارسال به Joker در صف قرار گرفت.')
  }
  const reviewRecord = (domain: Row, request: DnsRecordRequest, decision: 'applied' | 'rejected') => {
    const applied = decision === 'applied'
    const note = window.prompt(applied
      ? `تغییر نمایش‌داده‌شده برای «${domain.display}» در سرویس DNS اعمال شد؟ یادداشت اختیاری`
      : `دلیل رد تغییر رکورد DNS برای «${domain.display}»`, '')
    if (note === null) return
    void run({ op: 'review-dns-record', id: request.id, decision, note }, applied ? 'اعمال رکورد DNS تأیید شد.' : 'رد درخواست DNS ثبت شد.')
  }
  const confirmRecord = (domain: Row, request: DnsRecordRequest) => {
    const note = window.prompt(`مطابقت رکورد «${domain.display}» با پیکربندی فعلی Joker بررسی و در صورت تأیید ثبت شود؟ یادداشت اختیاری`, '')
    if (note === null) return
    void run({ op: 'confirm-dns-record', id: request.id, note }, 'مطابقت رکورد با Joker تأیید و ثبت شد.')
  }

  return <HostingShell title="دامنه‌ها" hint="سفارش‌های ثبت و انتقال، تمدید و درخواست‌های مشتری.">
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
    <section className="sa-card" aria-label="فهرست دامنه‌ها">
      <div className="hx-filters">
        <div className="hx-choice" role="group" aria-label="وضعیت"><div>
          {[['', `همه${data ? ` (${fa(data.total)})` : ''}`], ['TASKS', `کارهای رجیستری${data?.tasks ? ` (${fa(data.tasks)})` : ''}`], ...Object.entries(DOMAIN_STATUS).map(([id, item]) => [id, item.label])].map(([id, label]) => <label key={id} className={status === id ? 'is-on' : ''}><input type="radio" name="status" checked={status === id} onChange={() => { setStatus(id); setPage(1) }} /><span>{label}</span></label>)}
        </div></div>
        <form role="search" onSubmit={(event) => { event.preventDefault(); setQuery(q); setPage(1) }}><input className="input" type="search" aria-label="جست‌وجو" placeholder="دامنه، ایمیل یا شناسهٔ ایرنیک" value={q} onChange={(event) => setQ(event.target.value)} /></form>
      </div>
      {data && !data.domains.length && <div className="hx-empty"><h2>{status || query ? 'دامنه‌ای با این شرایط نیست' : 'هنوز دامنه‌ای سفارش داده نشده است'}</h2></div>}
      {data && data.domains.length > 0 && <div className="sa-table-wrap"><table className="sa-table">
        <thead><tr><th>دامنه</th><th>مشتری</th><th>انقضا</th><th>وضعیت</th><th><span className="sr-only">عملیات</span></th></tr></thead>
        <tbody>{data.domains.map((row) => {
          const state = DOMAIN_STATUS[row.status as DomainStatus]
          const waiting = row.actions.filter((action) => action.status === 'WAITING' && !['REGISTER', 'TRANSFER', 'NAMESERVERS', DNS_RECORD_ACTION].includes(action.kind))
          const pendingDns = row.dns?.pending
          const pendingRecord = row.pendingDnsRecord
          const registrar = row.nameserverAutomation
          return [<tr key={row.id}>
            <td><b dir="ltr">{row.display}</b><div className="hx-spec">{row.kind === 'TRANSFER' ? 'انتقال' : `ثبت ${fa(row.years)} ساله`} · تمدید {toman(row.renewMinor)}{row.handle ? ` · ${row.handle}` : ''}{row.hasAuthCode ? ' · کد انتقال دارد' : ''}</div></td>
            <td><span dir="ltr">{row.user.email}</span></td>
            <td>{row.expiresAt ? faDate(row.expiresAt) : '—'}</td>
            <td><span className={`sa-state ${state?.tone || ''}`}>{state?.label || row.status}</span>{waiting.map((action) => <div key={action.id} className="hx-task"><span>{action.detail}</span><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => task(action)}>انجام شد</button></div>)}
              {pendingDns && <div className="hx-task">
                <span>نیم‌سرورهای درخواستی <bdi>{pendingDns.nameservers.join(' · ')}</bdi></span>
                {registrar && <Link href="/admin/hosting/operations" className="btn btn-ghost btn-sm">
                  {registrar.status === 'FAILED' ? 'درخواست ناموفق در مرکز عملیات' : 'پیگیری در مرکز عملیات'}
                </Link>}
                {!registrar && row.canQueueNameservers && <button type="button" className="btn btn-primary btn-sm"
                  disabled={busy || !pendingDns.nameservers.length}
                  onClick={() => sendNameservers(row, pendingDns)}>ارسال به Joker</button>}
                {(!registrar || registrar.status === 'FAILED') && <button type="button" className="btn btn-ghost btn-sm"
                  disabled={busy || !pendingDns.nameservers.length}
                  onClick={() => confirmNameservers(row, pendingDns)}>تأیید اعمال نیم‌سرورها</button>}
              </div>}
              {pendingRecord && <div className="hx-task">
                <DnsRecordSummary change={pendingRecord.change} />
                {row.canObserveDnsRecord && <>
                  <DnsRecordReadback key={pendingRecord.id} requestId={pendingRecord.id} />
                  <button type="button" className="btn btn-primary btn-sm" disabled={busy || row.status !== 'ACTIVE'}
                    onClick={() => confirmRecord(row, pendingRecord)}>تأیید با استعلام Joker</button>
                </>}
                <button type="button" className="btn btn-primary btn-sm" disabled={busy || row.status !== 'ACTIVE'}
                  onClick={() => reviewRecord(row, pendingRecord, 'applied')}>تأیید اعمال رکورد DNS</button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                  onClick={() => reviewRecord(row, pendingRecord, 'rejected')}>رد درخواست DNS</button>
              </div>}
            </td>
            <td><div className="hx-actions">
              {row.status === 'PENDING' && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => complete(row)}>{row.kind === 'TRANSFER' ? 'انتقال انجام شد' : 'ثبت شد'}</button>}
              {row.status === 'PENDING' && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => cancel(row)}>لغو و برگشت وجه</button>}
              <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open === row.id} onClick={() => setOpen(open === row.id ? null : row.id)}>تاریخچه</button>
            </div></td>
          </tr>,
          open === row.id && <tr key={`${row.id}-h`} className="hx-history-row"><td colSpan={5}>
            {row.dns?.recorded === null ? <p className="hx-spec">تنظیم جاری پیش از درخواست قبلی ثبت نشده است.</p>
              : (row.dns?.recorded ?? row.nameservers).length > 0 && <p className="hx-spec">نیم‌سرورهای ثبت‌شده <bdi>{(row.dns?.recorded ?? row.nameservers).join(' · ')}</bdi></p>}
            <ol className="hx-history">{row.actions.map((action) => <li key={action.id}>
              <b>{ACTION[action.kind] || action.kind}</b> <span className="hx-spec">
                {action.actor === 'STAFF' ? 'کارشناس' : action.actor === 'CUSTOMER' ? 'مشتری' : 'سیستم'} · {faDate(action.createdAt, true)}
                {action.status === 'WAITING' ? ' · در انتظار' : action.status === 'FAILED' ? ' · ناموفق' : ''}
              </span>
              {action.dnsRecordChange ? <DnsRecordSummary change={action.dnsRecordChange} note={action.dnsRecordNote} evidence={action.dnsRecordEvidence} /> : action.detail && <div className="hx-spec">{action.detail}</div>}
            </li>)}</ol>
          </td></tr>]
        })}</tbody>
      </table></div>}
      {data && <Pager page={data.page} pages={data.pages} onPage={setPage} />}
    </section>
  </HostingShell>
}
