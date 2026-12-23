'use client'

import { useRef, useState, type FormEvent } from 'react'
import Icon from '@/components/site/Icon'
import { moment } from '@/app/dashboard/services/shared'
import type { DomainDnsState, NameserverObservation } from '@/modules/hosting/domain/nameserver-state'

function Nameservers({ values }: { values: string[] }) {
  return <ul className="hs-specs" role="list">
    {values.map(value => <li key={value}><bdi>{value}</bdi></li>)}
  </ul>
}

function Observation({ data }: { data: NameserverObservation }) {
  return <div className="mt-3">
    <h3>پاسخ استعلام DNS</h3>
    <Nameservers values={data.nameservers} />
    {data.matches !== null && <p>
      {data.comparedWith === 'pending' ? 'درخواست در انتظار' : 'نیم‌سرورهای ثبت‌شده'} در پاسخ استعلام
      {data.matches ? ' دیده شدند.' : ' دیده نشدند.'}
    </p>}
    <p className="hs-renew-due">
      <time dateTime={data.checkedAt}>{moment.format(new Date(data.checkedAt))}</time>
      {' · '}پاسخ این استعلام ممکن است از کش DNS باشد.
    </p>
  </div>
}

export default function DomainNameserverPanel({ domainId, dns, onSaved }: {
  domainId: number; dns: DomainDnsState; onSaved: (message: string) => void
}) {
  const [input, setInput] = useState(() => (dns.pending?.nameservers ?? dns.recorded ?? []).join('\n'))
  const [pending, setPending] = useState<'save' | 'check' | null>(null)
  const [error, setError] = useState('')
  const [observation, setObservation] = useState<NameserverObservation | null>(null)
  const inFlight = useRef(false)

  async function submit(mode: 'save' | 'check') {
    if (inFlight.current) return
    inFlight.current = true
    setPending(mode)
    setError('')
    setObservation(null)
    try {
      const body = mode === 'save' ? { action: 'nameservers', nameservers: input } : { action: 'check-nameservers' }
      const response = await fetch(`/api/hosting/domains/${domainId}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const result = await response.json()
      if (!response.ok) {
        setError(typeof result?.error === 'string' ? result.error : 'دریافت پاسخ ممکن نشد.')
        return
      }
      if (mode === 'check') setObservation(result)
      else onSaved(result.requestId === null ? 'این نیم‌سرورها از قبل ثبت شده‌اند.' : 'درخواست تغییر نیم‌سرورها ثبت شد.')
    } catch {
      setError('ارتباط با سرور برقرار نشد.')
    } finally {
      inFlight.current = false
      setPending(null)
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    void submit('save')
  }

  return <section className="hs-panel" aria-labelledby="dx-ns">
    <h2 id="dx-ns"><Icon name="server" size={18} />نیم‌سرورها</h2>
    <h3>نیم‌سرورهای ثبت‌شده</h3>
    {dns.recorded?.length ? <Nameservers values={dns.recorded} />
      : <p className="hs-renew-due">{dns.recorded === null ? 'تنظیم جاری پیش از درخواست قبلی ثبت نشده است.' : 'هنوز نیم‌سروری ثبت نشده است.'}</p>}
    {dns.pending && <div className="mt-3">
      <h3>درخواست در انتظار اعمال</h3>
      {dns.pending.nameservers.length > 0 && <Nameservers values={dns.pending.nameservers} />}
      {dns.pending.registrarStatus && <p className="hs-renew-due">
        {dns.pending.registrarStatus === 'FAILED' ? 'اعمال خودکار انجام نشد. کارشناس درخواست را بررسی می‌کند.'
          : ['UNKNOWN', 'BLOCKED'].includes(dns.pending.registrarStatus) ? 'نتیجهٔ ثبت‌کننده در دست بررسی است.'
            : 'در انتظار پاسخ ثبت‌کننده'}
      </p>}
    </div>}
    <form onSubmit={save} className="mt-3">
      <label className="hs-field"><span className="hs-field-label">هر نیم‌سرور در یک خط (۲ تا ۶ مورد)</span>
        <textarea className="input" dir="ltr" rows={4} required maxLength={1600} spellCheck={false}
          value={input} placeholder={'ns1.example.com\nns2.example.com'} onChange={event => setInput(event.target.value)} />
      </label>
      <div className="hs-more">
        <button type="submit" className="btn btn-primary" aria-disabled={pending !== null}>
          {pending === 'save' ? 'در حال ثبت درخواست…' : 'ثبت درخواست تغییر'}
        </button>
        <button type="button" className="btn btn-ghost" aria-disabled={pending !== null} onClick={() => void submit('check')}>
          {pending === 'check' ? 'در حال استعلام…' : 'استعلام نیم‌سرورها'}
        </button>
      </div>
    </form>
    <div aria-live="polite">{observation && <Observation data={observation} />}</div>
    {error && <p className="hs-error" role="alert">{error}</p>}
  </section>
}
