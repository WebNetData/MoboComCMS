'use client'
import { sellableStock } from '@/modules/store/domain/store'

import Link from '@/components/AppLink'
import { useRouter, useSearchParams } from '@/platform/routing/navigation'
import { Suspense, useEffect, useState } from 'react'
import { Money, Notice, Pager, StoreShell, fa, send, useJson } from '../shared'
import JalaliDateInput from '@/components/date/JalaliDateInput'

type Product = {
  id: number; slug: string; name: string; image: string; sku: string; kind: string; active: boolean; featured: boolean; category: string; brand: string; currency: string
  price: number; listPrice: number; stock: number; variantStock: number | null; variants: { id: number; sku: string; name: string; stock: number; price: number }[]; soldCount: number; views: number; access: string
}
type List = { page: number; pages: number; total: number; counts: { all: number; active: number; inactive: number; out: number }; categories: { id: number; name: string; parentId: number | null }[]; brands: { id: number; name: string }[]; products: Product[] }

const BULK: [string, string][] = [['activate', 'فعال‌سازی'], ['deactivate', 'غیرفعال‌سازی'], ['feature', 'ویژه کردن'], ['unfeature', 'حذف از ویژه'], ['category', 'تغییر دسته'], ['brand', 'تغییر برند'], ['price', 'تغییر قیمت (٪)'], ['discount', 'تخفیف گروهی (٪)'], ['clear-discount', 'حذف تخفیف'], ['stock', 'تنظیم موجودی'], ['delete', 'حذف']]

function stockLabel(product: Product) {
  const stock = sellableStock(product.stock, product.variantStock)
  if (product.stock === 0 || stock === 0) return <span className="sa-stock is-out">ناموجود</span>
  if (stock < 0) return <span className="sa-stock">نامحدود</span>
  return <span className={`sa-stock${stock <= 3 ? ' is-low' : ''}`}>{fa(stock)}</span>
}

