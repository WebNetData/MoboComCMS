'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { languageName } from '@/i18n/language-direction'
import { ITEM_LABEL } from '@/modules/content/domain/items'
import s from '@/components/Growth.module.css'
import { EditionCoverageError, readCoveragePage, type CoveragePage, type ContentCoverageScope } from './edition-coverage-reader'

const empty: CoveragePage = { counts: [], total: 0, nextAfter: 0 }
const fa = (n: number) => n.toLocaleString('fa-IR')

function coverageDescription(scope: ContentCoverageScope) {
  if ('type' in scope) return {
    heading: 'گزارش پوشش ترجمهٔ ' + ITEM_LABEL[scope.type].many,
    description: 'همهٔ موارد عمومی این بخش در زبان‌های فعال بررسی می‌شوند. درصدها مربوط به نسخه‌های قابل نمایش فعلی‌اند.',
  }
  if (scope.kind === 'forms') return {
    heading: 'گزارش پوشش ترجمهٔ فرم‌های عمومی',
    description: 'درصد هر زبان سهم فرم‌های عمومی با ترجمهٔ قابل نمایش است.',
  }
  return {
    heading: 'گزارش پوشش ترجمه و سئوی زبان‌ها',
    description: 'زبان فعلی و زبان‌های فعال برای ' + (scope.kind === 'posts' ? 'مقالات' : 'برگه‌های') + ' عمومی'
      + (scope.query ? ' با فیلتر «' + scope.query + '»' : '') + ' بررسی می‌شوند. درصدها سهم نسخه‌های منتشرشده در محتوای بررسی‌شده هستند.',
  }
}

export default function EditionCoverage({ scope }: { scope: ContentCoverageScope }) {
  const catalog = 'type' in scope
  const forms = !catalog && scope.kind === 'forms'
  const { heading, description } = coverageDescription(scope)
  const [stats, setStats] = useState(empty)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  async function scan(start: CoveragePage) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setRunning(true)
    setError('')
    let value = start
    setStats(value)
    try {
      while (value.nextAfter !== null && !controller.signal.aborted) {
        const page = await readCoveragePage(scope, value.nextAfter, controller.signal)
        if (controller.signal.aborted) break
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
                  stale: (old.stale ?? 0) + (row.stale ?? 0),
                  withoutBody: (old.withoutBody ?? 0) + (row.withoutBody ?? 0),
                }
              : row
          }),
        }
        setStats(value)
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof EditionCoverageError && [401, 403, 404].includes(error.status)) setStats(empty)
        setError((error instanceof Error && error.message) || 'گزارش کامل نشد. دسترسی و ارتباط را بررسی و دوباره تلاش کنید.')
      }
    } finally {
      pending.current = null
      setRunning(false)
    }
  }
  return (
    <details className={s.desk} data-hue="sea">
      <summary>{heading}</summary>
      <p>{description}</p>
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
              {fa(row.live)} منتشرشده · {!forms && (fa(row.incomplete) + ' بدون خلاصه · ')}
              {fa(row.unpublished)} نسخهٔ منتشرنشده ·{' '}
              {fa(row.missing)} فاقد نسخه
              {(catalog || forms) && (' · ' + fa(row.stale ?? 0) + ' انتشار قدیمی')}
              {catalog && (' · ' + fa(row.withoutBody ?? 0) + ' نسخهٔ منتشرشده بدون متن تکمیلی')}
            </small>
            {!!stats.total && <progress aria-label={languageName(row.code)} value={row.live} max={stats.total} />}
          </div>
          {!catalog && !forms && <Link
            className={s.link}
            href={'/admin/translations?kind=' + scope.kind + '&locale=' + row.code + '&view=published'}
          >
            نسخه‌های منتشرشده
          </Link>}
        </div>
      ))}
    </details>
  )
}
