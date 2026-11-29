import type { PayCheckout } from '@/modules/billing/domain/pay'
import { money } from '../client'
import s from '../Pay.module.css'
import styles from './Checkout.module.css'

export default function OrderSummary({ order }: { order: NonNullable<PayCheckout['order']> }) {
  return <section className={`${styles.summary} ${s.stack}`} aria-label="ریز سفارش">
    <h2>ریز سفارش</h2>
    {order.summary && <p>{order.summary}</p>}
    {order.items.length > 0 && <ul className={s.stack}>{order.items.map((item, index) => <li key={index}>
      <div className={s.row}><strong>{item.label}</strong><span>{money((BigInt(item.unitRial) * BigInt(item.quantity) - BigInt(item.discountRial)).toString())}</span></div>
      <p className={s.muted}>{item.quantity.toLocaleString('fa-IR')} × {money(item.unitRial)}
        {item.discountRial !== '0' && <> · تخفیف {money(item.discountRial)}</>}
      </p>
    </li>)}</ul>}
  </section>
}
