'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { languageName, directionOfLanguage } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { localizedFormPath, type CopyEntry, type FormCopy } from '@/modules/forms/domain/localization'
import type { FormTranslationState } from '@/modules/forms/server/localization'

type Data = FormTranslationState & {
  codes: TranslationLocale[]; locale: TranslationLocale | null; hash: string; source: string; entries: CopyEntry[]
  sourcePublished: boolean; machineEligible: boolean; reusable: FormCopy
}
const endpoint = '/api/admin/forms/localization'

export default function FormLocalization({ id, actorId, slug, dirty }: { id: number; actorId: number; slug: string; dirty: boolean }) {
  const [locale, setLocale] = useState('')
  const [data, setData] = useState<Data | null>(null)
  const [values, setValues] = useState<FormCopy>({})
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null)
  const query = `${endpoint}?form=${id}${locale ? `&locale=${locale}` : ''}`
  useEffect(() => {
    const controller = new AbortController()
    fetch(query, { cache: 'no-store', signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('ترجمه بارگیری نشد')
      return response.json()
    }).then((next: Data) => {
      if (controller.signal.aborted) return
      setData(next)
      setValues(next.draft?.values ?? {})
    }).catch(() => {
      if (!controller.signal.aborted) setNotice({ error: true, text: 'ترجمه بارگیری نشد' })
    })
    return () => controller.abort()
  }, [query, reload])

  async function write(operation: 'draft' | 'publish' | 'withdraw' | 'generate') {
    if (!data?.locale || busy || dirty) return
    setBusy(true)
    setNotice(operation === 'generate' ? { error: false, text: 'در حال ترجمهٔ متن‌ها…' } : null)
    try {
      const response = await fetch(query, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: data.locale, version: data.version, source: data.source, actorId, operation,
          ...(operation === 'draft' ? { values: Object.fromEntries(data.entries.map(entry => [entry.key, values[entry.key] ?? ''])) } : {}),
        }),
      })
      const next = await response.json()
      if (!response.ok) throw new Error(next.error)
      setData({ ...data, ...next })
      if (operation === 'draft' || operation === 'generate') setValues(next.draft?.values ?? {})
      const text = { draft: 'پیش‌نویس ذخیره شد', publish: 'ترجمه منتشر شد', withdraw: 'ترجمه از انتشار خارج شد',
        generate: 'پیش‌نویس خودکار آماده است. متن را پیش از انتشار بازبینی کنید.' }
      setNotice({ error: false, text: text[operation] })
    } catch (error) {
      setNotice({ error: true, text: error instanceof Error ? error.message : 'ذخیره انجام نشد' })
    } finally { setBusy(false) }
  }

  const refresh = () => { setData(null); setNotice(null); setReload(reload + 1) }
  const current = data?.locale
  const baseline = data?.draft ?? data?.live
  const staleDraft = Boolean(data && baseline && (baseline.source !== data.hash ||
    (baseline.sourceVersion && baseline.sourceVersion !== data.source)))
  const machineReady = data?.machineEligible && (!staleDraft || baseline?.basis) &&
    data.entries.some(entry => !entry.manualOnly && !data.reusable[entry.key])
    && data.entries.every(entry => (values[entry.key] ?? '') === (data.draft?.values[entry.key] ?? ''))
  const draftReady = data?.sourcePublished && !staleDraft && data.draft?.source === data.hash &&
    data.entries.every(entry => data.draft?.values[entry.key] && values[entry.key]?.trim() === data.draft.values[entry.key])
  const live = data?.sourcePublished && data.live?.source === data.hash
  const renderEntry = (entry: CopyEntry) => <label key={entry.key} className="sa-field">
    <span dir="auto">{entry.source}</span>
    {entry.manualOnly && <small className="sa-hint">ترجمهٔ دستی. برچسب‌های داخل آکولاد را حفظ کنید.</small>}
    <textarea className="input" rows={entry.source.length > 80 ? 3 : 1} dir={current ? directionOfLanguage(current) : 'auto'}
      aria-label={`ترجمهٔ ${entry.source}`} maxLength={entry.limit} value={values[entry.key] ?? ''}
      onChange={event => setValues(previous => ({ ...previous, [entry.key]: event.target.value }))} />
  </label>
  return <section className="sa-card" aria-labelledby="form-localization-heading">
    <header className="sa-card-head"><h3 id="form-localization-heading">انتشار فرم به زبان دیگر</h3></header>
    {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    {!data && !notice && <p role="status">در حال بارگیری ترجمه…</p>}
    {dirty && <p role="status">ابتدا تغییرات فرم اصلی را ذخیره کنید.</p>}
    {data && !current && <p className="sa-hint">ابتدا زبان انتشار را در <Link href="/admin/languages">تنظیمات زبان</Link> فعال کنید.</p>}
    {data && current && <>
      <div className="sa-field">
        <label htmlFor="form-publication-language">زبان انتشار</label>
        <select id="form-publication-language" className="input" value={current} disabled={busy} onChange={event => {
          if (event.target.value === current) return
          setData(null); setNotice(null); setLocale(event.target.value)
        }}>
          {data.codes.map(code => <option key={code} value={code}>{languageName(code, 'fa')}</option>)}
        </select>
      </div>
      {staleDraft && <p role="status">متن فرم اصلی تغییر کرده است. پیش‌نویس را دوباره بررسی و ذخیره کنید.</p>}
      {live && <Link className="sa-link" href={localizedFormPath(current, slug)}>مشاهدهٔ فرم ترجمه‌شده</Link>}
      <form onSubmit={event => { event.preventDefault(); void write('draft') }}>
        <fieldset disabled={busy || dirty} className="sa-stack">
          <legend>متن‌های ترجمه</legend>
          {data.entries.filter(entry => !entry.validation).map(renderEntry)}
          <details>
            <summary>پیام‌های اعتبارسنجی</summary>
            <p className="sa-hint">برچسب‌های داخل آکولاد را حفظ کنید تا نام فیلد و حد مجاز در پیام نمایش داده شوند.</p>
            <div className="sa-stack">{data.entries.filter(entry => entry.validation).map(renderEntry)}</div>
          </details>
        </fieldset>
        <div className="sa-row-actions">
          <button type="submit" className="btn btn-ghost" disabled={busy || dirty}>ذخیرهٔ پیش‌نویس</button>
          {data.machineEligible && <button type="button" className="btn btn-ghost" disabled={!machineReady || busy || dirty} onClick={() => void write('generate')}>
            {staleDraft && baseline?.basis ? 'ترجمهٔ متن‌های تغییرکرده' : 'ترجمهٔ متن‌های خالی'}
          </button>}
          <button type="button" className="btn btn-primary" disabled={!draftReady || busy || dirty} onClick={() => void write('publish')}>انتشار ترجمه</button>
          {data.live && <button type="button" className="btn btn-ghost" disabled={busy || dirty} onClick={() => void write('withdraw')}>خروج از انتشار</button>}
        </div>
      </form>
    </>}
    <button type="button" className="btn btn-ghost" disabled={busy} onClick={refresh}>بارگیری دوباره</button>
  </section>
}
