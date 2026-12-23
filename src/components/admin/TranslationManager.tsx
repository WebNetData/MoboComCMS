'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { directionOfLanguage, languageName, languageTag } from '@/i18n/language-direction'
import { isTranslationLocale, translatedLocales, type TranslationLocale } from '@/i18n/publication-languages'
import { localizedPath, type TranslationKind } from '@/modules/content/domain/publication-locales'
import styles from './TranslationManager.module.css'
import { prepareLegacyTranslation } from './prepareLegacyTranslation'

type Details = { title: string; slug: string; summary: string }
type Translation = Details & {
  id: number; updatedAt: string; publishedAt: string | null; liveSlug: string;
  sourceVersion: string; sourceChanged: boolean; hasDocument: boolean; pendingChanges: boolean
  hasTranslationBaseline: boolean; canRefreshTranslation: boolean
}
type View = {
  translation: Translation | null; source: { title: string; generationVersion: string; legacy: boolean; canGenerate: boolean };
  history?: { version: number; at: string }[]
}

const blank = { title: '', slug: '', summary: '' }
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })

export default function TranslationManager({ kind, id }: { kind: TranslationKind; id: number }) {
  const initial = useSearchParams().get('locale')
  const [locale, setLocale] = useState<TranslationLocale>(isTranslationLocale(initial) ? initial : 'en')
  const endpoint = `/api/admin/content-translations/${kind}/${id}/${locale}`
  const lang = languageTag(locale), dir = directionOfLanguage(locale)
  const [view, setView] = useState<View | null>(null)
  const [fields, setFields] = useState<Details>(blank)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [generation, reload] = useState(0)
  const row = view?.translation
  const dirty = Object.keys(blank).some(key => fields[key as keyof Details] !== (row?.[key as keyof Details] ?? ''))

  function changeLanguage(next: string) {
    if (!isTranslationLocale(next) || next === locale || busy) return
    if (dirty && !window.confirm('تغییر زبان، ویرایش‌های ذخیره‌نشدهٔ این فرم را کنار می‌گذارد. ادامه می‌دهید؟')) return
    setView(null)
    setFields(blank)
    setPreview(null)
    setError('')
    setConflict(false)
    setMessage('')
    setLocale(next)
  }

  useEffect(() => {
    const controller = new AbortController()
    fetch(endpoint, { cache: 'no-store', signal: controller.signal }).then(async res => {
      const data = await res.json()
      if (controller.signal.aborted) return
      if (!res.ok) throw new Error(data.error)
      setView(data)
      setFields(data.translation || blank)
      setError('')
      setConflict(false)
    }).catch(error => {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'دریافت ترجمه ممکن نشد.')
    })
    return () => controller.abort()
  }, [endpoint, generation])

  async function save(action: 'create' | 'details' | 'publish' | 'withdraw' | 'machine' | 'refresh' | 'baseline') {
    if (busy) return
    const machine = action === 'machine' || action === 'refresh'
    if ((machine || action === 'baseline') && (!view?.source.canGenerate || dirty)) return
    setBusy(true)
    setError('')
    setConflict(false)
    setMessage('')
    try {
      const body = machine && view ? {
        updatedAt: row?.updatedAt ?? null, sourceVersion: view.source.generationVersion,
        ...(view.source.legacy ? await prepareLegacyTranslation(kind, id) : {}),
        ...(action === 'refresh' && { refreshChanged: true }),
      } : {
        action, title: fields.title, slug: fields.slug, summary: fields.summary, updatedAt: row?.updatedAt,
        sourceVersion: action === 'baseline' ? view?.source.generationVersion : row?.sourceVersion,
      }
      const res = await fetch(endpoint, {
        method: machine ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        setConflict(data.code === 'TRANSLATION_REFRESH_CONFLICT')
        throw new Error(data.error)
      }
      setView(current => current && { ...current, translation: data })
      setFields(data)
      setPreview(null)
      setMessage(action === 'refresh' ? 'بخش‌های تغییرکرده در پیش‌نویس به‌روزرسانی شدند. پیش از انتشار، آن‌ها را بازبینی کنید.'
        : action === 'baseline' ? 'مبنای بازبینی ثبت شد.'
        : action === 'machine' ? 'ترجمهٔ خودکار در پیش‌نویس ذخیره شد. پیش از انتشار آن را بازبینی کنید.'
        : action === 'publish' ? 'ترجمه منتشر شد.' : action === 'withdraw' ? 'ترجمه از انتشار خارج شد.' : 'پیش‌نویس ذخیره شد.')
      const history = await fetch(endpoint, { cache: 'no-store' }).then(async response => {
        return response.ok ? (await response.json() as View).history : undefined
      }).catch(() => undefined)
      if (history) setView(current => current && { ...current, history })
    } catch (error) {
      setError(error instanceof Error ? error.message : 'عملیات انجام نشد.')
    } finally { setBusy(false) }
  }

  async function showPreview() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch(endpoint + '?preview=1', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setPreview(data.html)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'نمایش پیش‌نویس ممکن نشد.')
    } finally { setBusy(false) }
  }

  return <section className="sa-card">
    <header className="sa-head"><div>
      <h1>ترجمه‌ها</h1>
      {view && <p className="sa-hint">{view.source.title}</p>}
    </div><Link className="btn btn-ghost" href={`/admin/${kind}`}>بازگشت به محتوا</Link></header>
    <div className={styles.form}>
      <label className="label" htmlFor="translation-language">زبان ترجمه</label>
      <select className="input" id="translation-language" value={locale} disabled={busy}
        onChange={event => changeLanguage(event.target.value)}>
        {translatedLocales.map(option => <option key={option} value={option}>{languageName(option, 'fa')} · {languageName(option)}</option>)}
      </select>
    </div>
    {error && <p role="alert" className="error-text">{error} <button type="button" className="btn btn-ghost btn-sm" onClick={() => reload(value => value + 1)}>بارگیری آخرین نسخه</button></p>}
    {message && <p role="status">{message}</p>}
    {!view && !error && <p role="status">در حال بارگیری…</p>}
    {view && <>
      <p>{row?.publishedAt ? 'منتشرشده' : 'پیش‌نویس'}{row?.publishedAt && row.pendingChanges ? ' · دارای تغییر منتشرنشده' : ''}</p>
      {row?.sourceChanged && <p role="status">متن مرجع پس از آخرین انتشار ترجمه تغییر کرده است. قبل از انتشار دوباره آن را مرور کنید.</p>}
      <div className={styles.actions}>
        {row?.canRefreshTranslation && <button type="button" className="btn btn-primary" aria-describedby="translation-machine-hint"
          disabled={busy || dirty || !view.source.canGenerate} onClick={() => void save('refresh')}>ترجمهٔ بخش‌های تغییرکرده</button>}
        <button type="button" className={row?.canRefreshTranslation ? 'btn btn-ghost' : 'btn btn-primary'} aria-describedby="translation-machine-hint" disabled={busy || dirty || !view.source.canGenerate}
          onClick={() => {
            if (!row || window.confirm('ترجمهٔ خودکار متن، عنوان و توضیح پیش‌نویس را جایگزین می‌کند. ادامه می‌دهید؟')) void save('machine')
          }}>{row ? 'بازسازی پیش‌نویس با ترجمهٔ خودکار' : 'ایجاد پیش‌نویس با ترجمهٔ خودکار'}</button>
        {!view.source.legacy && row?.hasDocument && (!row.hasTranslationBaseline || conflict) && <button type="button"
          className="btn btn-ghost" disabled={busy || dirty || !view.source.canGenerate || !row.title || !row.summary}
          onClick={() => {
            if (window.confirm('تأیید می‌کنید پیش‌نویس فعلی را با متن مرجع مقایسه و بازبینی کرده‌اید؟')) void save('baseline')
          }}>ثبت مبنای بازبینی</button>}
        {busy && <span role="status">در حال پردازش…</span>}
      </div>
      <p className="sa-hint" id="translation-machine-hint">{view.source.canGenerate
        ? row?.canRefreshTranslation
          ? 'فقط متن بلوک‌ها و مشخصات تغییرکرده به سرویس ترجمه فرستاده می‌شود. نتیجه ابتدا در پیش‌نویس ذخیره می‌شود.'
          : 'متن عمومی به سرویس تنظیم‌شدهٔ هوش مصنوعی فرستاده می‌شود. پیش‌نویس قابل ویرایش و انتشار از همین صفحه است.'
        : 'با انتشار عمومی محتوای مرجع، ترجمهٔ خودکار فعال می‌شود.'}</p>
      <form className={styles.form} onSubmit={event => { event.preventDefault(); void save(row ? 'details' : 'create') }}>
        <fieldset className={styles.fields} disabled={busy}>
          <div className={styles.field}>
            <label className="label" htmlFor="translation-title">عنوان ترجمه</label>
            <input className="input" id="translation-title" required maxLength={200} dir={dir} lang={lang} value={fields.title} onChange={event => setFields({ ...fields, title: event.target.value })} />
          </div>
          <div className={styles.field}>
            <label className="label" htmlFor="translation-slug">نامک ترجمه</label>
            <input className="input" id="translation-slug" required maxLength={120} dir="ltr" lang={lang} aria-describedby={fields.slug ? 'translation-public-url' : undefined} value={fields.slug} onChange={event => setFields({ ...fields, slug: event.target.value })} />
            {fields.slug && <p id="translation-public-url" className="sa-hint" dir="ltr">{localizedPath(locale, kind, fields.slug)}</p>}
          </div>
          <div className={styles.field}>
            <label className="label" htmlFor="translation-summary">توضیح ترجمه برای جست‌وجو</label>
            <textarea className="input" id="translation-summary" rows={3} maxLength={320} dir={dir} lang={lang} value={fields.summary} onChange={event => setFields({ ...fields, summary: event.target.value })} />
          </div>
          <div><button type="submit" className="btn btn-primary" disabled={!dirty}>{row ? 'ذخیرهٔ مشخصات' : 'ساخت پیش‌نویس'}</button></div>
        </fieldset>
      </form>
      {row && <div className={styles.actions}>
        <Link className="btn btn-ghost" href={`/admin/editor/${kind}/${id}?locale=${locale}`}>ویرایش متن ترجمه</Link>
        <button type="button" className="btn btn-ghost" disabled={busy || !row.hasDocument} onClick={() => void showPreview()}>پیش‌نمایش پیش‌نویس</button>
        <button type="button" className="btn btn-primary" disabled={busy || dirty || !row.hasDocument || !row.summary || (!!row.publishedAt && !row.pendingChanges && !row.sourceChanged)} onClick={() => void save('publish')}>انتشار ترجمه</button>
        {row.publishedAt && <>
          <Link className="btn btn-ghost" href={localizedPath(locale, kind, row.liveSlug)}>مشاهدهٔ نسخهٔ عمومی</Link>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void save('withdraw')}>خروج از انتشار</button>
        </>}
      </div>}
      {preview !== null && <section className={styles.preview} aria-label="پیش‌نمایش ترجمه">
        <h2>پیش‌نمایش متن</h2>
        <div className={`mcb-document ${styles.content}`} lang={lang} dir={dir} dangerouslySetInnerHTML={{ __html: preview }} />
      </section>}
      {!!view.history?.length && <details className={styles.history}>
        <summary>تاریخچهٔ تغییرات</summary>
        <ol>{view.history.map(item => <li key={item.version}>نسخهٔ {item.version} · <time dateTime={item.at}>{date.format(new Date(item.at))}</time></li>)}</ol>
      </details>}
    </>}
  </section>
}
