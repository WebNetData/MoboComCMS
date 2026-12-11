'use client'
import {useState} from 'react'
import Link from '@/components/AppLink'
import {StoreShell,Notice,useJson} from '../shared'
import {formatMoney} from '@/shared/money'
import type { productMargins } from '@/modules/store/server/sales-ledger-report'
import type { ProductMarginFilter } from '@/modules/store/domain/product-margin-filter'
import OrderContribution from './OrderContribution'
import '../desk.css'
type Report={channels:{channel:string;currency:string;orders:string;gross:string;knownRevenue:string;knownCost:string;margin:string;unknownLines:string}[];refunds:{currency:string;amountMinor:string}[];employees:{cashierId:number;name:string;currency:string;method:string;total:string;orders:string}[];top:{productId:number|null;name:string;currency:string;quantity:number;totalMinor:string}[];lowStock:{id:number;name:string;stock:number;variants:{id:number;name:string;stock:number}[]}[]}
const money=(value:string,currency:string)=>formatMoney(BigInt(value||'0'),currency,'fa-IR')
const count=(value:string|number)=>BigInt(value||0).toLocaleString('fa-IR')
const PERIODS=[7,30,90,365]
const METHOD:Record<string,string>={CASH:'نقد',CARD:'کارت‌خوان',WALLET:'کیف پول'}
const stockTone=(stock:number)=>stock<=0?' is-out':' is-low'
export default function StoreReports(){
 const [days,setDays]=useState(30)
 const [filter, setFilter] = useState<ProductMarginFilter>({ query: '', currency: '', sort: 'orders', page: 1 })
 const params = new URLSearchParams({ days: String(days), productQuery: filter.query, productCurrency: filter.currency, productSort: filter.sort, productPage: String(filter.page) })
 const url = '/api/admin/store/counter?' + params
 const {data,error,loading}=useJson<Report & { products: Awaited<ReturnType<typeof productMargins>> }>(url + '&report=1')
 const topMax=Math.max(1,...(data?.top||[]).map(row=>row.quantity))
 return <StoreShell title="گزارش یکپارچهٔ فروش" actions={<fieldset className="cd-seg cd-period"><legend className="cd-sr">بازهٔ گزارش</legend>{PERIODS.map(value=><label key={value} className={days===value?'is-on':''}><input type="radio" name="report-days" value={value} checked={days===value} onChange={()=>{setDays(value);setFilter(current=>({...current,page:1}))}}/>{value.toLocaleString('fa-IR')} روز</label>)}</fieldset>}>
  {error&&<Notice tone="error">{error}</Notice>}
  {loading&&!data&&<p className="sa-hint" role="status">در حال محاسبهٔ گزارش…</p>}
  {data&&<div className="sa-stack" aria-busy={loading}>
   <OrderContribution key={days} days={days} />
   <ProductMargin report={data.products} filter={filter} setFilter={setFilter} pending={loading} csv={url + '&report=product-csv'} />
   {data.channels.length>0&&<div className="cd-stats">{data.channels.map(row=><div className="cd-stat" key={`${row.channel}:${row.currency}`}><span>فروش {row.channel==='COUNTER'?'حضوری':'آنلاین'} · {row.currency}</span><b className="cd-num">{money(row.gross,row.currency)}</b><small><span className="cd-num">{count(row.orders)}</span> سفارش · حاشیهٔ مشخص <span className="cd-num">{money(row.margin,row.currency)}</span></small></div>)}{data.refunds.map(row=><div className="cd-stat" key={`refund:${row.currency}`}><span>بازپرداخت این دوره · {row.currency}</span><b className="cd-num">{money(row.amountMinor,row.currency)}</b><small>از فروش بالا کم نشده است</small></div>)}</div>}
   <section className="sa-card"><header className="sa-card-head"><h2>فروش آنلاین و حضوری</h2><small>{days.toLocaleString('fa-IR')} روز اخیر</small></header><div className="sa-table-wrap" tabIndex={0} role="region" aria-label="جدول فروش به تفکیک کانال"><table className="sa-table"><caption className="cd-sr">مبالغ فروش کالا پس از تخفیف و پیش از بازپرداخت، جدا برای هر واحد پول</caption><thead><tr><th scope="col">کانال</th><th scope="col">سفارش</th><th scope="col">فروش</th><th scope="col">حاشیهٔ ناخالص با بهای مشخص</th><th scope="col">ردیف با بهای نامشخص</th></tr></thead><tbody>{data.channels.map(row=><tr key={`${row.channel}:${row.currency}`}><th scope="row">{row.channel==='COUNTER'?'حضوری':'آنلاین'} · {row.currency}</th><td className="cd-num">{count(row.orders)}</td><td className="cd-num">{money(row.gross,row.currency)}</td><td className="cd-num">{money(row.margin,row.currency)}</td><td className="cd-num">{count(row.unknownLines)}</td></tr>)}{!data.channels.length&&<tr><td colSpan={5} className="sa-empty">در این بازه فروشی ثبت نشده است</td></tr>}</tbody></table></div><p className="sa-hint">مبالغ پس از تخفیف و پیش از بازپرداخت است. حاشیهٔ ناخالص فقط از بهای خرید ذخیره‌شده هنگام فروش حساب می‌شود؛ پیش از مرجوعی، مالیات و هزینه‌های جاری است. سابقه‌های بدون بهای خرید سود صفر محسوب نمی‌شوند.</p></section>
   <section className="sa-card"><header className="sa-card-head"><h2>کارکرد کارکنان صندوق</h2><Link className="sa-link" href="/admin/store/registers">شمارش و بستن صندوق‌ها</Link></header><div className="sa-table-wrap" tabIndex={0} role="region" aria-label="جدول دریافت کارکنان"><table className="sa-table"><caption className="cd-sr">دریافت ثبت‌شده، جدا برای نقد، کارت‌خوان و کیف پول</caption><thead><tr><th scope="col">کارمند</th><th scope="col">روش</th><th scope="col">فروش</th><th scope="col">مبلغ</th></tr></thead><tbody>{data.employees.map(row=><tr key={`${row.cashierId}:${row.currency}:${row.method}`}><th scope="row">{row.name||'فروش قبلی'}</th><td><span className={`cd-dot is-${row.method.toLowerCase()}`} aria-hidden="true"/>{METHOD[row.method]||row.method}</td><td className="cd-num">{count(row.orders)}</td><td className="cd-num">{money(row.total,row.currency)}</td></tr>)}{!data.employees.length&&<tr><td colSpan={4} className="sa-empty">دریافتی در این بازه ثبت نشده است</td></tr>}</tbody></table></div></section>
   <div className="cd-report-pair">
    <section className="sa-card"><header className="sa-card-head"><h2>پرفروش‌ها</h2><small>سفارش‌های پرداخت‌شده، پیش از مرجوعی جزئی</small></header>{data.top.length?<ol className="cd-rank">{data.top.map((row,index)=><li key={`${row.productId}:${index}`}><span>{row.productId?<Link className="sa-link" href={`/admin/store/products/${row.productId}`}>{row.name}</Link>:row.name}</span><span className="cd-meta"><span className="cd-num">{row.quantity.toLocaleString('fa-IR')}</span> عدد · <span className="cd-num">{money(row.totalMinor,row.currency)}</span></span><span className="cd-rank-bar" aria-hidden="true"><span style={{inlineSize:`${Math.max(2,row.quantity/topMax*100)}%`}}/></span></li>)}</ol>:<p className="sa-hint">در این بازه فروشی نیست.</p>}</section>
    <section className="sa-card"><header className="sa-card-head"><h2>موجودی رو به اتمام</h2></header>{data.lowStock.length?<ul className="cd-low">{data.lowStock.map(row=><li key={row.id}><div className="cd-low-row"><Link className="sa-link" href={`/admin/store/products/${row.id}`}>{row.name}</Link>{row.stock>=0?<span className={`sa-stock${stockTone(row.stock)}`}>{row.stock.toLocaleString('fa-IR')} عدد</span>:<span className="cd-meta">موجودی گونه‌ها</span>}</div>{row.variants.length>0&&<div className="cd-low-variants">{row.variants.map(variant=><span key={variant.id} className={`sa-stock${stockTone(variant.stock)}`}>{variant.name}: {variant.stock.toLocaleString('fa-IR')}</span>)}</div>}</li>)}</ul>:<p className="sa-hint">کالایی در محدودهٔ هشدار نیست.</p>}</section>
   </div>
  </div>}
 </StoreShell>
}

