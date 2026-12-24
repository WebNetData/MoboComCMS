'use client'

import { checkoutDestination, checkoutPath, type CheckoutSurface } from '@/modules/checkout/domain/surface'


import { use, useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { startCheckout } from '@/modules/checkout/ui/client'
import { DOMAIN_STATUS, type DomainStatus } from '@/modules/hosting/domain/domains'
import type { DomainDnsState } from '@/modules/hosting/domain/nameserver-state'
import DomainNameserverPanel from './domain-nameserver-panel'
import DomainDnsRecordPanel from './domain-dns-record-panel'
import OperationHistory from './service-history'
import type { DnsRecordRequest } from '@/modules/hosting/domain/dns-records'
import { day, fa } from '@/app/dashboard/services/shared'
import '@/app/dashboard/services/services.css'

type Domain = {
  id: number; name: string; display: string; status: string; kind: string; years: number; renewMinor: string; expiresAt: string | null; registeredAt: string | null; createdAt: string
  autoRenew: boolean; nameservers: string[]; dns?: DomainDnsState; pendingDnsRecord?: DnsRecordRequest | null; handle: string; locked: boolean; suffix: string; yearOptions: number[]
  pendingAuthCode: boolean; hasTransferCode: boolean
}

function DomainTransferCode({ id }: { id: number }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function reveal() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/hosting/domains/${id}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'reveal-authcode' }),
      })
      const data = await response.json()
      if (response.ok && typeof data.code === 'string') setCode(data.code)
      else setError(typeof data.error === 'string' ? data.error : 'نمایش کد انتقال ممکن نشد.')
    } catch { setError('ارتباط با سرور برقرار نشد.') }
    finally { setBusy(false) }
  }

  return <div>
    <div className="hs-field-value">
      {code && <b className="hs-secret" dir="ltr">{code}</b>}
      <button type="button" className="hs-copy" disabled={busy} onClick={() => code ? setCode('') : void reveal()}>
        {code ? 'پنهان کردن کد انتقال' : 'نمایش کد انتقال'}
      </button>
    </div>
    {error && <p className="hs-error" role="alert">{error}</p>}
  </div>
}

