'use client'

import { useState } from 'react'
import { ITEM_LABEL, ITEM_TYPES } from '@/modules/content/domain/items'
import { languageName } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import s from '@/components/Growth.module.css'

type Entry = {
  id: number
  source: string
  original: string
  hash: string
  version: number
  title: string
  summary: string
  body: string
  live: string
  published: boolean
  current: boolean
  stale: boolean
}

function editionLabel(entry: Entry) {
  if (entry.stale) return 'نیازمند به‌روزرسانی'
  if (entry.current) return 'منتشرشده'
  if (entry.live) return 'پیش‌نویس جدید'
  return entry.version ? 'پیش‌نویس' : 'بدون ترجمه'
}

function canPublish(entry: Entry, saved: Entry[] | null) {
  // Editing produces a new object. Only an unchanged, saved selection can be published.
  return entry.version > 0 && !entry.current && !entry.stale && saved?.includes(entry)
}

function PublicationNotice({ entry }: { entry: Entry }) {
  if (!entry.published) return null
  if (!entry.live)
    return (
      <p>
        نسخهٔ قبلی با محتوای اصلی هم‌خوان نیست و نمایش داده نمی‌شود. می‌توانید انتشارش را لغو کنید یا نسخهٔ تازه را پس
        از بازبینی منتشر کنید.
      </p>
    )
  if (entry.current) return null
  return <p>نسخهٔ قبلی روی سایت است. پیش‌نویس جدید هنوز منتشر نشده است.</p>
}

