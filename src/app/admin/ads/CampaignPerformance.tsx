'use client'

import { useState, type FormEvent } from 'react'
import JalaliDateInput from '@/components/date/JalaliDateInput'
import { minorToDecimal, formatMoney, normalizeCurrency } from '@/shared/money'
import { taggedAdLink } from '@/modules/analytics/domain/store-campaign'
import type { campaignPerformance } from '@/modules/ads/server/performance'
import { campaignPeriods, isCampaignPeriod, type CampaignPeriod } from '@/modules/ads/domain/performance'

type Report = Awaited<ReturnType<typeof campaignPerformance>>
const fa = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 })
const money = (minor: string | null, currency: string) => minor === null ? 'نامشخص' : formatMoney(minor, normalizeCurrency(currency), 'fa-IR')

export default function CampaignPerformance({ campaignId }: { campaignId: number }) {
  const [path, setPath] = useState('/')
  const [link, setLink] = useState('')
  const [report, setReport] = useState<Report | null>(null)
  const [period, setPeriod] = useState<CampaignPeriod>(30)
  const [date, setDate] = useState('')
  const [currency, setCurrency] = useState('IRT')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const stored = report?.entries.find(row => row.day === date && row.currency === currency)

  async function load(days = period) {
    const response = await fetch(`/api/admin/ads?view=performance&id=${campaignId}&days=${days}`, { cache: 'no-store' })
    if (!response.ok) throw new Error('گزارش در دسترس نیست یا دسترسی فروش و تحلیل لازم است.')
    const data: Report = await response.json()
    setReport(data)
    setDate(current => current >= data.from && current <= data.until ? current : data.until)
  }

  async function perform(task: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try { await task() } catch (reason) { setError(reason instanceof Error ? reason.message : 'عملیات انجام نشد.') }
    finally { setBusy(false) }
  }

  function writeSpend(nextAmount: string | null) {
    void perform(async () => {
      const response = await fetch('/api/admin/ads', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'campaign.spend', id: campaignId, date, currency, amount: nextAmount, expected: stored?.amountMinor ?? null }) })
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || 'هزینه ذخیره نشد.')
      setAmount('')
      setNotice(nextAmount === null ? 'ثبت هزینهٔ روز حذف شد.' : 'هزینهٔ روز ثبت شد.')
      await load()
    })
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    writeSpend(amount)
  }

  return <section className="sa-card mb-4" aria-labelledby="campaign-performance-heading">
    <h2 id="campaign-performance-heading">لینک و بازده کمپین</h2>
    <div className="sa-cols">
      <label className="sa-field">مسیر عمومی صفحهٔ مقصد<input className="input" dir="ltr" value={path} onChange={event => { setPath(event.target.value); setLink('') }} maxLength={2000} /></label>
      <div className="flex gap-2 flex-wrap"><button className="btn btn-ghost" type="button" onClick={() => {
        const tagged = taggedAdLink(path, window.location.origin, campaignId)
        setLink(tagged ?? '')
        setError(tagged ? '' : 'یک نشانی عمومی در همین سایت وارد کنید.')
      }}>ساخت لینک کمپین</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void perform(() => load())}>دریافت گزارش بازده</button></div>
    </div>
    {link && <div><label className="sa-field">لینک علامت‌گذاری‌شده<input className="input" dir="ltr" value={link} readOnly onFocus={event => event.currentTarget.select()} /></label>
      <button type="button" className="btn btn-ghost" onClick={() => void perform(async () => { await navigator.clipboard.writeText(link); setNotice('لینک کپی شد.') })}>کپی لینک</button></div>}
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {report && <>
      <label className="sa-field">بازهٔ گزارش<select className="input" disabled={busy} value={period} onChange={event => {
        const days = Number(event.target.value)
        if (isCampaignPeriod(days)) void perform(async () => { await load(days); setPeriod(days) })
      }}>{campaignPeriods.map(days => <option value={days} key={days}>{fa.format(days)} روز</option>)}</select></label>
      <a className="sa-link" href={`/api/admin/ads?view=performance-csv&id=${campaignId}&days=${report.days}`}>دریافت CSV عملکرد کمپین</a>
      <p className="muted"><bdi>{report.from} – {report.until}</bdi> · روز بر اساس UTC، هم‌مرز با آمار تبلیغات. کلیک فقط از جایگاه‌های ثبت‌شده محاسبه می‌شود.</p>
      <p>کلیک جایگاه {report.clicks === null ? 'نامشخص' : fa.format(report.clicks)} · سفارش جایگاه {fa.format(report.placementOrders)} · سفارش لینک اشتراکی {fa.format(report.linkOrders)} · نسبت سفارش جایگاه به کلیک {report.clicks ? `${fa.format(100 * report.placementOrders / report.clicks)}٪` : 'نامشخص'}</p>
      <p className="muted text-sm">بازده و هزینهٔ هر خرید بر پایهٔ فروش منتسب و هزینه‌های ثبت‌شده‌اند. روزهای بدون هزینهٔ ثبت‌شده در مبلغ هزینه منظور نمی‌شوند.</p>
      {report.rows.map(row => <p key={row.currency}><bdi>{row.currency}</bdi> · خالص فروش {money(row.netMinor, row.currency)} · هزینهٔ ثبت‌شده {money(row.spendMinor, row.currency)} ({fa.format(row.spendDays)} روز) · هزینهٔ هر خرید {money(row.costPerOrderMinor, row.currency)} · بازده {row.roas100 === null ? 'نامشخص' : `${fa.format(Number(row.roas100) / 100)}×`}</p>)}
      <form className="sa-cols" onSubmit={save}>
        <div className="sa-field"><span>روز هزینه</span><JalaliDateInput aria-label="روز هزینه" min={report.from} max={report.until} value={date} onChange={value => { setDate(value); setAmount('') }} required /></div>
        <label className="sa-field">ارز<select className="input" value={currency} onChange={event => { setCurrency(event.target.value); setAmount('') }}>{['IRT', 'IRR', 'USD', 'EUR'].map(code => <option key={code}>{code}</option>)}</select></label>
        <label className="sa-field">مبلغ ثبت‌شده برای روز<input className="input" dir="ltr" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} placeholder={stored ? minorToDecimal(BigInt(stored.amountMinor), normalizeCurrency(currency)) : ''} required /></label>
        <button type="submit" className="btn btn-primary" disabled={busy}>ذخیرهٔ هزینهٔ روز</button>
      </form>
      {stored && <details><summary>حذف هزینهٔ ثبت‌شده</summary>
        <p>هزینهٔ <bdi>{date}</bdi> در ارز <bdi>{currency}</bdi> از گزارش برداشته می‌شود.</p>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => writeSpend(null)}>تأیید حذف هزینه</button>
      </details>}
      <details>
        <summary>هزینه‌های ثبت‌شده در این بازه</summary>
        {report.entries.length ? <ul>{report.entries.map(entry => <li key={entry.day + entry.currency}>
          <bdi>{entry.day}</bdi> · {money(entry.amountMinor, entry.currency)}{' '}
          <button type="button" className="btn btn-ghost" onClick={() => { setDate(entry.day); setCurrency(entry.currency); setAmount(minorToDecimal(entry.amountMinor, entry.currency)) }}>ویرایش هزینهٔ <bdi>{entry.day} {entry.currency}</bdi></button>
        </li>)}</ul> : <p>هزینه‌ای برای این بازه ثبت نشده است.</p>}
      </details>
      <details><summary>نمایش و کلیک روزانه</summary>
        {report.daily.length ? <table className="sa-table"><thead><tr><th scope="col">روز</th><th scope="col">نمایش</th><th scope="col">کلیک</th></tr></thead>
          <tbody>{report.daily.map(row => <tr key={row.day}><th scope="row"><bdi>{row.day}</bdi></th><td>{fa.format(row.impressions)}</td><td>{fa.format(row.clicks)}</td></tr>)}</tbody></table>
          : <p>آمار روزانه‌ای برای این بازه ثبت نشده است.</p>}
      </details>
    </>}
  </section>
}
