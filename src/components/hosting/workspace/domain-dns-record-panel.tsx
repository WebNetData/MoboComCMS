'use client'

import { useRef, useState, type FormEvent } from 'react'
import { DNS_RECORD_OPERATIONS, DNS_RECORD_TYPES, type DnsRecordOperation, type DnsRecordRequest, type DnsRecordType } from '@/modules/hosting/domain/dns-records'
import DnsRecordSummary from './dns-record-summary'

function RecordValue({ field, mx }: { field: 'expected' | 'proposed'; mx: boolean }) {
  return <>
    <label className="hs-field"><span className="hs-field-label">{field === 'expected' ? 'مقدار فعلی مورد انتظار' : 'مقدار درخواستی'}</span>
      <input className="input" name={field} dir="auto" required maxLength={255} spellCheck={false} />
    </label>
    {mx && <label className="hs-field"><span className="hs-field-label">{field === 'expected' ? 'اولویت فعلی' : 'اولویت درخواستی'}</span>
      <input className="input" name={field + 'Priority'} dir="ltr" type="number" min={0} max={65535} required defaultValue={10} />
    </label>}
  </>
}

export default function DomainDnsRecordPanel({ domainId, pending, onSaved }: {
  domainId: number
  pending: DnsRecordRequest | null
  onSaved: (message: string) => void
}) {
  const [operation, setOperation] = useState<DnsRecordOperation>('add')
  const [type, setType] = useState<DnsRecordType>('A')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || pending) return
    const form = new FormData(event.currentTarget)
    const value = (field: 'expected' | 'proposed') => ({
      value: form.get(field),
      ...(type === 'MX' ? { priority: Number(form.get(field + 'Priority')) } : {}),
    })
    const change = {
      operation, type, label: form.get('label'),
      expected: operation === 'add' ? null : value('expected'),
      proposed: operation === 'remove' ? null : { ...value('proposed'), ttl: Number(form.get('ttl')) },
    }
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/hosting/domains/${domainId}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'dns-record', change }),
      })
      const data = await response.json()
      if (!response.ok) setError(typeof data?.error === 'string' ? data.error : 'ثبت درخواست ممکن نشد.')
      else onSaved('درخواست رکورد DNS برای بررسی کارشناس ثبت شد.')
    } catch {
      setError('ارتباط با سرور برقرار نشد.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return <section className="hs-panel" aria-labelledby="dx-dns-records">
    <h2 id="dx-dns-records">رکوردهای DNS</h2>
    {pending ? <div>
      <p>در انتظار بررسی کارشناس</p>
      <DnsRecordSummary change={pending.change} />
    </div> : <details>
      <summary>درخواست تغییر رکورد</summary>
      <form className="grid gap-3 mt-3" onSubmit={submit} aria-busy={busy}>
        <label className="hs-field"><span className="hs-field-label">عملیات رکورد</span>
          <select className="input" value={operation} onChange={event => setOperation(event.target.value as DnsRecordOperation)}>
            {Object.entries(DNS_RECORD_OPERATIONS).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
        <label className="hs-field"><span className="hs-field-label">نوع رکورد</span>
          <select className="input" value={type} onChange={event => setType(event.target.value as DnsRecordType)}>
            {DNS_RECORD_TYPES.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="hs-field"><span className="hs-field-label">نام نسبی رکورد (برای ریشه @)</span>
          <input className="input" name="label" dir="ltr" required maxLength={253} spellCheck={false} placeholder="www" />
        </label>
        {operation !== 'add' && <RecordValue key={`expected:${type}`} field="expected" mx={type === 'MX'} />}
        {operation !== 'remove' && <>
          <RecordValue key={`proposed:${type}`} field="proposed" mx={type === 'MX'} />
          <label className="hs-field"><span className="hs-field-label">TTL به ثانیه</span>
            <input className="input" name="ttl" dir="ltr" type="number" min={60} max={86400} required defaultValue={3600} />
          </label>
        </>}
        {error && <p className="hs-error" role="alert">{error}</p>}
        <div className="hs-more"><button type="submit" className="btn btn-primary" aria-disabled={busy}>
          {busy ? 'در حال ثبت…' : 'ارسال برای بررسی DNS'}
        </button></div>
      </form>
    </details>}
  </section>
}
