'use client'

import { useState, type FormEvent } from 'react'
import { minorToDecimal, formatMoney, normalizeCurrency } from '@/shared/money'
import { taggedAdLink } from '@/modules/analytics/domain/store-campaign'
import type { campaignPerformance } from '@/modules/ads/server/performance'

type Report = Awaited<ReturnType<typeof campaignPerformance>>
const fa = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 })
const money = (minor: string | null, currency: string) => minor === null ? 'نامشخص' : formatMoney(minor, normalizeCurrency(currency), 'fa-IR')

export default function CampaignPerformance({ campaignId }: { campaignId: number }) {
  const [path, setPath] = useState('/')
  const [link, setLink] = useState('')
  const [report, setReport] = useState<Report | null>(null)
  const [date, setDate] = useState('')
  const [currency, setCurrency] = useState('IRT')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const stored = report?.entries.find(row => row.day === date && row.currency === currency)

  async function load() {
    const response = await fetch(`/api/admin/ads?view=performance&id=${campaignId}`, { cache: 'no-store' })
    if (!response.ok) throw new Error('گزارش در دسترس نیست یا دسترسی فروش و تحلیل لازم است.')
    const data: Report = await response.json()
    setReport(data)
    setDate(current => current || data.until)
  }

  async function perform(task: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try { await task() } catch (reason) { setError(reason instanceof Error ? reason.message : 'عملیات انجام نشد.') }
    finally { setBusy(false) }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void perform(async () => {
      const response = await fetch('/api/admin/ads', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'campaign.spend', id: campaignId, date, currency, amount, expected: stored?.amountMinor ?? null }) })
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || 'هزینه ذخیره نشد.')
      setAmount('')
      setNotice('هزینهٔ روز ثبت شد.')
      await load()
    })
  }

  return <section className="sa-card mb-4" aria-labelledby="campaign-performance-heading">
    <h2 id="campaign-performance-heading">لینک و بازده کمپین</h2>
    <div className="sa-cols">
      <label className="sa-field">مسیر عمومی صفحهٔ مقصد<input className="input" dir="ltr" value={path} onChange={event => { setPath(event.target.value); setLink('') }} maxLength={2000} /></label>
      <div className="flex gap-2 flex-wrap"><button className="btn btn-ghost" type="button" onClick={() => {
        const tagged = taggedAdLink(path, window.location.origin, campaignId)
        setLink(tagged ?? '')
        setError(tagged ? '' : 'یک نشانی عمومی در همین سایت وارد کنید.')
      }}>ساخت لینک کمپین</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void perform(load)}>دریافت گزارش بازده</button></div>
    </div>
    {link && <div><label className="sa-field">لینک علامت‌گذاری‌شده<input className="input" dir="ltr" value={link} readOnly onFocus={event => event.currentTarget.select()} /></label>
      <button type="button" className="btn btn-ghost" onClick={() => void perform(async () => { await navigator.clipboard.writeText(link); setNotice('لینک کپی شد.') })}>کپی لینک</button></div>}
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {report && <>
      <p className="muted"><bdi>{report.from} – {report.until}</bdi> · روز بر اساس UTC، هم‌مرز با آمار تبلیغات. کلیک فقط از جایگاه‌های ثبت‌شده محاسبه می‌شود.</p>
      <p>کلیک جایگاه {report.clicks === null ? 'نامشخص' : fa.format(report.clicks)} · سفارش جایگاه {fa.format(report.placementOrders)} · سفارش لینک اشتراکی {fa.format(report.linkOrders)} · نسبت سفارش جایگاه به کلیک {report.clicks ? `${fa.format(100 * report.placementOrders / report.clicks)}٪` : 'نامشخص'}</p>
      <p className="muted text-sm">بازده و هزینهٔ هر خرید بر پایهٔ فروش منتسب و هزینه‌های ثبت‌شده‌اند. روزهای بدون هزینهٔ ثبت‌شده در مبلغ هزینه منظور نمی‌شوند.</p>
      {report.rows.map(row => <p key={row.currency}><bdi>{row.currency}</bdi> · خالص فروش {money(row.netMinor, row.currency)} · هزینهٔ ثبت‌شده {money(row.spendMinor, row.currency)} ({fa.format(row.spendDays)} روز) · هزینهٔ هر خرید {money(row.costPerOrderMinor, row.currency)} · بازده {row.roas100 === null ? 'نامشخص' : `${fa.format(Number(row.roas100) / 100)}×`}</p>)}
      <form className="sa-cols" onSubmit={save}>
        <label className="sa-field">روز هزینه<input className="input" type="date" min={report.from} max={report.until} value={date} onChange={event => { setDate(event.target.value); setAmount('') }} required /></label>
        <label className="sa-field">ارز<select className="input" value={currency} onChange={event => { setCurrency(event.target.value); setAmount('') }}>{['IRT', 'IRR', 'USD', 'EUR'].map(code => <option key={code}>{code}</option>)}</select></label>
        <label className="sa-field">مبلغ ثبت‌شده برای روز<input className="input" dir="ltr" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} placeholder={stored ? minorToDecimal(BigInt(stored.amountMinor), normalizeCurrency(currency)) : ''} required /></label>
        <button type="submit" className="btn btn-primary" disabled={busy}>ذخیرهٔ هزینهٔ روز</button>
      </form>
    </>}
  </section>
}
