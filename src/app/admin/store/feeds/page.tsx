'use client'

import { useRef, useState, type FormEvent } from 'react'
import { Notice, StoreShell, fa, useJson } from '../shared'
import { isFeedToken } from '@/modules/store/domain/feeds'
import FeedPreview, { type FeedPreviewData } from './FeedPreview'

type Settings = { torob: boolean; emalls: boolean; xml: boolean; includeOutOfStock: boolean; excludeCategories: string[]; emallsToken: string; hasEmallsToken: boolean; titleSuffix: string }
type Overview = {
  settings: Settings
  urls: { torob: string; emalls: string; xml: string }
  eligible: number
  skippedCurrency: number
  preview: FeedPreviewData
}

function FeedCard({ title, logo, on, saved, onToggle, url, protectedFeed = false, steps, extra }: {
  title: string; logo: string; on: boolean; saved: boolean; onToggle: (value: boolean) => void; url: string; protectedFeed?: boolean; steps: string[]; extra?: React.ReactNode
}) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle')
  const base = url.replace('?token=…', '')
  async function copy() {
    try { await navigator.clipboard.writeText(base); setCopied('done') }
    catch { setCopied('failed') }
  }
  return <section className={`sa-card fd-card${on ? ' is-on' : ''}`}>
    <header className="sa-card-head">
      <h2><span className="fd-logo" aria-hidden="true">{logo}</span>{title}</h2>
      <label className="sa-check"><input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} /> <span>{on ? 'فعال' : 'غیرفعال'}</span></label>
    </header>
    <div className="fd-url">
      <code dir="ltr">{base}</code>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copy()}>کپی نشانی</button>
      {saved && !protectedFeed && <a className="btn btn-secondary btn-sm" href={base} target="_blank" rel="noreferrer">مشاهده</a>}
    </div>
    {copied !== 'idle' && <small role="status">{copied === 'done' ? 'نشانی کپی شد.' : 'کپی انجام نشد. نشانی را از بالا انتخاب کنید.'}</small>}
    {protectedFeed && <small className="sa-hint">دسترسی به خوراک به رمز تنظیم‌شده نیاز دارد.</small>}
    <ol className="fd-steps">{steps.map((step) => <li key={step}>{step}</li>)}</ol>
    {extra}
  </section>
}

