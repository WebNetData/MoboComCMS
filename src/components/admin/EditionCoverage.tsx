'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { languageName } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import type { TranslationKind } from '@/modules/content/domain/publication-locales'
import s from '@/components/Growth.module.css'

type Counts = { code: TranslationLocale; live: number; unpublished: number; missing: number; incomplete: number }
type Stats = { counts: Counts[]; total: number; nextAfter: number | null }
const empty: Stats = { counts: [], total: 0, nextAfter: 0 }
const fa = (n: number) => n.toLocaleString('fa-IR')
export default function EditionCoverage({
  kind,
  locale,
  query,
}: {
  kind: TranslationKind
  locale: TranslationLocale
  query: string
}) {
  const [stats, setStats] = useState(empty)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  async function scan(start: Stats) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setRunning(true)
    setError('')
    let value = start
    setStats(value)
    try {
      while (value.nextAfter !== null && !controller.signal.aborted) {
        const params = new URLSearchParams({
          kind,
          locale,
          q: query,
          view: 'coverage',
          after: String(value.nextAfter),
        })
        const response = await fetch('/api/admin/content-translations/batch?' + params, {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok) throw Error()
        const page: Stats = await response.json()
        if (controller.signal.aborted) break
        if (!page.counts?.length || (page.nextAfter !== null && page.nextAfter <= value.nextAfter)) throw Error()
        if (
          value.counts.length &&
          value.counts.map((row) => row.code).join() !== page.counts.map((row) => row.code).join()
        ) {
          setStats(empty)
          setError('زبان‌ها تغییر کرده‌اند. بررسی را دوباره شروع کنید.')
          return
        }
        value = {
          nextAfter: page.nextAfter,
          total: value.total + page.total,
          counts: page.counts.map((row, i) => {
            const old = value.counts[i]
            return old
              ? {
                  code: row.code,
                  live: old.live + row.live,
                  missing: old.missing + row.missing,
                  unpublished: old.unpublished + row.unpublished,
                  incomplete: old.incomplete + row.incomplete,
                }
              : row
          }),
        }
        setStats(value)
      }
    } catch {
      if (!controller.signal.aborted) setError('گزارش کامل نشد. دسترسی و ارتباط را بررسی و دوباره تلاش کنید.')
    } finally {
      pending.current = null
      setRunning(false)
    }
  }
  return (
    <details className={s.desk} data-hue="sea">
      <summary>گزارش پوشش ترجمه و سئوی زبان‌ها</summary>
      <p>
        زبان فعلی و زبان‌های فعال را برای {kind === 'posts' ? 'مقالات' : 'برگه‌های'} عمومی
        {query ? ' با فیلتر «' + query + '»' : ''} بررسی می‌کند. درصدها سهم نسخه‌های منتشرشده در محتوای بررسی‌شده
        هستند.
      </p>
      <div className={s.tools}>
        {running ? (
          <button type="button" onClick={() => pending.current?.abort()}>
            توقف بررسی
          </button>
        ) : (
          <>
            <button type="button" className={s.primary} onClick={() => void scan(empty)}>
              بررسی از ابتدا
            </button>
            {!!stats.nextAfter && (
              <button type="button" onClick={() => void scan(stats)}>
                ادامهٔ بررسی
              </button>
            )}
          </>
        )}
        {!!stats.counts.length && (
          <span role="status">
            {fa(stats.total)} مورد · {stats.nextAfter === null ? 'پایان بررسی' : running ? 'در حال بررسی' : 'ناقص'}
          </span>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {stats.counts.map((row) => (
        <div className={s.row} key={row.code}>
          <div>
            <strong>
              {languageName(row.code)} ·{' '}
              {stats.total
                ? (row.live / stats.total).toLocaleString('fa-IR', { style: 'percent', maximumFractionDigits: 1 })
                : '—'}
            </strong>
            <small>
              {fa(row.live)} منتشرشده · {fa(row.incomplete)} بدون خلاصه · {fa(row.unpublished)} نسخهٔ منتشرنشده ·{' '}
              {fa(row.missing)} فاقد نسخه
            </small>
            {!!stats.total && <progress aria-label={languageName(row.code)} value={row.live} max={stats.total} />}
          </div>
          <Link
            className={s.link}
            href={'/admin/translations?kind=' + kind + '&locale=' + row.code + '&view=published'}
          >
            نسخه‌های منتشرشده
          </Link>
        </div>
      ))}
    </details>
  )
}
