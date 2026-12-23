import Link from '@/components/AppLink'
import { formatMoney } from '@/shared/money'
import type { StorePeriodProfit } from '@/modules/store/server/period-profit'

export default function PeriodProfit({ rows }: { rows: StorePeriodProfit[] }) {
  const money = (value: string, currency: string) => formatMoney(BigInt(value), currency, 'fa-IR')
  return <section className="sa-card" aria-labelledby="store-period-profit">
    <header className="sa-card-head">
      <h2 id="store-period-profit">سود دوره پس از هزینه‌های عمومی</h2>
      <Link className="sa-link" href="/admin/expenses">دفتر هزینه‌ها</Link>
    </header>
    {rows.length ? <div className="sa-table-wrap" role="region" aria-label="جدول سود دوره به تفکیک ارز" tabIndex={0}>
      <table className="sa-table">
        <thead><tr><th scope="col">ارز</th><th scope="col">حاشیهٔ سفارش‌ها</th><th scope="col">هزینهٔ عمومی ثبت‌شده</th><th scope="col">سود دوره</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.currency}>
          <th scope="row"><bdi>{row.currency}</bdi></th>
          <td className="cd-num">{row.orderMargin === null ? 'نامشخص' : money(row.orderMargin, row.currency)}</td>
          <td className="cd-num">{money(row.periodExpense, row.currency)}</td>
          <td className="cd-num">{row.profit === null ? <>
            نامشخص <small>{row.incompleteOrders.toLocaleString('fa-IR')} سفارش با دادهٔ ناقص</small>
          </> : money(row.profit, row.currency)}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="sa-hint">در این بازه فروش یا هزینهٔ عمومی ثبت نشده است.</p>}
    <p className="sa-hint">فقط ردیف‌های دستهٔ «هزینهٔ عمومی فروشگاه» در دفتر هزینه‌ها از حاشیهٔ سفارش‌های این دوره کسر می‌شوند.</p>
  </section>
}
