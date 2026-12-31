'use client'

import { useRef, useState } from 'react'
import type { LinkedStyle } from '@/modules/site/domain/builder-linked-styles'
import { styleListVersion } from '@/modules/site/domain/builder-style-file'
import { loadKit } from './kit-panel'
import './style-usage.css'

type L = (en: string, fa: string) => string
type Row = { pageId: string; name: string; nameEn: string; direct: number; inherited: number }
type Usage = { rows: Row[]; next: string | null; version: string }

function title(row: Row, L: L) {
  if (row.pageId === 'home') return L('Homepage', 'صفحهٔ اصلی')
  if (row.pageId === 'blog') return L('Journal', 'مجله')
  return L(row.nameEn || row.name, row.name) || row.pageId
}

function UsageList({ data, L }: { data: Usage; L: L }) {
  const { rows, next } = data
  const number = (n: number) => n.toLocaleString(L('en', 'fa-IR'))
  const count = number(rows.length)
  const direct = number(rows.reduce((n, row) => n + row.direct, 0))
  const inherited = number(rows.reduce((n, row) => n + row.inherited, 0))
  if (!rows.length) return <p role="status">{L('No links found in accessible designs.', 'در طرح‌های قابل دسترس اتصالی پیدا نشد.')}</p>
  return <>
    <p role="status" data-style-usage-status="">
      {next ? L('Partial results', 'نتایج تا اینجا') : L('Saved designs', 'طرح‌های ذخیره‌شده')}
      {' · '}{L(`${count} designs, ${direct} direct and ${inherited} inherited links`,
        `${count} طرح، ${direct} اتصال مستقیم و ${inherited} اتصال ارثی`)}
    </p>
    <ul className="bld-usage-list" data-style-usage-rows="">
      {rows.map(row => <li key={row.pageId} data-style-usage-row={row.pageId}>
        <a href={'/admin/builder/' + row.pageId} target="_blank" rel="noopener noreferrer" data-style-usage-link="">
          <bdi>{title(row, L)}</bdi> <span aria-hidden="true">↗</span>
          <span className="sr-only">{L(' (new tab)', ' (برگهٔ جدید)')}</span>
        </a>
        <div>
          <span data-style-usage-direct="">{L('Direct', 'مستقیم')} {number(row.direct)}</span>
          {' · '}<span data-style-usage-inherited="">{L('Inherited', 'ارثی')} {number(row.inherited)}</span>
        </div>
      </li>)}
    </ul>
  </>
}

export default function StyleUsage({ id, styles, L }: { id: string; styles: LinkedStyle[]; L: L }) {
  const pending = useRef(false)
  const [data, setData] = useState<Usage>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const version = styleListVersion(styles)
  const stale = !!data && data.version !== version

  async function read(after?: string) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const params = new URLSearchParams({ styleUsage: id })
      if (after) params.set('after', after)
      const response = await fetch('/api/admin/builder/kit?' + params, { cache: 'no-store' })
      if (!response.ok) {
        if (response.status < 500) setData(undefined)
        throw new Error('Unavailable')
      }
      const { usage }: { usage: Usage } = await response.json()
      if (usage.version !== version) {
        setData(undefined)
        const kit = await loadKit(true)
        if (!kit.unavailable) window.dispatchEvent(new Event('mc-builder-kit'))
        setError(L('The style library changed. Check the selection and retry.', 'کتابخانه تغییر کرده است. انتخاب را بررسی کنید و دوباره تلاش کنید.'))
        return
      }
      const rows = after && data ? [...data.rows, ...usage.rows] : usage.rows
      setData({ ...usage, rows })
    } catch {
      setError(L('Could not load saved links. Try again.', 'دریافت اتصال‌های ذخیره‌شده ممکن نشد. دوباره تلاش کنید.'))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return <details className="bld-style-usage" data-style-usage="">
    <summary>{L('Where is this style used?', 'این استایل کجا استفاده شده؟')}</summary>
    <p>{L('Counts links to this style and its descendants in saved designs you can access. Private drafts and pages embedding those designs are excluded. Local overrides can change what visitors see.',
      'اتصال به این استایل و زیرمجموعه‌هایش در طرح‌های ذخیره‌شدهٔ در دسترس شما شمرده می‌شود. پیش‌نویس‌های شخصی و صفحه‌های میزبان قالب در شمارش نمی‌آیند. تنظیمات محلی ممکن است ظاهر را تغییر دهند.')}</p>
    <div aria-busy={busy}>
      {stale && <p role="status">{L('Style library changed. Refresh the list.', 'کتابخانه تغییر کرد. فهرست را تازه کنید.')}</p>}
      {data && !stale && <UsageList data={data} L={L} />}
      {error && <p role="alert" data-style-usage-error="">{error}</p>}
      <div className="bld-usage-actions">
        {data?.next && !stale && <button type="button" className="btn btn-primary btn-sm" data-style-usage-more=""
          disabled={busy} onClick={() => void read(data.next ?? undefined)}>{L('Load more', 'نمایش بیشتر')}</button>}
        <button type="button" className="btn btn-ghost btn-sm" data-style-usage-load={data ? undefined : ''}
          data-style-usage-refresh={data ? '' : undefined} disabled={busy} onClick={() => void read()}>
          {busy ? L('Checking…', 'در حال بررسی…') : data ? L('Refresh', 'تازه‌سازی') : L('Find linked designs', 'یافتن طرح‌های متصل')}
        </button>
      </div>
    </div>
  </details>
}