function Products() {
  const router = useRouter()
  const params = useSearchParams()
  const filters = Object.fromEntries(['q', 'category', 'brand', 'status', 'stock', 'kind', 'sort', 'page'].map((key) => [key, params.get(key) || '']))
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value))
  const { data, error, loading, reload } = useJson<List>(`/api/admin/store/products?${query}`)
  const [search, setSearch] = useState(filters.q)
  const [selected, setSelected] = useState<number[]>([])
  const [action, setAction] = useState('')
  const [value, setValue] = useState('')
  const [round, setRound] = useState('1000')
  const [endsAt, setEndsAt] = useState('')
  const [result, setResult] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  useEffect(() => setSelected([]), [data])
  useEffect(() => setSearch(filters.q), [filters.q])

  const go = (patch: Record<string, string>) => {
    const next = new URLSearchParams(Object.entries({ ...filters, page: '', ...patch }).filter(([, v]) => v))
    router.push(`/admin/store/products?${next}`)
  }
  const all = !!data?.products.length && selected.length === data.products.length

  async function apply() {
    if (!action || !selected.length) return
    if (action === 'delete' && !window.confirm(`${fa(selected.length)} محصول حذف شود؟ محصولاتی که سفارش دارند به‌جای حذف غیرفعال می‌شوند.`)) return
    const response = await send<{ changed: number; deleted?: number; deactivated?: number; skippedFx?: number }>('/api/admin/store/products', 'POST', { ids: selected, action, value, round, endsAt: endsAt || undefined })
    if (!response.ok) { setResult({ tone: 'error', text: response.error }); return }
    setResult({ tone: 'ok', text: action === 'delete' ? `${fa(response.data.deleted || 0)} حذف و ${fa(response.data.deactivated || 0)} غیرفعال شد` : `${fa(response.data.changed)} محصول به‌روز شد${response.data.skippedFx ? `؛ ${fa(response.data.skippedFx)} محصول ارزی تغییر نکرد (قیمتشان از نرخ ارز و درصد سود می‌آید)` : ''}` })
    setAction(''); setValue('')
    void reload()
  }

  const select = (key: string, label: string, options: [string, string][]) => <label className="sa-inline"><span>{label}</span><select className="select" value={filters[key]} onChange={(event) => go({ [key]: event.target.value })}><option value="">همه</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>

  return <StoreShell title="محصولات" actions={<><Link href="/admin/publication-quality" className="btn btn-ghost">کنترل کیفیت انتشار</Link><Link href="/admin/store/products/new" className="btn btn-primary">+ افزودن محصول</Link></>}>
    <ForeignPriceBanner />
    <nav className="sa-subtabs" aria-label="وضعیت محصول">{[['', 'همه', data?.counts.all], ['active', 'فعال', data?.counts.active], ['inactive', 'غیرفعال', data?.counts.inactive], ['featured', 'ویژه', undefined], ['discounted', 'تخفیف‌دار', undefined]].map(([key, label, count]) => <button key={String(key)} type="button" className={filters.status === key ? 'is-active' : ''} onClick={() => go({ status: String(key) })}>{label}{count ? <span className="num">{fa(Number(count))}</span> : null}</button>)}</nav>
    <form className="sa-toolbar" role="search" onSubmit={(event) => { event.preventDefault(); go({ q: search.trim() }) }}>
      <input className="input" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="نام، نامک یا SKU" aria-label="جست‌وجوی محصول" />
      {select('category', 'دسته', [['none', 'بدون دسته'], ...(data?.categories || []).map((c) => [String(c.id), c.parentId ? `— ${c.name}` : c.name] as [string, string])])}
      {select('brand', 'برند', (data?.brands || []).map((b) => [String(b.id), b.name]))}
      {select('stock', 'موجودی', [['out', 'ناموجود'], ['low', 'رو به اتمام'], ['unlimited', 'نامحدود']])}
      {select('kind', 'نوع', [['PHYSICAL', 'فیزیکی'], ['VIRTUAL', 'دیجیتال']])}
      <label className="sa-inline"><span>ترتیب</span><select className="select" value={filters.sort} onChange={(event) => go({ sort: event.target.value })}><option value="">جدیدترین</option><option value="oldest">قدیمی‌ترین</option><option value="name">نام</option><option value="sales">پرفروش‌ترین</option><option value="views">پربازدیدترین</option><option value="stock">کمترین موجودی</option><option value="price">ارزان‌ترین</option><option value="manual">ترتیب دستی</option></select></label>
      <button className="btn btn-ghost" type="submit">جست‌وجو</button>
    </form>
    {error && <Notice tone="error">{error}</Notice>}
    {result && <Notice tone={result.tone}>{result.text}</Notice>}
    {selected.length > 0 && <div className="sa-bulk" role="region" aria-label="عملیات گروهی">
      <b className="num">{fa(selected.length)} انتخاب‌شده</b>
      <select className="select" value={action} onChange={(event) => { setAction(event.target.value); setValue('') }} aria-label="عملیات"><option value="">عملیات گروهی…</option>{BULK.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      {action === 'category' && <select className="select" value={value} onChange={(event) => setValue(event.target.value)} aria-label="دسته"><option value="">بدون دسته</option>{data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
      {action === 'brand' && <select className="select" value={value} onChange={(event) => setValue(event.target.value)} aria-label="برند"><option value="">بدون برند</option>{data?.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
      {(action === 'price' || action === 'discount') && <><input className="input sa-narrow" type="number" value={value} onChange={(event) => setValue(event.target.value)} placeholder={action === 'price' ? 'مثلاً ۱۰ یا -۵' : 'مثلاً ۱۵'} aria-label="درصد" /><select className="select" value={round} onChange={(event) => setRound(event.target.value)} aria-label="گرد کردن"><option value="1">بدون گرد کردن</option><option value="100">گرد به ۱۰۰</option><option value="1000">گرد به ۱٬۰۰۰</option><option value="10000">گرد به ۱۰٬۰۰۰</option></select></>}
      {action === 'discount' && <label className="sa-inline"><span>پایان</span><JalaliDateInput withTime className="input" value={endsAt} onChange={(value) => setEndsAt(value)} /></label>}
      {action === 'stock' && <input className="input sa-narrow" type="number" min={-1} value={value} onChange={(event) => setValue(event.target.value)} placeholder="-۱ = نامحدود" aria-label="موجودی" />}
      <button type="button" className="btn btn-primary" disabled={!action} onClick={() => void apply()}>اعمال</button>
      <button type="button" className="btn btn-ghost" onClick={() => setSelected([])}>لغو انتخاب</button>
    </div>}
    <div className="sa-card sa-table-wrap" aria-busy={loading}>
      <table className="data sa-table sa-cards">
        <thead><tr><th><input type="checkbox" aria-label="انتخاب همه" checked={all} onChange={() => setSelected(all ? [] : data?.products.map((p) => p.id) || [])} /></th><th>محصول</th><th>قیمت</th><th>موجودی</th><th>دسته / برند</th><th>فروش</th><th>وضعیت</th></tr></thead>
        <tbody>
          {data?.products.map((product) => <tr key={product.id} className={selected.includes(product.id) ? 'is-selected' : ''}>
            <td><input type="checkbox" aria-label={`انتخاب ${product.name}`} checked={selected.includes(product.id)} onChange={() => setSelected((list) => list.includes(product.id) ? list.filter((id) => id !== product.id) : [...list, product.id])} /></td>
            <td className="sa-card-main"><div className="sa-product-cell">{product.image ? <img src={product.image} alt="" /> : <span className="sa-ph" />}<span><Link href={`/admin/store/products/${product.id}`} className="sa-link"><b>{product.name}</b></Link><small className="sa-sub">{product.kind === 'PHYSICAL' ? 'فیزیکی' : 'دیجیتال'}{product.sku && <> · <bdi dir="ltr">{product.sku}</bdi></>}{product.variants.length > 0 && ` · ${fa(product.variants.length)} تنوع`}{product.access === 'MEMBERS' && <span data-vip=""> · VIP</span>}</small></span></div></td>
            <td data-label="قیمت">{product.variants.length ? <><small className="sa-sub">قیمت گونه‌ها از</small><Money value={Math.min(...product.variants.map(variant => variant.price))} currency={product.currency} /><small className="sa-sub">قیمت پایه: <Money value={product.price} currency={product.currency} /></small></> : <>{product.listPrice > 0 && <s className="sa-was"><Money value={product.listPrice} currency={product.currency} /></s>}<Money value={product.price} currency={product.currency} /></>}</td>
            <td data-label="موجودی">{stockLabel(product)}</td>
            <td data-label="دسته / برند"><small>{product.category || '—'}</small><small className="sa-sub">{product.brand}</small></td>
            <td className="num" data-label="فروش"><small>{fa(product.soldCount)} فروش</small><small className="sa-sub">{fa(product.views)} بازدید</small></td>
            <td className="sa-card-foot"><span className={`sa-state ${product.active ? 'is-ok' : ''}`}>{product.active ? 'فعال' : 'غیرفعال'}</span>{product.featured && <span className="sa-tag">ویژه</span>}<div className="sa-row-actions"><Link href={`/admin/store/products/${product.id}`} className="sa-link">ویرایش</Link><a href={`/products/${product.slug}`} target="_blank" rel="noreferrer" className="sa-link">مشاهده</a></div></td>
          </tr>)}
          {data && !data.products.length && <tr><td colSpan={7} className="sa-empty">محصولی پیدا نشد.</td></tr>}
        </tbody>
      </table>
    </div>
    {data && <Pager page={data.page} pages={data.pages} onPage={(page) => go({ page: String(page) })} />}
  </StoreShell>
}

export default function StoreProductsPage() {
  return <Suspense fallback={null}><Products /></Suspense>
}

/**
 * Products still sold in dollars or euros show "$" in the shop. One click turns them into Toman products whose
 * price follows the live rate from the same foreign amount (nothing is lost; the admin can edit profit afterwards).
 */
function ForeignPriceBanner() {
  const [found, setFound] = useState<{ products: { id: number; name: string; currency: string; price: string }[]; missingRates: string[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { void send<{ products: { id: number; name: string; currency: string; price: string }[]; missingRates: string[] }>('/api/admin/fx', 'POST', { op: 'convert', dryRun: true }).then((r) => { if (r.ok) setFound(r.data) }) }, [])
  if (done) return <Notice tone="ok">{done}</Notice>
  if (!found || (!found.products.length && !found.missingRates.length)) return null
  async function convert() {
    if (!window.confirm(`${fa(found!.products.length)} محصول از قیمت ارزی ثابت به «قیمت ارزی با نرخ روز» (فروش به تومان) تبدیل شود؟`)) return
    setBusy(true); setError('')
    const r = await send<{ converted: number }>('/api/admin/fx', 'POST', { op: 'convert' })
    setBusy(false)
    if (r.ok) setDone(`${fa(r.data.converted)} محصول اکنون به تومان و با نرخ روز فروخته می‌شود. درصد سود را می‌توانید در صفحهٔ هر محصول تنظیم کنید.`)
    else setError(r.error)
  }
  return <div className="sa-notice is-warn sa-fx-banner" role="region" aria-label="محصولات با قیمت دلاری">
    <div><b>{fa(found.products.length)} محصول هنوز با دلار/یورو قیمت‌گذاری شده و در فروشگاه با علامت ارز خارجی نمایش داده می‌شود.</b>
      <p>با تبدیل، همان قیمت ارزی حفظ می‌شود و قیمت تومانی از نرخ روز محاسبه و با تغییر نرخ خودکار به‌روز می‌شود.{found.missingRates.length ? ` نرخ ${found.missingRates.join('، ')} ثبت نشده؛ ابتدا از «نرخ ارز» آن را وارد کنید.` : ''}</p>
      {error && <p className="error-text" role="alert">{error}</p>}</div>
    {found.products.length > 0 && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void convert()}>{busy ? 'در حال تبدیل…' : 'تبدیل به تومان با نرخ روز'}</button>}
  </div>
}
