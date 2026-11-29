'use client'

import { checkoutDestination, checkoutPath, type CheckoutSurface } from '@/modules/checkout/domain/surface'


import { use, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { cycleMeta, kindMeta } from '@/modules/hosting/domain/catalog'
import { SERVICE_STATUS, type ServiceStatus } from '@/modules/hosting/domain/services'
import { renewalWalletReasonLabels, type RenewalInvoice, type RenewalWalletFailure } from '@/modules/hosting/domain/workspace'
import { formatMoney } from '@/shared/money'
import { startCheckout } from '@/modules/checkout/ui/client'
import { day, daysLeft, fa, kindIcon, moment } from '@/app/dashboard/services/shared'
import HourlyPanel, { type HourlyUsage } from '@/app/dashboard/services/[id]/HourlyPanel'
import AddonsPanel, { type Addons } from '@/app/dashboard/services/[id]/AddonsPanel'
import PowerControls,{type CloudOperationView} from './power-controls'
import '@/app/dashboard/services/services.css'

type Service = {
  powerEnabled:boolean;powerState:string;operations:CloudOperationView[]
  id: number; label: string; status: string; cycle: string; hostname: string; ipv4: string; ipv6: string; panelUrl: string; loginUser: string; hasPassword: boolean; autoRenew: boolean; priceMinor: string; currency: string
  note: string; startedAt: string | null; nextDueAt: string | null; suspendedAt: string | null; createdAt: string; allowTraffic: boolean; allowUpgrade: boolean
  renewalInvoice?: RenewalInvoice | null
  renewalWalletFailedAt?: string | null
  walletFailure?: RenewalWalletFailure | null
  renewalDelivery?: 'failed' | null
  product: { kind: string; name: string; cpuCores: number; ramMb: number; diskGb: number; diskType: string; trafficGb: number; bandwidthMbps: number; sites: number; mailboxes: number; databases: number; location: string; fulfillment: string }
  actions: { id: number; kind: string; status: string; actor: string; detail: string; createdAt: string }[]
}

const ACTION: Record<string, string> = { TRAFFIC: 'ترافیک اضافه', UPGRADE: 'ارتقای پلن', RENEW: 'تمدید', PROVISION: 'ساخت روی سامانه', DELIVER: 'تحویل سرویس', NOTE: 'به‌روزرسانی اطلاعات', SUSPEND: 'تعلیق', UNSUSPEND: 'رفع تعلیق', TERMINATE: 'حذف سرویس' }

function Copy({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false)
  return <button type="button" className="hs-copy" aria-label={`کپی ${label}`} onClick={() => { void navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1600) }).catch(() => null) }}>
    <Icon name={done ? 'check' : 'copy'} size={16} /><span aria-live="polite">{done ? 'کپی شد' : 'کپی'}</span>
  </button>
}

function Field({ label, value, copy, ltr = true, children }: { label: string; value?: string; copy?: boolean; ltr?: boolean; children?: ReactNode }) {
  return <div className="hs-field"><span className="hs-field-label">{label}</span><span className="hs-field-value">{children || <b dir={ltr ? 'ltr' : undefined}>{value || '—'}</b>}{copy && value && <Copy value={value} label={label} />}</span></div>
}

