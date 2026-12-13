'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { languageName } from '@/i18n/language-direction'
import { isTranslationLocale, translatedLocales, type TranslationLocale } from '@/i18n/publication-languages'
import type { TranslationKind } from '@/modules/content/domain/publication-locales'
import { prepareLegacyTranslation } from './prepareLegacyTranslation'
import styles from './TranslationManager.module.css'

type Item = { id: number; title: string; legacy: boolean; sourceVersion: string }
type List = { items: Item[]; nextAfter: number | null; freeReady: boolean }
type Result = { status: 'running' | 'done' | 'error'; message: string }
const batchSize = 5

export default function TranslationBatch({ initialKind, initialLocale, initialReview }: { initialKind: TranslationKind; initialLocale: TranslationLocale; initialReview: boolean }) {
  const [kind, setKind] = useState(initialKind)
  const [locale, setLocale] = useState<TranslationLocale>(initialLocale)
  const [cursor, setCursor] = useState(0)
  const [queryInput, setQueryInput] = useState('')
  const [query, setQuery] = useState('')
  const [review, setReview] = useState(initialReview)
  const [refresh, setRefresh] = useState(0)
  const [list, setList] = useState<List | null>(null)
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const [results, setResults] = useState<Record<number, Result>>({})
  const [running, setRunning] = useState(false)
  const [listError, setListError] = useState('')
  const [runMessage, setRunMessage] = useState('')
  const stop = useRef(false)
  const eligible = list?.items.filter(item => selected.has(item.id) && results[item.id]?.status !== 'done') || []

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ kind, locale, after: String(cursor), q: query, view: review ? 'review' : 'queue' })
    fetch('/api/admin/content-translations/batch?' + params, { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error((await response.json()).error)
      const data: List = await response.json()
      if (!controller.signal.aborted) setList(data)
    }).catch(error => {
      if (!controller.signal.aborted) setListError(error instanceof Error ? error.message : 'فهرست دریافت نشد.')
    })
    return () => { controller.abort(); stop.current = true }
  }, [kind, locale, cursor, query, review, refresh])

  function reset(next: number) {
    setList(null)
    setListError('')
    setRunMessage('')
    setResults({})
    setSelected(new Set())
    setCursor(next)
    setRefresh(value => value + 1)
  }

  function chooseItem(id: number, checked: boolean) {
    setSelected(current => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  async function run() {
    if (running || !list?.freeReady || !eligible.length) return
    stop.current = false
    setRunning(true)
    setRunMessage('')
    function result(id: number, status: Result['status'], message: string) {
      setResults(current => ({ ...current, [id]: { status, message } }))
    }
    try {
      for (const item of eligible.slice(0, batchSize)) {
        if (stop.current) break
        result(item.id, 'running', 'در حال ترجمه…')
        let legacy = {}
        if (item.legacy) {
          try { legacy = await prepareLegacyTranslation(kind, item.id) }
          catch (error) {
            result(item.id, 'error', error instanceof Error ? error.message : 'تبدیل متن قدیمی انجام نشد.')
            continue
          }
        }
        if (stop.current) {
          result(item.id, 'error', 'در انتظار ترجمه')
          break
        }
        try {
          const response = await fetch(`/api/admin/content-translations/${kind}/${item.id}/${locale}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ freeBatch: true, sourceVersion: item.sourceVersion, updatedAt: null, ...legacy }),
          })
          if (response.ok) {
            result(item.id, 'done', 'پیش‌نویس آمادهٔ بازبینی است.')
            continue
          }
          result(item.id, 'error', (await response.json()).error || 'ترجمه انجام نشد.')
          if (response.status === 401 || response.status === 403 || response.status === 429 || response.status >= 500) {
            setRunMessage('پردازش متوقف شد. وضعیت ردیف را بررسی کنید و برای ادامه فهرست را تازه کنید.')
            break
          }
        } catch {
          result(item.id, 'error', 'پاسخ قطعی دریافت نشد. فهرست را تازه کنید تا پیش‌نویس‌های آماده مشخص شوند.')
          break
        }
      }
    } finally { setRunning(false) }
  }

  return <section className="sa-card" aria-labelledby="translation-batch-title">
    <header className="sa-head"><div>
      <h1 id="translation-batch-title">ترجمهٔ گروهی محتوا</h1>
      <p className="sa-hint">محتوای عمومی، از جمله برگه‌ها و مقاله‌های قدیمی، به پیش‌نویس قابل بازبینی تبدیل می‌شود.</p>
    </div><Link className="btn btn-ghost" href={`/admin/${kind}`}>بازگشت به محتوا</Link></header>
    <div className={styles.actions} role="group" aria-label="مرحلهٔ ترجمه">
      <button className="btn btn-ghost" type="button" disabled={running} aria-pressed={!review}
        onClick={() => { setReview(false); reset(0) }}>در صف ترجمه</button>
      <button className="btn btn-ghost" type="button" disabled={running} aria-pressed={review}
        onClick={() => { setReview(true); reset(0) }}>در صف بازبینی</button>
    </div>
    <fieldset className={`${styles.fields} ${styles.form}`} disabled={running}>
      <div>
        <label className="label" htmlFor="translation-batch-kind">نوع محتوا</label>
        <select id="translation-batch-kind" className="input" value={kind} onChange={event => {
          setKind(event.target.value === 'posts' ? 'posts' : 'pages')
          reset(0)
        }}><option value="pages">برگه‌ها</option><option value="posts">مقاله‌های مجله</option></select>
      </div>
      <div>
        <label className="label" htmlFor="translation-batch-locale">زبان مقصد</label>
        <select id="translation-batch-locale" className="input" value={locale} onChange={event => {
          if (isTranslationLocale(event.target.value)) { setLocale(event.target.value); reset(0) }
        }}>{translatedLocales.map(code => <option key={code} value={code}>{languageName(code, 'fa')}</option>)}</select>
      </div>
    </fieldset>
    <form className={styles.form} onSubmit={event => {
      event.preventDefault()
      if (!running) { setQuery(queryInput.trim()); reset(0) }
    }}>
      <label className="label" htmlFor="translation-batch-search">جست‌وجو در عنوان</label>
      <div className={styles.actions}>
        <input id="translation-batch-search" type="search" className="input" maxLength={120} value={queryInput}
          disabled={running} onChange={event => setQueryInput(event.target.value)} />
        <button className="btn btn-ghost" type="submit" disabled={running}>جست‌وجو</button>
      </div>
    </form>
    {review ? <p className="sa-hint">معنی متن، اصطلاحات، عنوان و توضیح جست‌وجو را در پیش‌نمایش بررسی کنید. انتشار در صفحهٔ بازبینی هر مورد انجام می‌شود.</p>
      : <p className="sa-hint">هر نوبت تا {batchSize} مورد، با سرویس‌های مجاز در سیاست «انتخاب خودکار کم‌هزینه». <Link href="/admin/ai?tab=settings">تنظیمات هوش مصنوعی</Link></p>}
    {!review && list && !list.freeReady && <p role="status">برای شروع، سیاست کم‌هزینه و یک سرویس مجاز را در تنظیمات هوش مصنوعی فعال کنید.</p>}
    <div className={styles.actions}>
      {!review && <button className="btn btn-primary" type="button" disabled={running || !list?.freeReady || !eligible.length} onClick={() => void run()}>ساخت پیش‌نویس‌های انتخاب‌شده</button>}
      {running && <button className="btn btn-ghost" type="button" onClick={() => { stop.current = true; setRunMessage('پس از پایان مورد جاری متوقف می‌شود.') }}>توقف پس از مورد جاری</button>}
      <button className="btn btn-ghost" type="button" disabled={running} onClick={() => reset(0)}>تازه‌کردن فهرست</button>
      {list?.nextAfter != null && <button className="btn btn-ghost" type="button" disabled={running}
        onClick={() => { if (list.nextAfter != null) reset(list.nextAfter) }}>صفحهٔ بعد</button>}
    </div>
    {runMessage && <p role="status">{runMessage}</p>}
    {listError && <p role="alert" className="error-text">{listError}</p>}
    {!list && !listError && <p role="status">در حال بارگیری…</p>}
    {list && !list.items.length && <p>{review ? 'ترجمهٔ آمادهٔ بازبینی پیدا نشد.' : 'در این صفحه محتوای عمومیِ بدون ترجمه پیدا نشد.'}</p>}
    {!!list?.items.length && <ul className={styles.batchList}>
      {list.items.map(item => {
        const status = results[item.id]
        const checked = selected.has(item.id) && status?.status !== 'done'
        return <li key={item.id}>
          {!review && <label><input type="checkbox" checked={checked} disabled={running || status?.status === 'done' || !checked && eligible.length >= batchSize}
            onChange={event => chooseItem(item.id, event.target.checked)} /> {item.title}</label>}
          {status && <span role="status">{status.message}</span>}
          {(review || status?.status === 'done') && <Link href={`/admin/${kind}/translations/${item.id}?locale=${locale}`}>بازبینی ترجمهٔ {item.title}</Link>}
        </li>
      })}
    </ul>}
  </section>
}