export default function FeedsPage() {
  const { data, error, loading, reload, setData } = useJson<Overview>('/api/admin/store/feeds')
  const [form, setForm] = useState<(Settings & { exclude: string }) | null>(null)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  if (!data) return <StoreShell title="ترب، ایمالز و خوراک محصولات">{error
    ? <Notice tone="error">{error} <button type="button" className="btn btn-secondary btn-sm" disabled={loading} onClick={() => void reload()}>تلاش دوباره</button></Notice>
    : <p role="status">در حال دریافت تنظیمات خوراک…</p>}</StoreShell>
  const initial = { ...data.settings, emallsToken: '', exclude: data.settings.excludeCategories.join(', ') }
  const current = form || initial
  const dirty = JSON.stringify(current) !== JSON.stringify(initial)
  const set = (patch: Partial<Settings & { exclude: string }>) => setForm({ ...current, ...patch })

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!dirty || saving.current) return
    const token = current.emallsToken.trim()
    if (token && token !== '-' && !isFeedToken(token)) {
      setNotice({ tone: 'error', text: 'رمز ایمالز باید ۸ تا ۶۴ حرف لاتین، عدد، خط تیره یا زیرخط باشد.' })
      return
    }
    saving.current = true
    setBusy(true); setNotice(null)
    const { exclude, hasEmallsToken: _displayOnly, ...draft } = current
    const settings = { ...draft, excludeCategories: exclude.split(/[\s,،]+/).filter(Boolean) }
    try {
      const response = await fetch('/api/admin/store/feeds', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings }) })
      const body = await response.json().catch(() => null)
      if (!response.ok || !body?.preview) { setNotice({ tone: 'error', text: body?.error || 'ذخیره انجام نشد' }); return }
      setData(body); setForm(null); setNotice({ tone: 'ok', text: 'تنظیمات خوراک ذخیره شد.' })
    } catch { setNotice({ tone: 'error', text: 'ارتباط با سرور برقرار نشد' }) }
    finally { saving.current = false; setBusy(false) }
  }
  const toggle = (key: 'torob' | 'emalls' | 'xml') => (value: boolean) => set({ [key]: value })

  return <StoreShell title="ترب، ایمالز و خوراک محصولات">
    <p className="sa-hint fd-intro">با فعال کردن خوراک، سایت‌های مقایسهٔ قیمت فهرست محصولات، قیمت، تخفیف و موجودی شما را هر چند ساعت یک‌بار خودشان از این نشانی‌ها می‌خوانند؛ محصول تازه یا تغییر قیمت بدون کار اضافه در آن‌ها به‌روز می‌شود. قیمت‌ها به تومان فرستاده می‌شود.</p>
    <div className="sa-kpis">
      <div className="sa-kpi"><small>نامزدهای خوراک پیش از بررسی قیمت</small><b className="num">{fa(data.eligible)}</b></div>
      <div className="sa-kpi"><small>محصولات با ارز غیرریالی (ارسال نمی‌شوند)</small><b className="num">{fa(data.skippedCurrency)}</b></div>
      <div className="sa-kpi"><small>خوراک‌های فعال</small><b className="num">{fa([data.settings.torob, data.settings.emalls, data.settings.xml].filter(Boolean).length)}</b></div>
    </div>
    {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
    {error && <Notice tone="error">{error}</Notice>}
    <form className="sa-form" onSubmit={event => void save(event)}>
    <fieldset className="gateway-controls sa-form" disabled={busy || loading}><legend className="sr-only">ویرایش تنظیمات خوراک</legend>
    <div className="fd-grid">
      <FeedCard title="ترب (torob.com)" logo="T" on={current.torob} saved={data.settings.torob} onToggle={toggle('torob')} url={data.urls.torob} steps={[
        'در ترب وارد پنل فروشندگان شوید (torob.com ← ثبت فروشگاه) و دامنهٔ سایت را ثبت کنید.',
        'در بخش «اتصال فروشگاه / API» نوع اتصال را «Torob API نسخهٔ ۳» بگذارید و همین نشانی را وارد کنید.',
        'پس از بررسی ترب، محصولات هر چند ساعت یک‌بار خودکار به‌روز می‌شوند.',
      ]} />
      <FeedCard title="ایمالز (emalls.ir)" logo="E" on={current.emalls} saved={data.settings.emalls} protectedFeed={data.settings.hasEmallsToken} onToggle={toggle('emalls')} url={data.urls.emalls} steps={[
        'در پنل فروشگاه‌های ایمالز ثبت‌نام کنید و فروشگاه را معرفی کنید.',
        'در «وب‌سرویس فروشگاه» همین نشانی را بدهید (اگر رمز گذاشته‌اید، رمز را به‌صورت ?token=… به انتهای نشانی اضافه کنید).',
        'ایمالز صفحه‌به‌صفحه (هر صفحه ۱۰۰ کالا) محصولات را می‌خواند.',
      ]} extra={<label className="sa-field"><span>رمز وب‌سرویس ایمالز (اختیاری) {data.settings.hasEmallsToken && <small>— تنظیم شده، برای حذف «-» وارد کنید</small>}</span><input className="input" type="password" autoComplete="new-password" dir="ltr" value={current.emallsToken} onChange={event => set({ emallsToken: event.target.value })} placeholder="حداقل ۸ نویسه" /></label>} />
      <FeedCard title="خوراک XML عمومی (گوگل مرچنت و سایر سایت‌ها)" logo="X" on={current.xml} saved={data.settings.xml} onToggle={toggle('xml')} url={data.urls.xml} steps={[
        'قالب استاندارد RSS/Google Merchant، برای Google Merchant Center، ترب (روش XML)، بازارهای دیگر و ابزارهای تبلیغاتی.',
        'قیمت در این قالب به ریال (IRR) است، چون استاندارد کد ارز ISO می‌خواهد.',
      ]} />
    </div>
    <section className="sa-card sa-form">
      <header className="sa-card-head"><h2>تنظیمات خوراک</h2></header>
      <label className="sa-check"><input type="checkbox" checked={current.includeOutOfStock} onChange={(e) => set({ includeOutOfStock: e.target.checked })} /> <span>کالاهای ناموجود هم (با وضعیت «ناموجود») فرستاده شوند — ترب توصیه می‌کند تا کالا از فهرست حذف نشود</span></label>
      <div className="sa-cols">
        <label className="sa-field"><span>دسته‌هایی که ارسال نشوند (نامک دسته، با کاما)</span><input className="input" dir="ltr" value={current.exclude} onChange={(e) => set({ exclude: e.target.value })} placeholder="gift-cards, services" /></label>
        <label className="sa-field"><span>پسوند عنوان محصولات (اختیاری)</span><input className="input" value={current.titleSuffix} onChange={(e) => set({ titleSuffix: e.target.value })} placeholder="— گارانتی اصالت" /></label>
      </div>
      <div className="sa-row">
        <button type="submit" className="btn btn-primary" disabled={!dirty}>{busy ? 'در حال ذخیره…' : 'ذخیره'}</button>
        {dirty && <button type="button" className="btn btn-secondary" onClick={() => { setForm(null); setNotice(null) }}>لغو تغییرات</button>}
      </div>
    </section>
    </fieldset>
    </form>
    <FeedPreview data={data.preview} dirty={dirty} loading={loading || busy} onReload={() => void reload()} />
  </StoreShell>
}
