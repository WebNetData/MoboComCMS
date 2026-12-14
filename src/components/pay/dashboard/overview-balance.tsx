import { useId } from "react";
import type { PayOverview } from "@/modules/billing/domain/pay";
import Icon from "@/components/site/Icon";
import Link from "@/components/AppLink";
import { money } from "../client";
import o from "./Overview.module.css";

export function Amount({ value }: { value: string }) {
  return <span className={o.amount}><bdi dir="ltr">{money(value).replace(/ ریال$/, "")}</bdi><small>ریال</small></span>;
}

export default function BalanceCard({ data }: { data: PayOverview }) {
  const paint = useId();
  const usdt = data.assetBalances?.find(x => x.currency === "USDT");
  const isUsdt = data.merchant?.creditCurrency === "USDT";
  return <div className={o.balance}>
    <svg aria-hidden="true" focusable="false" className={o.silk} viewBox="0 0 480 360" preserveAspectRatio="none">
      <defs><linearGradient id={paint} x1="0" y1="0" x2="1" y2="0.5">
        <stop stopColor="#85fbe9"/><stop offset=".43" stopColor="#25dbcf"/><stop offset="1" stopColor="#7ec3ff" stopOpacity="0"/>
      </linearGradient></defs>
      <g fill="none" stroke={`url(#${paint})`} transform="rotate(-32 70 120)">
        {Array.from({length:24}, (_, i) => <ellipse key={i} cx={66 + i * 2} cy="106" rx={54 + i * 6} ry={25 + i * 5} strokeWidth={i % 5 ? .9 : 2} />)}
        <circle cx="204" cy="106" r="5" fill="#a7eaff" />
        <circle cx="100" cy="216" r="3" fill="#fff" />
      </g>
    </svg>
    <div className={o.balanceHead}><span><Icon name="wallet" size={20} />موجودی قابل تسویه</span><bdi className={o.assetLabel}>{isUsdt ? "USDT" : "IRR"}</bdi></div>
    <div className={o.balanceBody}>
      <strong className={o.balanceValue}>{isUsdt ? <bdi dir="ltr">{usdt?.availableAmount ?? "—"}<small> USDT</small></bdi> : <Amount value={data.stats.availableRial} />}</strong>
      {isUsdt ? <><p className={o.balanceNote}>معادل نمایشی: {usdt?.equivalentRial != null ? money(usdt.equivalentRial) : "نرخ در دسترس نیست"}</p>{usdt?.rateAt && <p className={o.rateNote}>نرخ {new Date(usdt.rateAt).toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })}{usdt.rateStatus === "STALE" && " · نرخ قدیمی"}</p>}</> : <p className={o.balanceNote}>موجودی ریالی پس از کسر مبالغ رزروشده</p>}
    </div>
    <div className={o.balanceOther}><Icon name="layers" size={16} />{isUsdt ? <>کیف پول ریالی<Amount value={data.stats.availableRial} /></> : usdt ? <>کیف پول تتری<bdi dir="ltr">{usdt.availableAmount} USDT</bdi></> : <>اعتبار خالص؛ کارمزد پلتفرم جدا ثبت می‌شود</>}</div>
    <div className={o.balanceActions}><Link href="/pay/merchant/payments" className={o.balanceLink}><Icon name="plus" size={18} />ساخت لینک پرداخت</Link><Link href="/pay/merchant/settlements" className={o.createLink}>برداشت وجه<Icon name="arrow" size={18} /></Link></div>
  </div>;
}
