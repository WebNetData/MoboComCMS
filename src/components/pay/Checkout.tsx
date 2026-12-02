"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PayCheckout } from "@/modules/billing/domain/pay";
import { api, money, date } from "./client";
import { Badge, ErrorNotice } from "./shared";
import PhoneVerification from "./checkout/phone";
import CheckoutMethods from "./checkout/methods";
import CheckoutProgress from "./checkout/progress";
import CheckoutResult from "./checkout/result";
import Purchase from "./checkout/purchase";
import Equivalent from "./checkout/usdt-equivalent";
import OrderSummary from "./checkout/order-summary";
import CustomerAccount from "./checkout/customer-account";
import CheckoutTracking from "./checkout/tracking";
import s from "./Pay.module.css";
import styles from "./checkout/Checkout.module.css";

export default function Checkout({ id, preferredGateway = '' }: { id: string; preferredGateway?: string }) {
  const [data, setData] = useState<PayCheckout | null>(null), [error, setError] = useState(""), [revision, setRevision] = useState(0);
  const recordedOpening = useRef("");
  const refresh = useCallback(() => setRevision(x => x + 1), []);
  useEffect(() => {
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>; let polls = 0;
    async function load() {
      try {
        const row = await api<PayCheckout>(`/api/pay/checkout/${encodeURIComponent(id)}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setData(row); setError("");
        if (row.status === "PENDING" && recordedOpening.current !== id) {
          recordedOpening.current = id;
          void fetch(`/api/pay/checkout/${encodeURIComponent(id)}/opened`, { method: "POST", keepalive: true }).catch(() => {});
        }
        const waitingForBot = row.status === "PAID" && row.botDelivery && ["QUEUED", "SENDING"].includes(row.botDelivery.status);
        const waitingForWallet = row.walletResolution && row.walletResolution.status !== 'SENT';
        const waitingForPayment = (row.status === "PENDING") || row.status === "UNDER_REVIEW";
        if (polls++ < 24 && row.verification.verified && (waitingForPayment || waitingForBot || waitingForWallet)) timer = setTimeout(load, 5000);
      } catch (e) { if (!controller.signal.aborted && e instanceof Error && e.name !== "AbortError") setError(e.message); }
    }
    void load(); return () => { controller.abort(); clearTimeout(timer); };
  }, [id, revision]);
  const hasTransfer = data?.status === "PENDING" && data.selectedGateway?.manual && data.selectedGateway.status === "READY";
  return <main className={`${s.page} ${styles.checkout}`} dir="rtl">
    <header className={styles.header}><h1>پرداخت سفارش</h1><span dir="ltr">MoboCom Pay</span></header>
    <ErrorNotice error={error} />
    {error && <button className={s.secondary} type="button" onClick={refresh}>تلاش دوباره برای دریافت وضعیت</button>}
    {!data ? !error && <p role="status">در حال دریافت اطلاعات…</p> : <>
      {!hasTransfer && !data.walletOnlyResolved && <CheckoutProgress data={data} />}
      {!data.purchase && <section className={styles.summary} data-checkout-accent={data.brand?.accent} aria-label="خلاصه سفارش">
        <div className={styles.summaryLine}>
          <div className={styles.merchantIdentity}>
            {data.brand && <span className={styles.merchantMonogram} aria-hidden="true">{Array.from(data.merchantName.trim()).slice(0, 1).join('')}</span>}
            <div><h2>{data.merchantName}</h2>{data.brand?.label && <p dir="auto">{data.brand.label}</p>}<p>سفارش <bdi>{data.externalId}</bdi></p></div>
          </div>
          {hasTransfer || data.status !== "PENDING" ? <Badge value={data.status} /> : <strong>{money(data.totalRial)}</strong>}
        </div>
        <details className={styles.disclosure}>
          <summary>جزئیات سفارش و کارمزد</summary>
          <dl className={s.priceSummary}><div><dt>مبلغ سفارش</dt><dd>{money(data.amountRial)}</dd></div>
            {data.customerFeeRial && data.customerFeeRial !== '0' && <div><dt>سهم مشتری از کارمزد</dt><dd>{money(data.customerFeeRial)}</dd></div>}
            {data.merchantFeeRial && data.merchantFeeRial !== '0' && <div><dt>سهم پذیرنده از کارمزد</dt><dd>{money(data.merchantFeeRial)}</dd></div>}
          </dl>
          {data.status === "PENDING" && <p>مهلت پرداخت <bdi>{date(data.expiresAt)}</bdi></p>}
        </details>
      </section>}
      {data.purchase && data.brand && <section className={styles.summary} data-checkout-accent={data.brand.accent} aria-label="پذیرنده">
        <h2>{data.merchantName}</h2>{data.brand.label && <p dir="auto">{data.brand.label}</p>}
      </section>}
      {data.usdt && <Equivalent rate={data.usdt} />}
      <Purchase data={data} />
      {data.order && <OrderSummary order={data.order} />}
 {data.walletResolution?.resolutionMode === 'SERVICE_SURPLUS' && <section className={s.notice}><h2>واریز بیشتر از مبلغ سفارش</h2><p>پرداخت سرویس ثبت شده است. وضعیت تحویل سرویس و شارژ مازاد جداگانه پیگیری می‌شوند.</p><p>واریز واقعی: {money(data.walletResolution.receivedRial)} · شارژ مازاد کیف پول ربات: {money(data.walletResolution.customerCreditRial)}</p><p role="status">{data.walletResolution.status === 'SENT' ? 'ربات شارژ مازاد کیف پول را تأیید کرده است؛ این پاسخ به‌تنهایی تحویل سرویس را ثابت نمی‌کند.' : 'شارژ مازاد هنوز از ربات تأیید نشده است. دوباره واریز نکنید.'}</p><button className={s.secondary} type="button" onClick={refresh}>بررسی نتیجهٔ شارژ مازاد</button></section>}
 {data.walletOnlyResolved ? <section className={s.notice}><h2>خرید سرویس لغو شده است</h2><p>{data.walletResolution?.resolutionMode === 'OVERPAID_WALLET' ? 'با تصمیم بررسی واریز، مبلغ به کیف پول اختصاص یافته است؛ سرویس این سفارش تحویل داده نمی‌شود.' : 'مبلغ نهایی درخواست کامل واریز نشده بود؛ سرویس این سفارش تحویل داده نمی‌شود.'}</p>{data.walletResolution ? <><p>واریز بررسی‌شده: {money(data.walletResolution.receivedRial)} · مبلغ شارژ کیف پول ربات: {money(data.walletResolution.customerCreditRial)}</p><p role="status">{data.walletResolution.status === 'SENT' ? 'ربات شارژ کیف پول شما را تأیید کرده است.' : 'واریز ثبت شده است؛ تأیید شارژ کیف پول از ربات هنوز دریافت نشده. دوباره واریز نکنید.'}</p><button className={s.secondary} type="button" onClick={refresh}>بررسی نتیجهٔ شارژ</button></> : <p>برای مشاهدهٔ نتیجهٔ شارژ از همان مرورگر پرداخت استفاده کنید یا با پشتیبانی پذیرنده تماس بگیرید. دوباره واریز نکنید.</p>}</section>
 : data.status === 'UNDER_REVIEW' ? <section className={s.notice}><h2>در حال بررسی و تأیید</h2><p role="status">رسید ثبت شد. دوباره واریز نکنید.</p><button className={s.secondary} type="button" onClick={refresh}>بررسی وضعیت</button></section>
 : data.status === "EXPIRED" ? <p className={s.notice}>مهلت این پرداخت پایان یافته است. لینک تازه را از فروشنده دریافت کنید.</p>
 : data.status === "CANCELLED" ? <p className={s.notice}>پذیرنده این پرداخت را لغو کرده است. برای سفارش جدید از پذیرنده لینک تازه بگیرید.</p>
        : data.status === "PAID" && !data.verification.verified ? <p className={s.notice}>این سفارش قبلاً پرداخت شده است. برای مشاهدهٔ نتیجهٔ کامل از همان مرورگر پرداخت استفاده کنید یا با فروشنده تماس بگیرید. دوباره پرداخت نکنید.</p>
        : !data.verification.verified ? <PhoneVerification id={id} onVerified={refresh} />
        : data.status === "PAID" ? <CheckoutResult data={data} refresh={refresh} />
        : <CheckoutMethods data={data} refresh={refresh} preferredGateway={preferredGateway} />}
      {data.verification.verified && <><CheckoutTracking key={id} data={data} /><CustomerAccount key={id + "account"} id={id} /></>}
    </>}
  </main>;
}
