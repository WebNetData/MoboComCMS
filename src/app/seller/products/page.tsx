'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { currencyLabel } from '@/shared/money/client'
import { call, faNum } from '../SellerContext'
import styles from './SellerProducts.module.css'

type Row = { id: number; slug: string; name: string; image: string; category: string; price: number; currency: string; stock: number; active: boolean; approval: string; approvalNote: string; soldCount: number; views: number; variants: number }
type List = { rows: Row[]; total: number; page: number; pages: number; counts: Record<string, number> }

const TABS = [['', 'همه'], ['active', 'در حال فروش'], ['inactive', 'غیرفعال'], ['pending', 'در انتظار تأیید'], ['rejected', 'ردشده'], ['out', 'ناموجود']] as const
const APPROVAL: Record<string, [string, string]> = { APPROVED: ['تأییدشده', 'is-ok'], PENDING: ['در انتظار تأیید', 'is-warn'], REJECTED: ['ردشده', 'is-bad'] }

function StockCell({ row, onSaved }: { row: Row; onSaved: (message: string, ok: boolean) => void }) {
  const [value, setValue] = useState(row.stock < 0 ? '' : String(row.stock))
  const [price, setPrice] = useState(String(row.price))
  const dirty = value !== (row.stock < 0 ? '' : String(row.stock)) || price !== String(row.price)
  async function save() {
    const result = await call('/api/seller/products', 'PATCH', { id: row.id, stock: value, price })
    onSaved(result.ok ? `«${row.name}» به‌روز شد` : result.error, result.ok)
  }

  const unit = currencyLabel(row.currency)
  const stockHint = row.variants > 0 ? 'موجودی تنوع‌ها را در ویرایش محصول تغییر دهید' : ''
  return <div className={styles.stock}>
    <label><span>موجودی</span>
      <input className="input" dir="ltr" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} placeholder="∞" aria-label={`موجودی ${row.name}`} disabled={row.variants > 0} title={stockHint} />
    </label>
    <label><span>قیمت · <bdi>{unit}</bdi></span>
      <input className="input" dir="ltr" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} aria-label={`قیمت ${row.name} به ${unit}`} />
    </label>
    {stockHint && <small className={styles.stockHint}>{stockHint}</small>}
    {dirty && <button type="button" className={`btn btn-primary btn-sm ${styles.save}`} onClick={() => void save()}>ثبت تغییرات</button>}
  </div>
}

function ProductRow({ row, onToggle, onSaved }: { row: Row; onToggle: (row: Row) => void; onSaved: (message: string, ok: boolean) => void }) {
  const [approval, tone] = APPROVAL[row.approval] ?? [row.approval, '']
  return <tr role="row">
    <td role="cell" className={styles.productCell}>
      <div className={styles.product}>
        <span className={styles.thumb} aria-hidden="true">
          {row.image ? <img src={row.image} alt="" width={46} height={46} loading="lazy" /> : <Icon name="box" size={23} />}
        </span>
        <div>
          <Link className={`sa-link ${styles.name}`} href={`/seller/products/${row.id}`}><bdi>{row.name}</bdi></Link>
          <small className={styles.meta}><bdi>{row.category || 'بدون دسته'}</bdi>{row.variants > 0 && <span>{faNum(row.variants)} تنوع</span>}</small>
        </div>
      </div>
    </td>
    <td role="cell" className={styles.statusCell}>
      <div className={styles.status}>
        <span className={`sa-state ${tone}`}>{approval}</span>
        {row.approval === 'REJECTED' && row.approvalNote && <small className={styles.rejection}><bdi>{row.approvalNote}</bdi></small>}
        {row.approval === 'APPROVED' && <button type="button" className={`${styles.switch} sl-switch${row.active ? ' is-on' : ''}`} role="switch" aria-checked={row.active} aria-label={`در حال فروش: ${row.name}`} onClick={() => onToggle(row)}>
          <span aria-hidden="true">{row.active ? 'در حال فروش' : 'متوقف'}</span>
        </button>}
      </div>
    </td>
    <td role="cell" className={styles.stockCell}><StockCell key={`${row.id}-${row.stock}-${row.price}`} row={row} onSaved={onSaved} /></td>
    <td role="cell" className={styles.metric}><span className={styles.metricLabel} aria-hidden="true">فروش</span><bdi>{faNum(row.soldCount)}</bdi></td>
    <td role="cell" className={styles.metric}><span className={styles.metricLabel} aria-hidden="true">بازدید</span><bdi>{faNum(row.views)}</bdi></td>
    <td role="cell" className={styles.actionsCell}>
      <div className={styles.actions}>
        <Link className={`btn btn-ghost btn-sm ${styles.action}`} href={`/seller/products/${row.id}`} aria-label={`ویرایش ${row.name}`}><Icon name="pen" size={15} /> ویرایش</Link>
        {row.active && <a className={`btn btn-ghost btn-sm ${styles.action}`} href={`/products/${row.slug}`} target="_blank" rel="noreferrer" aria-label={`مشاهدهٔ ${row.name}`}><Icon name="external" size={15} /> مشاهده</a>}
      </div>
    </td>
  </tr>
}

