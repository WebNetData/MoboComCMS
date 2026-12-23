'use client'
import Link from '@/components/AppLink'
import { formatMoney } from '@/shared/money'
import type { productMargins } from '@/modules/store/server/sales-ledger-report'
import type { ProductMarginFilter } from '@/modules/store/domain/product-margin-filter'
const money = (value: string, currency: string) => formatMoney(BigInt(value || '0'), currency, 'fa-IR')
const count = (value: string | number) => BigInt(value || 0).toLocaleString('fa-IR')

export default function ProductMargin({
  report,
  filter,
  setFilter,
  pending,
  csv,
}: {
  report: Awaited<ReturnType<typeof productMargins>>
  filter: ProductMarginFilter
  setFilter: (filter: ProductMarginFilter) => void
  pending: boolean
  csv: string
}) {
  if (!report) return null
  return (
    <section className="sa-card" aria-labelledby="product-margin-title">
      <header className="sa-card-head">
        <h2 id="product-margin-title">فروش و بهای ثبت‌شدهٔ کالا</h2>
        {!pending && (
          <a className="sa-link" href={csv}>
            دریافت CSV این صفحه
          </a>
        )}
      </header>
      <form
        className="sa-cols"
        onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          const sort = form.get('sort')
          setFilter({
            bySku: form.get('group') === 'sku',
            query: String(form.get('query') || ''),
            currency: String(form.get('currency') || ''),
            sort: sort === 'net' || sort === 'unknown' ? sort : 'orders',
            page: 1,
          })
        }}
      >
        <div className="sa-field">
          <label htmlFor="product-margin-group">گروه‌بندی</label>
          <select id="product-margin-group" name="group" className="input" defaultValue={filter.bySku ? 'sku' : 'product'}>
            <option value="product">کالا</option>
            <option value="sku">کد انبار و تنوع</option>
          </select>
        </div>
        <label className="sa-field">
          نام، شناسه یا کد انبار
          <input className="input" type="search" name="query" maxLength={100} defaultValue={filter.query} />
        </label>
        <label className="sa-field">
          کد ارز
          <input
            className="input"
            name="currency"
            dir="ltr"
            pattern="[A-Za-z0-9]{3,12}"
            maxLength={12}
            defaultValue={filter.currency}
          />
        </label>
        <div className="sa-field">
          <label htmlFor="product-margin-sort">ترتیب کالاها</label>
          <select id="product-margin-sort" className="input" name="sort" defaultValue={filter.sort}>
            <option value="orders">بیشترین سفارش</option>
            <option value="net">بیشترین خالص فاکتور در هر ارز</option>
            <option value="unknown">بیشترین سفارش با هزینهٔ نامشخص</option>
          </select>
        </div>
        <button type="submit" className="btn btn-ghost" disabled={pending}>
          اعمال فیلتر کالا
        </button>
      </form>
      <div className="sa-table-wrap" role="region" aria-label="جدول فروش و هزینهٔ کالا" tabIndex={0}>
        <table className="sa-table">
          <thead>
            <tr>
              {[
                'کالا و ارز',
                'سفارش',
                'خالص فاکتور',
                'بهای ثبت‌شدهٔ کالا',
                'هزینهٔ ثبت‌شدهٔ ارسال',
                'حاشیهٔ پس از ارسال',
                'کارمزد پرداخت',
                'هزینهٔ جانبی',
                'سود پس از هزینه‌ها',
              ].map((title) => (
                <th key={title} scope="col">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row) => (
              <tr key={`${row.productId}:${row.variantId}:${row.currency}:${row.sku}`}>
                <th scope="row">
                  {row.productId ? (
                    <Link className="sa-link" href={`/admin/store/products/${row.productId}`}>
                      {row.name || `#${row.productId}`}
                    </Link>
                  ) : (
                    'سفارش‌های بدون تخصیص به یک کالا'
                  )}{' '}
                  · {row.currency}
                  {report.bySku && row.productId && (
                    <small className="block">
                      تنوع {row.variantId ?? 'پایه'} · <bdi>{row.sku || 'بدون کد'}</bdi>
                    </small>
                  )}
                </th>
                <td>{count(row.orders)}</td>
                <td>{money(row.net, row.currency)}</td>
                <td>
                  {row.productId ? (
                    <>
                      {row.unknownGoods === row.orders ? 'نامشخص' : money(row.knownGoodsCost, row.currency)}
                      {row.unknownGoods > 0 && (
                        <small className="block">{count(row.unknownGoods)} سفارش با بهای نامشخص</small>
                      )}
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  {row.productId ? (
                    <>
                      {row.unknownShipping === row.orders ? 'نامشخص' : money(row.knownShippingCost, row.currency)}
                      {row.unknownShipping > 0 && (
                        <small className="block">{count(row.unknownShipping)} سفارش با هزینهٔ نامشخص</small>
                      )}
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td>{row.contribution === null ? 'نامشخص' : money(row.contribution, row.currency)}</td>
                <td><RecordedCost allocated={row.productId !== null} total={row.orders} missing={row.ordersWithUnknownFee} value={row.knownPaymentFee} currency={row.currency} /></td>
                <td><RecordedCost allocated={row.productId !== null} total={row.orders} missing={row.ordersWithUnknownOverhead} value={row.knownOverheadCost} currency={row.currency} /></td>
                <td>{row.marginAfterCosts === null ? 'نامشخص' : money(row.marginAfterCosts, row.currency)}</td>
              </tr>
            ))}
            {!report.rows.length && (
              <tr>
                <td className="sa-empty" colSpan={9}>
                  فروش پرداخت‌شده‌ای در این بازه ثبت نشده است.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {report.bySku ? (
        <p className="sa-hint">
          خالص، مالیات، کرایه، کارمزد و هزینهٔ جانبی ثبت‌شده به نسبت مبلغ ردیف‌ها سرشکن شده‌اند. ردیف لغوشده،
          ارز ناسازگار یا نبود مبنای تقسیم، کل سفارش را در گروه بدون تخصیص نگه می‌دارد.
        </p>
      ) : (
        <p className="sa-hint">
          خالص فاکتور پس از بازپرداخت قطعی محاسبه می‌شود. مالیات از حاشیه کم می‌شود. سفارش چندکالایی جدا نمایش داده
          می‌شود و هزینهٔ نامعلوم، مرجوعیِ با موجودی برگشتی یا ارسال تجمیعی می‌تواند حاشیه را نامشخص کند.
        </p>
      )}
      {(report.page > 1 || report.hasMore) && (
        <nav aria-label="صفحه‌های گزارش کالا" className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={pending || report.page <= 1}
            onClick={() => setFilter({ ...filter, page: report.page - 1 })}
          >
            صفحهٔ قبل
          </button>
          <span>صفحهٔ {count(report.page)}</span>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={pending || !report.hasMore || report.page >= 1000}
            onClick={() => setFilter({ ...filter, page: report.page + 1 })}
          >
            صفحهٔ بعد
          </button>
        </nav>
      )}
    </section>
  )
}

function RecordedCost({ allocated, total, missing, currency, value }: {
  allocated: boolean; total: number; missing: number; currency: string; value: string
}) {
  if (!allocated) return '—'
  if (missing === total) return 'نامشخص'
  return <>{money(value, currency)}{missing > 0 && <small className="block">{count(missing)} سفارش با هزینهٔ نامشخص</small>}</>
}
