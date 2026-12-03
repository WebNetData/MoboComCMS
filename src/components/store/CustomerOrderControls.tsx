import type { CustomerOrderAction } from '@/modules/store/server/customer-actions'
import { StoreIcon } from '@/components/store/StoreIcons'
import s from './CustomerOrderControls.module.css'

const fa = (count: number) => count.toLocaleString('fa-IR')

export function BuyerActionSummary() {
  return <span className={s.listNotice}><StoreIcon name="bell" size={14} />نیازمند اقدام شما</span>
}

function actionLink(action: CustomerOrderAction) {
  switch (action.kind) {
    case 'secure': return { title: `پاسخ به ${fa(action.count)} درخواست امن`, href: '#order-secure-input' }
    case 'conversation': return { title: 'پاسخ به پرسش کارشناس', href: '#order-conversation' }
    case 'charge': return { title: `بررسی ${fa(action.count)} پیشنهاد هزینهٔ تکمیلی`, href: '#order-additional-services' }
    case 'alternative': return { title: `بررسی ${fa(action.count)} پیشنهاد جایگزین`, href: '#order-alternatives' }
    case 'alternative-payment': return { title: 'پرداخت اختلاف قیمت گزینهٔ جایگزین', href: '#order-alternatives' }
    case 'payment': return { title: `پرداخت فاکتور تکمیلی ${action.invoiceNumber}`, href: `/invoice/${encodeURIComponent(action.invoiceNumber)}` }
  }
}

export function BuyerActionPanel({ actions }: { actions: CustomerOrderAction[] }) {
  if (!actions.length) return null
  return <section className={s.actionPanel} aria-labelledby="buyer-action-heading">
    <h2 id="buyer-action-heading"><StoreIcon name="bell" size={19} />اقدام‌های لازم برای این سفارش</h2>
    <ul className={s.actionList}>{actions.map(action => {
      const link = actionLink(action)
      return <li key={link.href}><a href={link.href}><bdi>{link.title}</bdi><StoreIcon name="chevron" size={16} /></a></li>
    })}</ul>
  </section>
}

export function DownloadCompletionReport({ orderId }: { orderId: number }) {
  return <section className={s.report} aria-labelledby="completion-report-heading">
    <div>
      <h2 id="completion-report-heading"><StoreIcon name="receipt" size={19} />گزارش انجام خدمات</h2>
      <p>خدمات تکمیل‌شده و زمان انجام آن‌ها</p>
    </div>
    <a className="sx-btn" href={`/api/store/orders/${orderId}/completion-report`} download>دریافت گزارش</a>
  </section>
}