/** One service: its state, how to reach it, what it has, and what has happened to it. */
export default function ServiceWorkspace({ params, surface = 'dashboard' }: { params: Promise<{ id: string }>; surface?: CheckoutSurface }) {
  const { id } = use(params)
  const [service, setService] = useState<Service | null>(null)
  const [state, setState] = useState<'loading' | 'missing' | 'failed' | 'ready'>('loading')
  const [password, setPassword] = useState('')
  const [revealError, setRevealError] = useState('')
  const [busy, setBusy] = useState(false)
  const renewalInFlight = useRef(false)
  const [renewError, setRenewError] = useState('')
  const [autoRenewError, setAutoRenewError] = useState('')
  const [usage, setUsage] = useState<HourlyUsage | null>(null)
  const [addons, setAddons] = useState<Addons | null>(null)
  const [loads, setLoads] = useState(0)

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    setState('loading'); setPassword(''); setRevealError('')
    fetch(`/api/hosting/services/${encodeURIComponent(id)}`, { cache: 'no-store', signal:controller.signal }).then(async (r) => {
      if (!active) return
      if (r.status === 404) { setState('missing'); return }
      if (!r.ok) { setState('failed'); return }
      const data = await r.json(); if(!active)return; setService(data.service); setUsage(data.usage || null); setAddons(data.addons || null); setState('ready')
    }).catch(() => { if (active) setState('failed') })
    return () => { active = false; controller.abort() }
  }, [id, loads])

  async function reveal() {
    setBusy(true); setRevealError('')
    const response = await fetch(`/api/hosting/services/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'reveal' }) }).catch(() => null)
    const data = await response?.json().catch(() => null)
    setBusy(false)
    if (response?.ok && data?.password) setPassword(String(data.password))
    else setRevealError(String(data?.error || 'رمز دریافت نشد'))
  }

  async function renew() {
    if (!service || renewalInFlight.current) return
    renewalInFlight.current = true
    setBusy(true); setRenewError('')
    try {
      const response = await fetch(`/api/hosting/services/${encodeURIComponent(id)}`, { cache: 'no-store' })
      if (!response.ok) {
        setRenewError('وضعیت تمدید دریافت نشد. دوباره وضعیت را بررسی کنید.')
        return
      }
      const latest: typeof service = (await response.json()).service
      setService(latest)
      if (latest.nextDueAt !== service.nextDueAt || !['ACTIVE', 'SUSPENDED'].includes(latest.status)) return
      if (latest.renewalDelivery === 'failed' && latest.renewalInvoice?.status === 'PAID') {
        const attempt = await fetch(`/api/hosting/services/${encodeURIComponent(id)}`, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'retry-renewal' }),
        })
        if (!attempt.ok) {
          const failure = await attempt.json().catch(() => null)
          setRenewError(typeof failure?.error === 'string' ? failure.error : 'تلاش دوباره ثبت نشد.')
        } else setLoads(value => value + 1)
        return
      }
      if (latest.renewalInvoice) return
      const result = await startCheckout({ surface:surface!=='public'?surface:undefined, hostingRenewServiceId: service.id, hostingRenewalDueAt: latest.nextDueAt ?? undefined })
      if (!result.ok) { if (result.code === 'GATEWAY_AMBIGUOUS' && result.invoiceUrl) { window.location.assign(checkoutPath(result.invoiceUrl, surface)); return } setRenewError(result.code === 'NO_GATEWAY' ? 'موجودی کیف پول کافی نیست و درگاه پرداختی فعال نیست.' : result.message || 'تمدید ثبت نشد'); return }
      const destination = checkoutDestination(result, surface)
      if (destination) window.location.assign(destination)
      else setRenewError('نشانی پرداخت دریافت نشد. وضعیت تمدید را دوباره بررسی کنید.')
    } catch { setRenewError('ارتباط با سرور برقرار نشد') } finally {
      renewalInFlight.current = false
      setBusy(false)
    }
  }

  // The switch moves at once and goes back if the change was not saved.
  async function toggleAutoRenew(on: boolean) {
    setAutoRenewError('')
    setService((current) => (current ? { ...current, autoRenew: on } : current))
    const response = await fetch(`/api/hosting/services/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'auto-renew', on }) }).catch(() => null)
    const data = await response?.json().catch(() => null)
    if (response?.ok) return
    setService((current) => (current ? { ...current, autoRenew: !on } : current))
    setAutoRenewError(String(data?.error || 'تغییر ذخیره نشد'))
  }

  if (state === 'loading') return <div className="dt-page hs-page" dir="rtl" aria-busy="true"><div className="hs-hero is-skeleton" /></div>
  if (state !== 'ready' || !service) return <div className="dt-page hs-page" dir="rtl"><div className={`dt-empty${state === 'failed' ? ' is-bad' : ''}`} role={state === 'failed' ? 'alert' : undefined}><Icon name="server" size={28} /><b>{state === 'missing' ? 'این سرویس پیدا نشد' : 'اطلاعات سرویس دریافت نشد'}</b><span>{state === 'missing' ? 'ممکن است نشانی اشتباه باشد یا سرویس متعلق به حساب دیگری باشد.' : 'اتصال را بررسی کنید و صفحه را تازه کنید.'}</span><Link className="btn btn-ghost" href={surface === 'cloud' ? '/cloud/dashboard' : '/dashboard/services'}>بازگشت به سرویس‌ها</Link></div></div>

  const status = SERVICE_STATUS[service.status as ServiceStatus]
  const server = kindMeta(service.product.kind)?.group === 'servers'
  const left = daysLeft(service.nextDueAt)
  const months = cycleMeta(service.cycle)?.months || 1
  const spent = left === null ? 0 : Math.min(100, Math.max(0, Math.round(100 - (left / (months * 30.4)) * 100)))
  const waiting = ['PENDING', 'PROVISIONING', 'FAILED'].includes(service.status)
  const usable = service.status === 'ACTIVE' || service.status === 'SUSPENDED'
  const renewalInvoice = service.renewalInvoice
  const canRenew = Boolean(service.nextDueAt && BigInt(service.priceMinor) > 0n)
  const specs = (server
    ? [['cpu', 'پردازنده', service.product.cpuCores ? `${fa(service.product.cpuCores)} هسته` : ''], ['layers', 'رم', service.product.ramMb ? (service.product.ramMb >= 1024 ? `${fa(service.product.ramMb / 1024)} گیگابایت` : `${fa(service.product.ramMb)} مگابایت`) : ''], ['database', 'دیسک', service.product.diskGb ? `${fa(service.product.diskGb)} گیگابایت ${service.product.diskType}` : ''], ['activity', 'ترافیک ماهانه', service.product.trafficGb ? `${fa(service.product.trafficGb + (addons?.extraTrafficGb || 0))} گیگابایت${addons?.extraTrafficGb ? ` (${fa(addons.extraTrafficGb)} اضافه)` : ''}` : 'نامحدود'], ['bolt', 'پورت', service.product.bandwidthMbps ? `${fa(service.product.bandwidthMbps)} Mbps` : '']]
    : [['database', 'فضا', service.product.diskGb ? `${fa(service.product.diskGb)} گیگابایت ${service.product.diskType}` : ''], ['activity', 'ترافیک ماهانه', service.product.trafficGb ? `${fa(service.product.trafficGb + (addons?.extraTrafficGb || 0))} گیگابایت${addons?.extraTrafficGb ? ` (${fa(addons.extraTrafficGb)} اضافه)` : ''}` : 'نامحدود'], ['globe', 'سایت', service.product.sites ? fa(service.product.sites) : 'نامحدود'], ['mail', 'ایمیل', service.product.mailboxes ? fa(service.product.mailboxes) : ''], ['layers', 'پایگاه داده', service.product.databases ? fa(service.product.databases) : '']]
  ).filter(([, , value]) => value) as [string, string, string][]

  return <div className="dt-page hs-page" dir="rtl">
    <nav className="hs-crumb" aria-label="مسیر"><Link href={surface === 'cloud' ? '/cloud/dashboard' : '/dashboard/services'}>سرویس‌های من</Link><Icon name="chevron" size={14} /><span>{service.label}</span></nav>

    <section className={`hs-hero is-${service.status.toLowerCase()}`} aria-label="وضعیت سرویس">
      <span className="hs-hero-icon" aria-hidden="true"><Icon name={kindIcon(service.product.kind)} size={30} /></span>
      <div className="hs-hero-main">
        <span className="hs-card-kind">{kindMeta(service.product.kind)?.label} · {cycleMeta(service.cycle)?.label}</span>
        <h1>{service.label}</h1>
        <p dir="ltr" className="hs-hero-host">{service.hostname || service.ipv4 || `#${service.id}`}</p>
        <span className={`dt-state ${status?.tone || ''}`}><span className="hs-pulse" aria-hidden="true" />{status?.label || service.status}</span>
      </div>
      {service.cycle === 'HOURLY' && usage && <div className="hs-term hs-term-hourly"><b className="num">{Number(usage.rate).toLocaleString('fa-IR')}</b><span>تومان / ساعت</span><small>{usage.powerState === 'STOPPED' ? 'خاموش' : 'پرداخت ساعتی'}</small></div>}
      {service.status === 'ACTIVE' && left !== null && <div className="hs-term" style={{ ['--p' as string]: `${spent}%` }}>
        <div className="hs-ring" role="img" aria-label={`${fa(Math.max(0, left))} روز تا تمدید`}><b className="num">{fa(Math.max(0, left))}</b><span>روز مانده</span></div>
        <small>تمدید: {service.nextDueAt ? day.format(new Date(service.nextDueAt)) : '—'}</small>
      </div>}
    </section>

    {waiting && <section className="hs-panel hs-steps" aria-label="مراحل تحویل">
      <h2>در حال آماده‌سازی</h2>
      <ol>
        <li className="is-done"><Icon name="check" size={16} />پرداخت تأیید شد</li>
        <li className="is-now"><Icon name="clock" size={16} />{service.product.fulfillment === 'DRIVER' ? 'ساخت سرویس روی سرور' : 'آماده‌سازی توسط کارشناس'}</li>
        <li><Icon name="key" size={16} />تحویل اطلاعات ورود</li>
      </ol>
      <p>اطلاعات ورود همین‌جا نمایش داده می‌شود و اعلان آن برایتان فرستاده می‌شود.</p>
    </section>}

    {service.status === 'SUSPENDED' && <div className="hs-alert" role="status"><Icon name="lock" size={18} />این سرویس معلق است. برای رفع تعلیق فاکتور باز را پرداخت کنید یا با پشتیبانی تماس بگیرید.</div>}

    <div className="hs-layout">
      <PowerControls serviceId={service.id} enabled={service.powerEnabled} active={service.status==='ACTIVE'} powerState={service.powerState} operations={service.operations||[]} onChanged={()=>setLoads(n=>n+1)} />
      {usable && <section className="hs-panel" aria-labelledby="hs-login">
        <h2 id="hs-login"><Icon name="key" size={18} />اطلاعات ورود</h2>
        {service.ipv4 && <Field label="آی‌پی" value={service.ipv4} copy />}
        {service.ipv6 && <Field label="IPv6" value={service.ipv6} copy />}
        {service.loginUser && <Field label="نام کاربری" value={service.loginUser} copy />}
        {service.hasPassword && <Field label="رمز">
          {password ? <><b dir="ltr" className="hs-secret">{password}</b><Copy value={password} label="رمز" /><button type="button" className="hs-copy" onClick={() => setPassword('')}><Icon name="eye-off" size={16} />پنهان</button></>
            : <><b className="hs-secret" aria-label="رمز پنهان است">••••••••••</b><button type="button" className="hs-copy" disabled={busy} onClick={() => void reveal()}><Icon name="eye" size={16} />نمایش</button></>}
        </Field>}
        {revealError && <p className="hs-error" role="alert">{revealError}</p>}
        {service.panelUrl && <a className="btn btn-primary hs-panel-link" href={service.panelUrl} target="_blank" rel="noopener noreferrer"><Icon name="external" size={16} />{server ? 'ورود به پنل سرور' : 'ورود به کنترل‌پنل'}</a>}
        {service.note && <div className="hs-note"><b>یادداشت کارشناس</b><p>{service.note}</p></div>}
      </section>}

      {service.cycle === 'HOURLY' && usage && <HourlyPanel usage={usage} serviceId={service.id} confirmName={service.hostname || service.label} active={service.status === 'ACTIVE'} deletable={service.status !== 'TERMINATED'} onTerminated={() => setLoads((n) => n + 1)} />}

      {addons && <AddonsPanel surface={surface} addons={addons} serviceId={service.id} hourly={service.cycle === 'HOURLY'} onChanged={() => setLoads((n) => n + 1)} />}

      {usable && service.cycle !== 'HOURLY' && <section className="hs-panel hs-renew" aria-labelledby="hs-renew">
        <h2 id="hs-renew"><Icon name="clock" size={18} />تمدید</h2>
        <div className="hs-renew-price">
          <span>{renewalInvoice ? 'مبلغ فاکتور تمدید' : `هر ${cycleMeta(service.cycle)?.short ?? 'دوره'}`}</span>
          <b className="num">{formatMoney(renewalInvoice?.amountMinor ?? service.priceMinor, renewalInvoice?.currency ?? service.currency, 'fa-IR')}</b>
        </div>
        {service.nextDueAt && <p className="hs-renew-due">{left !== null && left <= 0 ? 'سررسید گذشته' : 'سررسید فعلی'} <time dateTime={service.nextDueAt}>{day.format(new Date(service.nextDueAt))}</time></p>}
        {renewalInvoice ? <>
          <p className="hs-renew-due">
            {renewalInvoice.status === 'PAID' ? service.renewalDelivery === 'failed' ? 'پرداخت ثبت شده و اعمال تمدید با خطا روبه‌رو شده است.' : 'فاکتور پرداخت شده و تمدید هنوز اعمال نشده است.' : 'برای این دوره یک فاکتور در انتظار پرداخت دارید.'} <bdi>{renewalInvoice.number}</bdi>
          </p>
          <Link className="btn btn-primary" href={checkoutPath('/invoice/' + encodeURIComponent(renewalInvoice.number), surface)}>
            {renewalInvoice.status === 'PAID' ? 'مشاهدهٔ فاکتور تمدید' : 'مشاهده و پرداخت فاکتور تمدید'}
          </Link>
          {service.renewalDelivery === 'failed' && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void renew()}>تلاش دوباره برای اعمال تمدید</button>}
        </> : canRenew ? <>
          {service.renewalWalletFailedAt && <p className="hs-renew-due">{service.walletFailure ? renewalWalletReasonLabels[service.walletFailure.reason] : 'تمدید خودکار برای این دوره انجام نشد.'} <time dateTime={service.renewalWalletFailedAt}>{moment.format(new Date(service.renewalWalletFailedAt))}</time></p>}
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void renew()}>{renewError ? 'بررسی و تلاش دوباره' : service.renewalWalletFailedAt ? 'تمدید دستی' : `تمدید یک دورهٔ ${cycleMeta(service.cycle)?.label || ''}`}</button>
        </> : <p className="hs-renew-due">اطلاعات تمدید این سرویس کامل نیست. از پشتیبانی پیگیری کنید.</p>}
        <label className="hs-switch">
          <input type="checkbox" role="switch" checked={service.autoRenew} disabled={busy} onChange={(event) => void toggleAutoRenew(event.target.checked)} />
          <span className="hs-switch-track" aria-hidden="true" />
          <span>تمدید خودکار از کیف پول<small>یک روز پیش از سررسید، اگر موجودی کافی باشد.</small></span>
        </label>
        {(renewError || autoRenewError) && <p className="hs-error" role="alert">{renewError || autoRenewError}</p>}
      </section>}

      <section className="hs-panel" aria-labelledby="hs-specs">
        <h2 id="hs-specs"><Icon name="layers" size={18} />مشخصات</h2>
        <ul className="hs-specs">{specs.map(([icon, label, value]) => <li key={label}><Icon name={icon} size={16} /><span>{label}</span><b>{value}</b></li>)}</ul>
        {service.product.location && <p className="hs-location"><Icon name="pin" size={14} />{service.product.location}</p>}
        <div className="hs-more">
          {(service.allowUpgrade || service.allowTraffic) && usable && !addons && <Link className="btn btn-ghost" href={surface === 'cloud' ? '/cloud/dashboard/support' : '/dashboard/tickets'}>{service.allowUpgrade && service.allowTraffic ? 'درخواست ارتقا یا ترافیک' : service.allowUpgrade ? 'درخواست ارتقا' : 'درخواست ترافیک اضافه'}</Link>}
          <Link className="btn btn-ghost" href={surface === 'cloud' ? '/cloud/dashboard/support' : '/dashboard/tickets'}><Icon name="lifebuoy" size={16} />پشتیبانی این سرویس</Link>
          <Link className="btn btn-ghost" href={surface === 'cloud' ? '/cloud/dashboard/invoices' : '/dashboard/invoices'}>فاکتورها</Link>
        </div>
      </section>

      <section className="hs-panel hs-history" aria-labelledby="hs-history">
        <h2 id="hs-history"><Icon name="activity" size={18} />رویدادها</h2>
        <ol>
          {service.actions.map((action) => <li key={action.id} className={`is-${action.status.toLowerCase()}`}>
            <span className="hs-dot" aria-hidden="true" />
            <b>{ACTION[action.kind] || action.kind}{action.status === 'WAITING' ? ' (در انتظار)' : action.status === 'FAILED' ? ' (ناموفق)' : ''}</b>
            {action.detail && <span>{action.detail}</span>}
            <time dateTime={action.createdAt}>{moment.format(new Date(action.createdAt))}</time>
          </li>)}
          <li className="is-done"><span className="hs-dot" aria-hidden="true" /><b>ثبت سفارش</b><time dateTime={service.createdAt}>{moment.format(new Date(service.createdAt))}</time></li>
        </ol>
      </section>
    </div>
  </div>
}
