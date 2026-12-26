'use client'

import EditionCoverage from './EditionCoverage'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { languageName } from '@/i18n/language-direction'
import { isTranslationLocale, translatedLocales, type TranslationLocale } from '@/i18n/publication-languages'
import type { TranslationKind } from '@/modules/content/domain/publication-locales'
import { prepareLegacyTranslation } from './prepareLegacyTranslation'
import op from './Operations.module.css'
import styles from './TranslationManager.module.css'

type Item = { id: number; title: string; legacy: boolean; reviewLegacy?: boolean; sourceVersion: string; publication?: { title: string; path: string; hasSummary: boolean; sourceChanged: boolean } | null }
type List = { items: Item[]; nextAfter: number | null; freeReady: boolean }
type Result = { status: 'running' | 'done' | 'error'; message: string }
const batchSize = 5

export default function TranslationBatch({ enabled = [], initialPublished = false, initialKind, initialLocale, initialReview }: { enabled?: TranslationLocale[]; initialPublished?: boolean; initialKind: TranslationKind; initialLocale: TranslationLocale; initialReview: boolean }) {
  const [kind, setKind] = useState(initialKind)
  const [locale, setLocale] = useState<TranslationLocale>(initialLocale)
  const [cursor, setCursor] = useState(0)
  const [queryInput, setQueryInput] = useState('')
  const [query, setQuery] = useState('')
  const [published, setPublished] = useState(initialPublished)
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
    const params = new URLSearchParams({ kind, locale, after: String(cursor), q: query, view: published ? 'published' : review ? 'review' : 'queue' })
    fetch('/api/admin/content-translations/batch?' + params, { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error((await response.json()).error)
      const data: List = await response.json()
      if (!controller.signal.aborted) setList(data)
    }).catch(error => {
      if (!controller.signal.aborted) setListError(error instanceof Error ? error.message : 'فهرست دریافت نشد.')
    })
    return () => { controller.abort(); stop.current = true }
  }, [published, kind, locale, cursor, query, review, refresh])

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

  return <section className={`sa-card ${styles.editions}`} aria-labelledby="translation-batch-title">
    <header className="sa-head"><div>
      <h1 id="translation-batch-title">ترجمهٔ گروهی محتوا</h1>
      <p className="sa-hint">محتوای عمومی، از جمله برگه‌ها و مقاله‌های قدیمی، به پیش‌نویس قابل بازبینی تبدیل می‌شود.</p>
    </div><Link className="btn btn-ghost" href={`/admin/${kind}`}>بازگشت به محتوا</Link></header>
    {!running && <EditionCoverage key={JSON.stringify([kind,locale,query])} scope={{ kind, locale, query }} />}
    <section className={op.panel} data-tone="sea">
      <div className={op.head}><h2>نسخه‌های زبانی سایت</h2><Link href="/admin/languages">مدیریت زبان‌ها</Link></div>
      <div className={op.controls} role="group" aria-label="زبان‌های انتخاب‌شده">
        {enabled.map(code => <button key={code} type="button" disabled={running} aria-pressed={code===locale} onClick={() => { setLocale(code); reset(0) }}>
          {languageName(code,'fa')} <bdi dir="ltr">/{code}</bdi></button>)}
      </div>
      {!enabled.includes(locale) && <p>این زبان در فهرست انتخاب‌شدهٔ سایت نیست. تنظیمات زبان‌ها را بررسی کنید.</p>}
      <div className={op.controls} role="group" aria-label="مرحلهٔ ترجمه">
      <button className="btn btn-ghost" type="button" disabled={running} aria-pressed={!published && !review}
        onClick={() => { setPublished(false); setReview(false); reset(0) }}>در صف ترجمه</button>
      <button className="btn btn-ghost" type="button" disabled={running} aria-pressed={review}
        onClick={() => { setPublished(false); setReview(true); reset(0) }}>در صف بازبینی</button>
        <button type="button" disabled={running} aria-pressed={published} onClick={() => { setPublished(true); setReview(false); reset(0) }}>بررسی سئوی نسخه‌های منتشرشده</button>
      </div>
      {published && list && <dl className={op.stats}>
        <div><dt>منتشرشده در این صفحه</dt><dd>{list.items.length.toLocaleString('fa-IR')}</dd></div>
        <div><dt>بازبینی متن مبدأ</dt><dd>{list.items.filter(item => item.publication?.sourceChanged).length.toLocaleString('fa-IR')}</dd></div>
        <div><dt>بدون خلاصهٔ ترجمه‌شده</dt><dd>{list.items.filter(item => !item.publication?.hasSummary).length.toLocaleString('fa-IR')}</dd></div>
      </dl>}
    </section>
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
    {published ? <p>نشانی و خلاصهٔ نسخهٔ منتشرشده را بررسی کنید. وضعیت ایندکس موتور جست‌وجو جداگانه بررسی می‌شود.</p> : review ? <p className="sa-hint">معنی متن، اصطلاحات، عنوان و توضیح جست‌وجو را در پیش‌نمایش بررسی کنید. انتشار در صفحهٔ بازبینی هر مورد انجام می‌شود.</p>
      : <p className="sa-hint">هر نوبت تا {batchSize} مورد، با سرویس‌های مجاز در سیاست «انتخاب خودکار کم‌هزینه». <Link href="/admin/ai?tab=settings">تنظیمات هوش مصنوعی</Link></p>}
    {!published && !review && list && !list.freeReady && <p role="status">برای شروع، سیاست کم‌هزینه و یک سرویس مجاز را در تنظیمات هوش مصنوعی فعال کنید.</p>}
    <div className={styles.actions}>
      {!published && !review && <button className="btn btn-primary" type="button" disabled={running || !list?.freeReady || !eligible.length} onClick={() => void run()}>ساخت پیش‌نویس‌های انتخاب‌شده</button>}
      {running && <button className="btn btn-ghost" type="button" onClick={() => { stop.current = true; setRunMessage('پس از پایان مورد جاری متوقف می‌شود.') }}>توقف پس از مورد جاری</button>}
      <button className="btn btn-ghost" type="button" disabled={running} onClick={() => reset(0)}>تازه‌کردن فهرست</button>
      {list?.nextAfter != null && <button className="btn btn-ghost" type="button" disabled={running}
        onClick={() => { if (list.nextAfter != null) reset(list.nextAfter) }}>صفحهٔ بعد</button>}
    </div>
    {runMessage && <p role="status">{runMessage}</p>}
    {listError && <p role="alert" className="error-text">{listError}</p>}
    {!list && !listError && <p role="status">در حال بارگیری…</p>}
    {list && !list.items.length && <p>{published ? 'نسخهٔ منتشرشده‌ای در این صفحه پیدا نشد.' : review ? 'ترجمهٔ آمادهٔ بازبینی پیدا نشد.' : 'در این صفحه محتوای عمومیِ بدون ترجمه پیدا نشد.'}</p>}
    {!!list?.items.length && <ul className={styles.batchList}>
      {list.items.map(item => {
        const status = results[item.id]
        const checked = selected.has(item.id) && status?.status !== 'done'
        return <li key={item.id}>
          {!published && !review && <label><input type="checkbox" checked={checked} disabled={running || status?.status === 'done' || !checked && eligible.length >= batchSize}
            onChange={event => chooseItem(item.id, event.target.checked)} /> {item.title}</label>}
          {item.reviewLegacy && <div>
            <p className="sa-hint">کارگر پس‌زمینه این ساختار را تبدیل نمی‌کند. تبدیل در مرورگر را امتحان کنید. اگر تبدیل کامل نبود، قالب‌بندی مبدأ را در ویرایشگر بررسی کنید.</p>
            <Link href={`/admin/${kind}/translations/${item.id}?locale=${locale}`}>ساخت پیش‌نویس دستی «{item.title}»</Link>
            <Link href={`/admin/editor/${kind}/${item.id}`}>بررسی متن مبدأ «{item.title}»</Link>
          </div>}
          {published && <div>
            <strong dir="auto">{item.publication?.title || item.title}</strong>
            {item.publication ? <>
              <p><a href={item.publication.path} target="_blank" rel="noopener noreferrer"><bdi dir="ltr">{decodeURIComponent(item.publication.path)}</bdi></a></p>
              <small>{item.publication.sourceChanged ? 'متن مبدأ نیاز به بازبینی دارد' : 'مطابق آخرین بازبینی'} · {item.publication.hasSummary ? 'خلاصه دارد' : 'خلاصه را تکمیل کنید'}</small>
            </> : <p>نشانی انتشار قابل بررسی نیست.</p>}
          </div>}
          {status && <span role="status">{status.message}</span>}
          {(published || review || status?.status === 'done') && <Link href={`/admin/${kind}/translations/${item.id}?locale=${locale}`}>بازبینی ترجمهٔ {item.title}</Link>}
        </li>
      })}
    </ul>}
  </section>
}