function ProductMargin({ report, filter, setFilter, pending, csv }: { report: Awaited<ReturnType<typeof productMargins>>; filter: ProductMarginFilter;
 setFilter: (filter: ProductMarginFilter) => void; pending: boolean; csv: string }) {
 if (!report) return null
 return <section className="sa-card" aria-labelledby="product-margin-title">
  <header className="sa-card-head"><h2 id="product-margin-title">فروش و بهای ثبت‌شدهٔ کالا</h2>{!pending && <a className="sa-link" href={csv}>دریافت CSV این صفحه</a>}</header>
  <form className="sa-cols" onSubmit={event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const sort = form.get('sort')
    setFilter({ query: String(form.get('query') || ''), currency: String(form.get('currency') || ''), sort: sort === 'net' || sort === 'unknown' ? sort : 'orders', page: 1 })
  }}>
    <label className="sa-field">نام یا شناسهٔ کالا<input className="input" type="search" name="query" maxLength={100} defaultValue={filter.query} /></label>
    <label className="sa-field">کد ارز<input className="input" name="currency" dir="ltr" pattern="[A-Za-z0-9]{3,12}" maxLength={12} defaultValue={filter.currency} /></label>
    <label className="sa-field">ترتیب کالاها<select className="input" name="sort" defaultValue={filter.sort}>
      <option value="orders">بیشترین سفارش</option><option value="net">بیشترین خالص فاکتور در هر ارز</option><option value="unknown">بیشترین سفارش با هزینهٔ نامشخص</option>
    </select></label>
    <button type="submit" className="btn btn-ghost" disabled={pending}>اعمال فیلتر کالا</button>
  </form>
  <div className="sa-table-wrap" role="region" aria-label="جدول فروش و هزینهٔ کالا" tabIndex={0}><table className="sa-table">
   <thead><tr>{['کالا و ارز', 'سفارش', 'خالص فاکتور', 'بهای ثبت‌شدهٔ کالا', 'هزینهٔ ثبت‌شدهٔ ارسال', 'حاشیهٔ پس از ارسال'].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
   <tbody>{report.rows.map(row => <tr key={`${row.productId}:${row.currency}`}>
    <th scope="row">{row.productId ? <Link className="sa-link" href={`/admin/store/products/${row.productId}`}>{row.name || `#${row.productId}`}</Link> : 'سفارش‌های بدون تخصیص به یک کالا'} · {row.currency}</th>
    <td>{count(row.orders)}</td><td>{money(row.net, row.currency)}</td>
    <td>{row.productId ? <>{row.unknownGoods === row.orders ? 'نامشخص' : money(row.knownGoodsCost, row.currency)}{row.unknownGoods > 0 && <small className="block">{count(row.unknownGoods)} سفارش با بهای نامشخص</small>}</> : '—'}</td>
    <td>{row.productId ? <>{row.unknownShipping === row.orders ? 'نامشخص' : money(row.knownShippingCost, row.currency)}{row.unknownShipping > 0 && <small className="block">{count(row.unknownShipping)} سفارش با هزینهٔ نامشخص</small>}</> : '—'}</td>
    <td>{row.contribution === null ? 'نامشخص' : money(row.contribution, row.currency)}</td>
   </tr>)}{!report.rows.length && <tr><td className="sa-empty" colSpan={6}>فروش پرداخت‌شده‌ای در این بازه ثبت نشده است.</td></tr>}</tbody>
  </table></div>
  <p className="sa-hint">خالص فاکتور پس از بازپرداخت قطعی محاسبه می‌شود. مالیات از حاشیه کم می‌شود. سفارش چندکالایی جدا نمایش داده می‌شود و هزینهٔ نامعلوم، مرجوعیِ با موجودی برگشتی یا ارسال تجمیعی می‌تواند حاشیه را نامشخص کند.</p>
  {(report.page > 1 || report.hasMore) && <nav aria-label="صفحه‌های گزارش کالا" className="flex flex-wrap gap-2">
    <button type="button" className="btn btn-ghost" disabled={pending || report.page <= 1} onClick={() => setFilter({ ...filter, page: report.page - 1 })}>صفحهٔ قبل</button>
    <span>صفحهٔ {count(report.page)}</span>
    <button type="button" className="btn btn-ghost" disabled={pending || !report.hasMore || report.page >= 1000} onClick={() => setFilter({ ...filter, page: report.page + 1 })}>صفحهٔ بعد</button>
  </nav>}
 </section>
}