/** One domain: status and expiry, renewal, name servers, transfer code and history. */
export default function DomainPage({ params, surface = 'dashboard' }: { params: Promise<{ id: string }>; surface?: CheckoutSurface }) {
  const { id } = use(params)
  const [domain, setDomain] = useState<Domain | null>(null)
  const [state, setState] = useState<'loading' | 'missing' | 'failed' | 'ready'>('loading')
  const [loads, setLoads] = useState(0)
  const [years, setYears] = useState(1)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    setState('loading')
    fetch(`/api/hosting/domains/${encodeURIComponent(id)}`, { cache: 'no-store', signal:controller.signal }).then(async (r) => {
      if (!active) return
      if (r.status === 404) { setState('missing'); return }
      if (!r.ok) { setState('failed'); return }
      const data = (await r.json()).domain as Domain
      if(!active)return
      setDomain(data); setYears(data.yearOptions[0] || 1); setState('ready')
    }).catch(() => { if (active) setState('failed') })
    return () => { active = false; controller.abort() }
  }, [id, loads])

  async function act(body: Record<string, unknown>, done: string, tag: string) {
    setBusy(tag); setMessage(null)
    const response = await fetch(`/api/hosting/domains/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    const data = await response?.json().catch(() => null)
    setBusy('')
    if (response?.ok) { setMessage({ tone: 'ok', text: done }); setLoads((n) => n + 1) }
    else setMessage({ tone: 'error', text: String(data?.error || 'انجام نشد') })
  }

  async function renew() {
    if (!domain) return
    setBusy('renew'); setMessage(null)
    try {
      const result = await startCheckout({ surface:surface!=='public'?surface:undefined, domainRenew: { domainId: domain.id, years } })
      if (!result.ok) { if (result.code === 'GATEWAY_AMBIGUOUS' && result.invoiceUrl) { window.location.assign(checkoutPath(result.invoiceUrl, surface)); return } setMessage({ tone: 'error', text: result.message || 'تمدید ثبت نشد' }); return }
      const destination = checkoutDestination(result, surface)
      if (destination) window.location.assign(destination)
    } catch { setMessage({ tone: 'error', text: 'ارتباط با سرور برقرار نشد' }) } finally { setBusy('') }
  }

  if (state === 'loading') return <div className="dt-page hs-page" dir="rtl" aria-busy="true"><div className="hs-hero is-skeleton" /></div>
  if (state !== 'ready' || !domain) return <div className="dt-page hs-page" dir="rtl"><div className={`dt-empty${state === 'failed' ? ' is-bad' : ''}`} role={state === 'failed' ? 'alert' : undefined}><Icon name="globe" size={28} /><b>{state === 'missing' ? 'این دامنه پیدا نشد' : 'اطلاعات دامنه دریافت نشد'}</b><Link className="btn btn-ghost" href={surface === 'cloud' ? '/cloud/dashboard/domains' : '/dashboard/services'}>بازگشت به سرویس‌ها</Link></div></div>

  const status = DOMAIN_STATUS[domain.status as DomainStatus]
  const live = domain.status === 'ACTIVE' || domain.status === 'EXPIRED'
  const left = domain.expiresAt ? Math.ceil((new Date(domain.expiresAt).getTime() - Date.now()) / 86_400_000) : null
  const spent = left === null ? 0 : Math.min(100, Math.max(0, Math.round(100 - (left / 365) * 100)))

  return <div className="dt-page hs-page" dir="rtl">
    <nav className="hs-crumb" aria-label="مسیر"><Link href={surface === 'cloud' ? '/cloud/dashboard/domains' : '/dashboard/services'}>سرویس‌های من</Link><Icon name="chevron" size={14} /><span dir="ltr">{domain.display}</span></nav>
    <section className={`hs-hero is-${domain.status.toLowerCase()}`} aria-label="وضعیت دامنه">
      <span className="hs-hero-icon" aria-hidden="true"><Icon name="globe" size={30} /></span>
      <div className="hs-hero-main">
        <span className="hs-card-kind">{domain.kind === 'TRANSFER' ? 'انتقال دامنه' : 'دامنه'} · .{domain.suffix}</span>
        <h1 dir="ltr">{domain.display}</h1>
        {domain.handle && <p className="hs-hero-host" dir="ltr">{domain.handle}</p>}
        <span className={`dt-state ${status?.tone || ''}`}><span className="hs-pulse" aria-hidden="true" />{status?.label || domain.status}</span>
      </div>
      {live && left !== null && <div className="hs-term" style={{ ['--p' as string]: `${spent}%` }}>
        <div className="hs-ring" role="img" aria-label={left > 0 ? `${fa(left)} روز تا انقضا` : 'منقضی'}><b className="num">{fa(Math.max(0, left))}</b><span>روز مانده</span></div>
        <small>انقضا: {domain.expiresAt ? day.format(new Date(domain.expiresAt)) : '—'}</small>
      </div>}
    </section>

    {domain.status === 'PENDING' && <section className="hs-panel hs-steps" aria-label="مراحل ثبت"><h2>در حال {domain.kind === 'TRANSFER' ? 'انتقال' : 'ثبت'}</h2><ol>
      <li className="is-done"><Icon name="check" size={16} />پرداخت تأیید شد</li>
      <li className="is-now"><Icon name="clock" size={16} />{domain.kind === 'TRANSFER' ? 'انتقال از ثبت‌کنندهٔ قبلی' : 'ثبت در رجیستری'}</li>
      <li><Icon name="globe" size={16} />فعال شدن دامنه</li>
    </ol><p>اگر دامنه ثبت نشود، مبلغ کامل به کیف پول شما برمی‌گردد.</p></section>}
    {domain.status === 'EXPIRED' && <div className="hs-alert" role="status"><Icon name="clock" size={18} />این دامنه منقضی شده است. هرچه زودتر تمدید کنید تا از دست نرود.</div>}
    {message && <p className={`hs-msg is-${message.tone}`} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}

    <div className="hs-layout">
      {live && <section className="hs-panel hs-renew" aria-labelledby="dx-renew">
        <h2 id="dx-renew"><Icon name="clock" size={18} />تمدید</h2>
        <fieldset className="hs-years"><legend className="sr-only">مدت تمدید</legend><div>{domain.yearOptions.map((y) => <label key={y} className={years === y ? 'is-on' : ''}><input type="radio" name="years" checked={years === y} onChange={() => setYears(y)} /><b>{fa(y)} سال</b><span className="num">{fa(Number(domain.renewMinor) * y)} تومان</span></label>)}</div></fieldset>
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void renew()}>{busy === 'renew' ? 'در حال ثبت…' : `تمدید ${fa(years)} ساله`}</button>
        <label className="hs-switch">
          <input type="checkbox" role="switch" checked={domain.autoRenew} disabled={!!busy} onChange={(event) => { const on = event.target.checked; setDomain({ ...domain, autoRenew: on }); void act({ action: 'auto-renew', on }, on ? 'تمدید خودکار روشن شد.' : 'تمدید خودکار خاموش شد.', 'auto') }} />
          <span className="hs-switch-track" aria-hidden="true" />
          <span>تمدید خودکار از کیف پول<small>سه روز پیش از انقضا، یک‌ساله.</small></span>
        </label>
      </section>}

      {live && <DomainNameserverPanel key={domain.id} domainId={domain.id} dns={domain.dns ?? { recorded: domain.nameservers, pending: null }}
        onSaved={text => { setMessage({ tone: 'ok', text }); setLoads(value => value + 1) }} />}
      {domain.status === 'ACTIVE' && <DomainDnsRecordPanel key={`dns-records:${domain.id}`} domainId={domain.id} pending={domain.pendingDnsRecord ?? null}
        onSaved={text => { setMessage({ tone: 'ok', text }); setLoads(value => value + 1) }} />}

      {live && <section className="hs-panel" aria-labelledby="dx-transfer">
        <h2 id="dx-transfer"><Icon name="key" size={18} />انتقال به جای دیگر</h2>
        <p className="hs-renew-due">برای بردن دامنه به ثبت‌کنندهٔ دیگر، کد انتقال لازم است. پس از بررسی، کد در همین بخش یا مستقیماً از طرف ثبت‌کننده در دسترس خواهد بود.</p>
        <button type="button" className="btn btn-ghost" disabled={!!busy || domain.pendingAuthCode} onClick={() => void act({ action: 'authcode' }, 'درخواست کد انتقال ثبت شد.', 'auth')}>{domain.pendingAuthCode ? 'درخواست در حال بررسی' : 'درخواست کد انتقال'}</button>
        {domain.hasTransferCode && <DomainTransferCode key={domain.id} id={domain.id} />}
      </section>}

      <OperationHistory key={domain.id} id={domain.id} resource="domains" createdAt={domain.createdAt} />
    </div>
  </div>
}
