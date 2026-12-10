'use client'

import { useState } from 'react'
import { DeskFilters, DeskSelect } from '@/components/admin/DeskFilters'
import { latinDigits } from '@/shared/text/digits'
import { fa, Pager } from '../shared'

type PreviewRow = { id: number; title: string; price: number; oldPrice: number; available: boolean; category: string; url: string; image: string }
export type FeedPreviewData = { rows: PreviewRow[]; inspected: number; candidates: number }
const initial = { q: '', category: '', stock: '', image: '', discount: '' }
const size = 12

export default function FeedPreview({ data, dirty, loading, onReload }: {
  data: FeedPreviewData; dirty: boolean; loading: boolean; onReload: () => void
}) {
  const [filters, setFilters] = useState(initial)
  const [page, setPage] = useState(1)
  const change = (key: keyof typeof initial) => (value: string) => {
    setPage(1)
    setFilters(current => ({ ...current, [key]: value }))
  }
  const query = filters.q.trim().toLowerCase()
  const digits = latinDigits(query).replace(/^#/, '')
  const exactId = /^\d+$/.test(digits) ? Number(digits) : null
  const categories = [...new Set(data.rows.flatMap(row => row.category ? [row.category] : []))].sort((a, b) => a.localeCompare(b, 'fa'))
  const rows = data.rows.filter(row =>
    (exactId === null ? row.title.toLowerCase().includes(query) : row.id === exactId)
    && (!filters.category || row.category === filters.category)
    && (!filters.stock || row.available === (filters.stock === 'available'))
    && (!filters.image || Boolean(row.image) === (filters.image === 'present'))
    && (!filters.discount || (row.oldPrice > row.price) === (filters.discount === 'yes')),
  )
  const pages = Math.max(1, Math.ceil(rows.length / size)), current = Math.min(page, pages)
  return <section className="sa-card sa-form">
    <header className="sa-card-head"><h2>پیش‌نمایش خوراک ذخیره‌شده</h2><button type="button" className="btn btn-secondary btn-sm" disabled={loading} onClick={onReload}>تازه‌سازی</button></header>
    <p className="sa-hint">آخرین {fa(data.inspected)} مورد از {fa(data.candidates)} نامزد بررسی شد. {fa(data.rows.length)} کالا پس از بررسی قیمت در پیش‌نمایش قرار گرفت.</p>
    {dirty && <p className="sa-hint">تغییرات ذخیره‌نشده در این پیش‌نمایش اعمال نشده‌اند.</p>}
    <DeskFilters label="فیلترهای پیش‌نمایش خوراک">
      <label className="sa-field"><span>عنوان یا شناسهٔ کالا</span><input type="search" className="input" value={filters.q} maxLength={150} onChange={event => change('q')(event.target.value)} /></label>
      <DeskSelect label="دسته" value={filters.category} onChange={change('category')} options={[['', 'همه'], ...categories.map(category => [category, category] as const)]} />
      <DeskSelect label="موجودی" value={filters.stock} onChange={change('stock')} options={[['', 'همه'], ['available', 'موجود'], ['unavailable', 'ناموجود']]} />
      <DeskSelect label="تصویر" value={filters.image} onChange={change('image')} options={[['', 'همه'], ['present', 'دارای تصویر'], ['missing', 'بدون تصویر']]} />
      <DeskSelect label="تخفیف" value={filters.discount} onChange={change('discount')} options={[['', 'همه'], ['yes', 'دارای تخفیف'], ['no', 'بدون تخفیف']]} />
      <small role="status">{fa(rows.length)} کالا در نمونه</small>
    </DeskFilters>
    <div className="sa-table-wrap" role="region" aria-label="جدول پیش‌نمایش خوراک" tabIndex={0} aria-busy={loading}>
      <table className="data sa-table" style={{ minWidth: 640 }}><thead><tr><th scope="col">محصول</th><th scope="col">دسته</th><th scope="col">قیمت (تومان)</th><th scope="col">وضعیت</th></tr></thead><tbody>
        {rows.slice((current - 1) * size, current * size).map(row => <tr key={row.id}>
          <td><div className="sa-prod">{row.image ? <img src={row.image} alt="" width={40} height={40} loading="lazy" /> : <span className="sa-prod-ph" />}
            <div><a className="sa-link" href={row.url} target="_blank" rel="noreferrer">{row.title}</a><small className="sa-sub">شناسهٔ {fa(row.id)}</small></div></div></td>
          <td>{row.category || '—'}</td>
          <td className="num">{row.oldPrice > row.price && <s className="fd-old">{fa(row.oldPrice)}</s>} {fa(row.price)}</td>
          <td><span className={`sa-state ${row.available ? 'is-ok' : 'is-warn'}`}>{row.available ? 'موجود' : 'ناموجود'}</span></td>
        </tr>)}
        {!rows.length && <tr><td colSpan={4} className="sa-empty">{data.rows.length ? 'کالایی با این فیلترها در نمونه پیدا نشد.' : 'کالایی برای پیش‌نمایش خوراک وجود ندارد.'}</td></tr>}
      </tbody></table>
    </div>
    <Pager page={current} pages={pages} onPage={setPage} />
  </section>
}