function EmptyProducts({ filtered, onReset }: { filtered: boolean; onReset: () => void }) {
  return <div className={styles.empty} data-state={filtered ? 'no-results' : 'empty'}>
    <span className={styles.emptyIcon} aria-hidden="true"><Icon name={filtered ? 'search' : 'box'} size={26} /></span>
    <p>{filtered ? 'محصولی با این شرایط نیست.' : 'هنوز محصولی ثبت نکرده‌اید.'}</p>
    {filtered
      ? <button type="button" className="btn btn-ghost" onClick={onReset}>نمایش همهٔ محصولات</button>
      : <Link href="/seller/products/new" className="btn btn-ghost">اولین محصول را اضافه کنید</Link>}
  </div>
}

export default function SellerProducts() {
  const [status, setStatus] = useState('')
  useEffect(() => { setStatus(new URLSearchParams(window.location.search).get('status') || '') }, [])
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<List | null>(null)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [revision, setRevision] = useState(0)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const request = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLoadState('loading')
    try {
      const response = await fetch(`/api/seller/products?status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}&page=${page}`, {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (!response.ok) throw new Error()
      const result = await response.json() as List
      if (!Array.isArray(result?.rows) || !result.counts) throw new Error()
      if (controller.signal.aborted) return
      setData(result)
      setLoadState('ready')
    } catch {
      if (!controller.signal.aborted) setLoadState('error')
    }
  }, [status, q, page])
  useEffect(() => {
    const timer = setTimeout(() => void load(), 250)
    return () => {
      clearTimeout(timer)
      request.current?.abort()
    }
  }, [load, revision])

  async function toggle(row: Row) {
    const result = await call('/api/seller/products', 'PATCH', { id: row.id, active: !row.active })
    setNotice({ ok: result.ok, text: result.ok ? (row.active ? 'محصول از فروش خارج شد' : 'محصول در فروش قرار گرفت') : result.error })
    setRevision((value) => value + 1)
  }

  function onSaved(text: string, ok: boolean) {
    setNotice({ ok, text })
    setRevision((value) => value + 1)
  }

  function reset() {
    setStatus('')
    setQ('')
    setPage(1)
  }

  const total = Object.values(data?.counts || {}).reduce((sum, n) => sum + n, 0)
  return <div className={`sa ${styles.catalog}`}>
    <header className={`sa-head ${styles.header}`}>
      <h1 id="seller-products-title">محصولات من</h1>
      <Link href="/seller/products/new" className="btn btn-primary"><Icon name="plus" size={19} /> افزودن محصول</Link>
    </header>
    <nav className={`sa-subtabs ${styles.tabs}`} aria-label="وضعیت">{TABS.map(([value, label]) => {
      const count = value ? data?.counts[value.toUpperCase()] : total
      return <button key={value} type="button" className={status === value ? 'is-active' : ''} aria-pressed={status === value} onClick={() => { setStatus(value); setPage(1) }}>
        {label}{(value === '' || value === 'pending' || value === 'rejected') && count ? <bdi className={styles.tabCount}>{faNum(count)}</bdi> : null}
      </button>
    })}</nav>
    {notice && <p className={`sa-notice ${notice.ok ? 'is-ok' : 'is-error'}`} role="status">{notice.text}</p>}
    <section className={`sa-card ${styles.panel}`} aria-labelledby="seller-products-search">
      <label className={styles.search}>
        <span id="seller-products-search">جست‌وجوی محصولات</span>
        <span className={styles.searchField}>
          <Icon name="search" size={18} />
          <input className="input" type="search" dir="auto" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="نام محصول یا SKU" />
        </span>
      </label>
      {loadState === 'loading' && <p className={styles.loading} role="status"><Icon name="clock" size={17} /> در حال بارگذاری محصولات…</p>}
      {loadState === 'error' && <div className={styles.empty} data-state="error">
        <span className={styles.emptyIcon} aria-hidden="true"><Icon name="refresh" size={26} /></span>
        <p role="alert">فهرست محصولات بارگذاری نشد.</p>
        <button type="button" className="btn btn-ghost" onClick={() => void load()}>تلاش دوباره</button>
      </div>}
      {data && loadState !== 'error' && (data.rows.length ? <table className={`data sa-table ${styles.table}`} role="table" aria-labelledby="seller-products-title">
        <thead role="rowgroup"><tr role="row">
          <th role="columnheader" scope="col">محصول</th>
          <th role="columnheader" scope="col">وضعیت</th>
          <th role="columnheader" scope="col">موجودی و قیمت</th>
          <th role="columnheader" scope="col">فروش</th>
          <th role="columnheader" scope="col">بازدید</th>
          <th role="columnheader" scope="col">عملیات</th>
        </tr></thead>
        <tbody role="rowgroup">{data.rows.map((row) => <ProductRow row={row} key={row.id} onToggle={(item) => void toggle(item)} onSaved={onSaved} />)}</tbody>
      </table> : <EmptyProducts filtered={!!(status || q)} onReset={reset} />)}
      {data && loadState !== 'error' && data.pages > 1 && <nav className={`sa-pager ${styles.pager}`} aria-label="صفحه‌بندی">
        <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>قبلی</button>
        <span>{faNum(page)} از {faNum(data.pages)}</span>
        <button type="button" className="btn btn-ghost btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>بعدی</button>
      </nav>}
    </section>
  </div>
}
