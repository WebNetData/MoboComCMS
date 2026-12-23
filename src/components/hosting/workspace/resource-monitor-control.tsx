'use client'

import { useId, useRef, useState } from 'react'
import { resourceNoticeThreshold, validTrafficAlertPercent, type ResourceMonitoringSettings } from '@/modules/hosting/domain/resource-usage'
import { latinDigits } from '@/shared/text/digits'

function trafficWarningCopy({ trafficAlertPortMbps: portMbps, accountQuotaAlerts }: ResourceMonitoringSettings) {
  if (accountQuotaAlerts) return {
    label: 'حد هشدار ترافیک ماهانهٔ حساب (درصد)',
    help: 'اعلان پس از رسیدن به این درصد از سهمیهٔ گزارش‌شده در دو استعلام متوالی ثبت می‌شود. در هر ماه میلادی حداکثر یک اعلان می‌گیرید.',
  }
  if (portMbps !== undefined) return {
    label: 'حد هشدار سرعت ارسال (درصد سرعت پورت)',
    help: `سرعت پورت پلن ${portMbps.toLocaleString('fa-IR')} مگابیت‌برثانیه است. اگر میانگین سرعت ارسال در دو بازهٔ متوالی به این درصد برسد، حداکثر یک اعلان در هر روز به وقت UTC ثبت می‌شود.`,
  }
  return {
    label: 'حد هشدار ترافیک خروجی هتزنر (درصد)',
    help: 'اعلان پس از دو استعلام متوالی در همان ماه ثبت می‌شود.',
  }
}

export default function ResourceMonitorControl({ serviceId, settings }: { serviceId: number; settings: ResourceMonitoringSettings }) {
  const id = useId()
  const pending = useRef(false)
  const [enabled, setEnabled] = useState(settings.enabled)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [threshold, setThreshold] = useState(settings.trafficAlertPercent ?? null)
  const [draft, setDraft] = useState(() => settings.trafficAlertPercent?.toString() ?? '')
  const parsed = draft === '' ? null : Number(latinDigits(draft))
  const valid = draft === '' || (/^[0-9]{1,3}$/.test(latinDigits(draft)) && validTrafficAlertPercent(parsed))
  const warning = trafficWarningCopy(settings)

  async function change(next: boolean, trafficAlertPercent?: number | null) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const response = await fetch(`/api/hosting/services/${serviceId}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resource-monitoring', enabled: next, trafficAlertPercent }),
      })
      if (response.status === 429) {
        setError('کمی بعد دوباره تلاش کنید.')
        return
      }
      if (!response.ok) throw new Error('Monitoring settings unavailable')
      const { enabled: saved } = await response.json()
      if (typeof saved !== 'boolean') throw new Error('Invalid monitoring settings')
      setEnabled(saved)
      if (trafficAlertPercent !== undefined || !saved) {
        const value = saved ? trafficAlertPercent ?? null : null
        setThreshold(value)
        setDraft(value?.toString() ?? '')
      }
      setMessage(trafficAlertPercent !== undefined ? 'حد هشدار ترافیک ذخیره شد.'
        : saved ? 'پایش دوره‌ای فعال شد.' : 'پایش دوره‌ای متوقف شد.')
    } catch {
      setError('تنظیم پایش ذخیره نشد. دوباره تلاش کنید.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return <div className="mt-3">
    <label htmlFor={id}>
      <input id={id} type="checkbox" checked={enabled} aria-disabled={busy}
        aria-describedby={id + '-detail'} onChange={event => void change(event.currentTarget.checked)} />
      {' '}پایش دوره‌ای منابع
    </label>
    <p id={id + '-detail'} className="muted">
      تقریباً هر ۱۵ دقیقه وضعیت منابع ثبت می‌شود.
      {settings.cpuOnlyAlerts ? ` اگر مصرف پردازنده در دو نمونهٔ متوالی به ${resourceNoticeThreshold.toLocaleString('fa-IR')}٪ یا بیشتر برسد، در حساب کاربری اعلان می‌گیرید. مصرف حافظه و فضای فایل‌ها در این اتصال گزارش نمی‌شود.`
        : settings.cpuAlerts && ` اگر مصرف پردازنده، حافظه یا فضای دیسک اصلی در دو نمونهٔ متوالی به ${resourceNoticeThreshold.toLocaleString('fa-IR')}٪ یا بیشتر برسد، در حساب کاربری اعلان می‌گیرید. هشدار حافظه و دیسک به گزارش ظرفیت از ارائه‌دهنده وابسته است.`}
      {settings.accountQuotaAlerts && ` اگر مصرف دیسک حساب در دو نمونهٔ متوالی به ${resourceNoticeThreshold.toLocaleString('fa-IR')}٪ یا بیشتر از سهمیهٔ گزارش‌شده برسد، اعلان می‌گیرید.`}
    </p>
    {enabled && settings.trafficAlertPercent !== undefined && <>
      <label className="hs-field" htmlFor={id + '-traffic'}>
        <span className="hs-field-label">{warning.label}</span>
        <input className="input" id={id + '-traffic'} inputMode="numeric" maxLength={3}
          value={draft} disabled={busy} aria-invalid={!valid} aria-describedby={id + '-traffic-help'}
          onChange={event => setDraft(event.target.value)} />
      </label>
      <p id={id + '-traffic-help'} className="muted">
        عددی بین ۱ و ۱۰۰ وارد کنید. با خالی‌گذاشتن فیلد، هشدار ترافیک خاموش می‌شود.
        {' '}{warning.help}
      </p>
      <button className="btn btn-ghost" type="button" disabled={!valid || busy || parsed === threshold}
        onClick={() => void change(true, parsed)}>ذخیرهٔ حد هشدار</button>
    </>}
    <p role="status">{busy ? 'در حال ذخیرهٔ تنظیم پایش…' : message}</p>
    {error && <p className="hs-error" role="alert">{error}</p>}
  </div>
}