export default function CatalogEditor({
  enabled,
  initialLocale,
}: {
  enabled: TranslationLocale[]
  initialLocale: TranslationLocale
}) {
  const [locale, setLocale] = useState(initialLocale)
  const [type, setType] = useState('product')
  const [q, query] = useState('')
  const [items, list] = useState<Entry[] | null>(null)
  const [entry, select] = useState<Entry | null>(null)
  const [terms, changeTerms] = useState('')
  const [previous, setPrevious] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, report] = useState('')
  const clear = () => {
    list(null)
    select(null)
    report('')
  }
  async function run(action: string) {
    if (busy) return
    setBusy(true)
    report('در حال پردازش…')
    async function request(operation: string) {
      const response = await fetch('/api/admin/content-translations/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: operation,
          type,
          locale,
          q,
          ...(operation === 'terms' ? { terms, previous } : operation === 'list' ? {} : entry),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'عملیات انجام نشد.')
      return result
    }
    try {
      const result = await request(action)
      if (action === 'terms') {
        changeTerms(result.terms)
        setPrevious(result.terms)
        report('واژه‌نامه ذخیره شد.')
      } else if (action === 'generate' && entry) {
        select({ ...entry, title: result.title, summary: result.summary })
        report('پیشنهاد مترجم را بازبینی و سپس ذخیره کنید.')
      } else {
        const data = action === 'list' ? result : await request('list')
        list(data.items)
        setPrevious(data.terms)
        changeTerms(data.terms)
        select(action === 'list' ? null : (data.items.find((x: Entry) => x.id === entry?.id) ?? null))
        report(
          action === 'list'
            ? data.items.length
              ? 'یک مورد را برای ویرایش انتخاب کنید.'
              : 'مورد عمومی پیدا نشد.'
            : action === 'publish'
              ? 'منتشر شد.'
              : action === 'withdraw'
                ? 'از انتشار خارج شد.'
                : 'پیش‌نویس ذخیره شد.',
        )
      }
    } catch (error) {
      report(error instanceof Error ? error.message : 'ارتباط برقرار نشد.')
    } finally {
      setBusy(false)
    }
  }
  if (!enabled.length) return null
  return (
    <details className={s.desk} dir="rtl">
      <summary>ترجمهٔ محتوای ماژول‌ها و واژه‌نامه</summary>
      <p>مدیر کامل می‌تواند معرفی عمومی هر مورد را ترجمه کند. برای مشاهدهٔ ۲۴ مورد اخیر جست‌وجو را خالی بگذارید.</p>
      <div className={s.tools}>
        <label>
          بخش
          <select
            disabled={busy}
            value={type}
            onChange={(e) => {
              setType(e.target.value)
              clear()
            }}
          >
            {ITEM_TYPES.filter((t) => t !== 'post').map((t) => (
              <option key={t} value={t}>
                {ITEM_LABEL[t].many}
              </option>
            ))}
          </select>
        </label>
        <label>
          زبان
          <select
            disabled={busy}
            value={locale}
            onChange={(e) => {
              setLocale(e.target.value as TranslationLocale)
              clear()
            }}
          >
            {enabled.map((code) => (
              <option key={code} value={code}>
                {languageName(code)}
              </option>
            ))}
          </select>
        </label>
        <label>
          جست‌وجو
          <input
            maxLength={100}
            disabled={busy}
            value={q}
            onChange={(e) => {
              query(e.target.value)
              clear()
            }}
          />
        </label>
        <button disabled={busy} onClick={() => void run('list')}>
          بارگذاری
        </button>
      </div>
      {items && (
        <>
          <details>
            <summary>واژه‌نامهٔ این زبان برای ماژول‌ها، صفحات و مجله</summary>
            <label>
              در هر خط یک جفت واژه، مانند موبوکام = MoboCom
              <textarea
                className="input"
                rows={5}
                disabled={busy}
                value={terms}
                maxLength={4000}
                onChange={(e) => changeTerms(e.target.value)}
              />
            </label>
            <button disabled={busy || terms === previous} onClick={() => void run('terms')}>
              ذخیرهٔ واژه‌نامه
            </button>
          </details>
          <label>
            محتوای عمومی
            <select
              value={entry?.id ?? ''}
              disabled={busy}
              onChange={(e) => {
                select(items.find((x) => x.id === Number(e.target.value)) ?? null)
                report('')
              }}
            >
              <option value="">انتخاب کنید</option>
              {items.map((x) => (
                <option key={x.id} value={x.id}>
                  {editionLabel(x)} · {x.source}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {entry && (
        <div className={s.metric}>
          <h3>{entry.source}</h3>
          <p>{entry.original}</p>
          <PublicationNotice entry={entry} />
          <div className={s.tools}>
            {entry.live && (
              <a className={s.link} href={entry.live}>
                نسخهٔ منتشرشده
              </a>
            )}
            <button disabled={busy} onClick={() => void run('generate')}>
              پیشنهاد ترجمهٔ رایگان عنوان و خلاصه
            </button>
          </div>
          <label>
            عنوان
            <input
              dir="auto"
              value={entry.title}
              disabled={busy}
              maxLength={200}
              onChange={(e) => select({ ...entry, title: e.target.value })}
            />
          </label>
          <label>
            خلاصه
            <textarea
              className="input"
              dir="auto"
              rows={3}
              value={entry.summary}
              disabled={busy}
              maxLength={600}
              onChange={(e) => select({ ...entry, summary: e.target.value })}
            />
          </label>
          <label>
            متن تکمیلی
            <textarea
              className="input"
              dir="auto"
              rows={6}
              value={entry.body}
              disabled={busy}
              maxLength={12000}
              onChange={(e) => select({ ...entry, body: e.target.value })}
            />
          </label>
          <div className={s.tools}>
            <button disabled={busy || !entry.title.trim() || !entry.summary.trim()} onClick={() => void run('save')}>
              ذخیرهٔ پیش‌نویس
            </button>
            <button
              className={s.primary}
              disabled={busy || !canPublish(entry, items)}
              onClick={() => void run('publish')}
            >
              بازبینی کردم، منتشر شود
            </button>
            {entry.published && (
              <button disabled={busy} onClick={() => void run('withdraw')}>
                لغو انتشار
              </button>
            )}
          </div>
        </div>
      )}
      <p role="status">{status}</p>
    </details>
  )
}
