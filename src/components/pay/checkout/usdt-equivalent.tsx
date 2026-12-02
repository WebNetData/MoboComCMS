import type { UsdtEquivalent } from '@/modules/billing/domain/pay-usdt-equivalent'
import v from '../BankCheckout.module.css'

/** Informational conversion only; no network or asset transfer is implied. */
export default function Equivalent({ rate }: { rate?: UsdtEquivalent }) {
  const available = rate?.status === 'AVAILABLE' && rate.amount
  const asOf = rate?.asOf ? new Date(rate.asOf).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''
  return <section className={v.equivalent} aria-label="معادل نمایشی تتر">
    <span className={v.coin} aria-hidden="true">₮</span>
    <div className={v.asset}><strong>معادل تتر</strong><span>برآورد همین مبلغ پرداخت</span></div>
    <div className={v.conversion}>{available ? <strong dir="ltr">{rate.lessThan ? '< ' : '≈ '}{rate.amount} <small>USDT</small></strong> : <span>{rate?.status === 'STALE' ? 'نرخ نیازمند به‌روزرسانی است' : 'نرخ تتر در دسترس نیست'}</span>}
      <details className={v.rateDetails}><summary>نرخ و زمان به‌روزرسانی</summary><div>
        {available && <p>هر تتر: <bdi>{Number(rate.rateToman).toLocaleString('fa-IR', { maximumFractionDigits: 12 })}</bdi> تومان</p>}
        {asOf && <p>{rate?.manual ? 'نرخ دستی یا قفل‌شده' : 'آخرین نرخ تأییدشده'}: {asOf}</p>}
        {rate?.derived && <p>برآورد از نرخ دلار است؛ نرخ مستقیم بازار تتر نیست.</p>}
        <p>این معادل با مبلغ و نرخ به‌روز محاسبه می‌شود؛ مبلغ ریالی درخواست ثابت است و پرداخت تتری یا انتقال روی شبکه انجام نمی‌شود.</p>
      </div></details>
    </div>
  </section>
}
