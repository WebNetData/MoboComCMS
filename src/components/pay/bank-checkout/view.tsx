'use client'

import { bankAdjustmentParts, type BaleCheckout } from '@/modules/billing/domain/pay-bale-collection'
import { money } from '../client'
import s from '../Pay.module.css'
import v from '../BankCheckout.module.css'
import DestinationCard, { TransferAmount } from '../checkout/destination-card'
import Equivalent from '../checkout/usdt-equivalent'

function Resolution({ data, expired, busy, uploading, back, onRenew, onReceipt }: {
  data: BaleCheckout; expired: boolean; busy: boolean; uploading: boolean; back: string | null; onRenew: () => void; onReceipt: () => void;
}) {
  if (data.status === 'UNDER_REVIEW') return <section className={v.resolution} role="status"><span className={v.stateIcon} aria-hidden="true">…</span><h2>در حال بررسی و تأیید</h2><p>رسید شما ثبت شد. نتیجه همین‌جا نمایش داده می‌شود؛ نیازی به واریز مجدد نیست.</p>{back && <a className={s.secondary} href={back}>بازگشت به سفارش</a>}</section>
  if (expired) return <section className={`${v.resolution} ${v.expired}`}>
    <span className={v.stateIcon} aria-hidden="true">!</span><h2>مهلت پرداخت فاکتور به اتمام رسید</h2>
    <strong>دیگر به مبلغ این درخواست واریز نکنید</strong>
    {data.lateReceiptAllowed ? <>
      <p>اگر قبلاً واریز کرده‌اید، رسید همان واریز را برای بررسی دستی بفرستید.</p>
      <button type="button" className={s.button} disabled={busy || uploading} onClick={onReceipt}>ارسال رسید واریز قبلی</button>
    </> : <p>{data.payCheckoutUrl ? 'اگر واریز نکرده‌اید، برای ادامه از پذیرنده لینک تازه بگیرید.' : 'برای ادامه، درخواست تازه با مبلغ و مهلت جدید صادر کنید.'}</p>}
    {data.payCheckoutUrl
      ? back && <a className={s.secondary} href={back}>بازگشت به سفارش</a>
      : <button type="button" className={s.button} disabled={busy || uploading} onClick={onRenew}>{busy ? 'در حال دریافت…' : 'صدور مجدد فاکتور'}</button>}
  </section>
  if (data.status === 'PAID') return <section className={`${v.resolution} ${v.success}`}><span className={v.stateIcon} aria-hidden="true">✓</span>
    <h2>{data.invoicePaidElsewhere ? 'فاکتور تسویه شده است' : 'پرداخت تأیید شد'}</h2>
    <p>{data.invoicePaidElsewhere ? 'این نوبت واریز بسته شده است. برای فاکتور تسویه‌شده دوباره واریز نکنید.' : 'واریز شما ثبت شده است.'}</p>
    {back && <a className={s.button} href={back}>{data.payCheckoutUrl ? 'بازگشت به سفارش' : 'مشاهدهٔ فاکتور'}</a>}
  </section>
  if (['WALLET_ONLY_RESOLUTION','SERVICE_SURPLUS_RESOLUTION'].includes(data.reviewReason)) return <section className={v.resolution}><h2>نتیجهٔ بررسی واریز ثبت شد</h2><p>وضعیت سفارش و نتیجهٔ شارژ کیف پول را در پروندهٔ اصلی مشاهده کنید. دوباره واریز نکنید.</p>{back && <a className={s.button} href={back}>مشاهدهٔ نتیجهٔ سفارش و کیف پول</a>}</section>
  return <section className={v.resolution}><h2>{data.reviewReason === 'RECEIPT_REJECTED' ? 'رسید تأیید نشد' : 'پرداخت نیازمند بررسی است'}</h2><p>{data.reviewReason === 'RECEIPT_REJECTED' ? 'برای ادامه، درخواست تازه صادر کنید.' : 'برای پیگیری این واریز با پشتیبانی تماس بگیرید.'}</p>{data.reviewReason === 'RECEIPT_REJECTED' && <button type="button" className={s.button} disabled={busy} onClick={onRenew}>صدور درخواست تازه</button>}</section>
}

export default function BankCheckoutView({ data, error, expired, countdown, remaining, accepted, busy, copied, uploading, back, onAcceptChoice, onAccept, onRenew, onCopy, onReceipt, onRefresh }: {
  data: BaleCheckout | null; error: string; expired: boolean; countdown: string; remaining: number | null
  accepted: boolean; busy: boolean; copied: string; uploading: boolean; back: string | null
  onAcceptChoice: (value: boolean) => void; onAccept: () => void; onRenew: () => void
  onCopy: (label: string, value: string) => void; onReceipt: () => void; onRefresh: () => void
}) {
  const pending = data?.status === 'PENDING' && !expired
  const merchant = Boolean(data?.payCheckoutUrl)
  const showDestination = pending && data?.accepted && data.bank && !error
  const extra = data ? bankAdjustmentParts(data.adjustmentRial) : null
  const status = error ? 'دریافت ناموفق' : uploading ? 'در حال ثبت رسید' : !data ? 'در حال دریافت' : expired ? 'مهلت پایان یافت' : data.status === 'UNDER_REVIEW' ? 'در حال بررسی' : data.status === 'PAID' ? 'تأیید شد' : data.status === 'REVIEW' ? 'نیازمند بررسی' : data.accepted ? 'در انتظار واریز' : 'بررسی مبلغ'
  return <main className={`${s.page} ${v.page}`} data-payment-surface={!data ? 'loading' : merchant ? 'merchant' : 'mobocom'} dir="rtl">
    <header className={v.header}>
      <div className={v.brand}>
        <span>{!data ? 'موبوکام' : merchant ? 'موبوکام‌پی · پذیرندگان' : 'موبوکام · امور مالی'}</span>
        <h1>{!data ? 'پرداخت بانکی' : merchant ? 'پرداخت سفارش پذیرنده' : 'پرداخت فاکتور موبوکام'}</h1>
      </div>
      <span className={v.badge} data-state={expired ? 'EXPIRED' : data?.status}><i aria-hidden="true" />{status}</span>
    </header>
    {error && <div className={v.error} role="alert"><p>{error}</p><button type="button" className={s.secondary} onClick={onRefresh}>تلاش دوباره</button></div>}
    {!data ? !error && <div className={v.panel} role="status">در حال دریافت اطلاعات پرداخت…</div> : <section className={v.panel} aria-labelledby="bank-payment-title">
      {merchant && data.merchantName && <div className={v.merchantIdentity}><span>پذیرنده</span><strong dir="auto">{data.merchantName}</strong></div>}
      <div className={v.invoice}><h2 id="bank-payment-title">{merchant ? 'شمارهٔ فاکتور سفارش' : 'شمارهٔ فاکتور موبوکام'}</h2><bdi title={data.invoiceNumber}>{data.invoiceNumber}</bdi></div>
      {pending && !data.receiptOnly && <><TransferAmount value={data.collectedRial} onCopy={showDestination ? onCopy : undefined} preferredUnit={merchant ? 'rial' : 'toman'} />
      {merchant && <Equivalent rate={data.usdt} />}
      <details className={v.breakdown} open={!merchant && !data.accepted ? true : undefined}><summary>جزئیات مبلغ</summary><dl>
        <div><dt>{merchant ? 'مبلغ سفارش' : 'ماندهٔ فاکتور'}</dt><dd>{money(data.orderRial ?? data.principalRial)}</dd></div>
        {data.customerFeeRial && data.customerFeeRial !== '0' && <div><dt>سهم مشتری از کارمزد</dt><dd>{money(data.customerFeeRial)}</dd></div>}
        {data.merchantFeeRial && data.merchantFeeRial !== '0' && <div><dt>سهم پذیرنده از کارمزد</dt><dd>{money(data.merchantFeeRial)}</dd></div>}
        {extra && <div><dt>مبلغ یکتای تشخیص واریز</dt><dd>{money(extra.detectionRial)}</dd></div>}
        {extra && extra.roundingRial !== '0' && <div><dt>گردکردن مبلغ واریز</dt><dd>{money(extra.roundingRial)}</dd></div>}
      </dl>{!merchant && data.usdt && <Equivalent rate={data.usdt} />}</details></>}
      {error ? <p className={v.muted}>برای ادامه، وضعیت درخواست را تازه کنید.</p> : pending && data.receiptOnly ?
        <div className={v.consent}><p role="status">مقصد واریز این درخواست در دسترس نیست. با این درخواست واریز تازه انجام ندهید.</p>
          {data.accepted ? <button type="button" className={s.button} disabled={uploading} onClick={onReceipt}>ارسال رسید واریز قبلی</button>
            : <p className={v.muted}>برای دریافت لینک تازه با پذیرنده یا پشتیبانی تماس بگیرید.</p>}</div>
        : pending ? <>
        <div className={v.timer}><div><span>زمان باقی‌مانده برای واریز</span><strong dir="ltr">{countdown}</strong></div><progress aria-label="مهلت باقی‌مانده پرداخت" max={Math.max(1, (Date.parse(data.expiresAt) - Date.parse(data.validFrom)) / 1000)} value={remaining ?? 0} /></div>
        {!data.accepted ? <div className={v.consent}><label className={s.check}><input type="checkbox" checked={accepted} onChange={event => onAcceptChoice(event.target.checked)} />مبلغ نهایی و هزینهٔ خدمت را می‌پذیرم</label><button type="button" className={s.button} disabled={!accepted || busy} onClick={onAccept}>{busy ? 'در حال ثبت…' : 'نمایش مقصد واریز'}</button></div>
          : data.bank ? <>
            <DestinationCard bank={data.bank} onCopy={onCopy} />
            <div className={v.instructions}>
              <strong>همین مبلغ را تا پایان مهلت واریز کنید.</strong>
              <p>پس از دریافت پیامک بانکی معتبر، نتیجهٔ تأیید خودکار همین‌جا نمایش داده می‌شود. اگر مبلغ متفاوتی واریز کرده‌اید یا نتیجه هنوز نیامده، دوباره واریز نکنید و رسید را بفرستید.</p>
            </div>
            {copied && <p className={v.feedback} role="status">{copied}</p>}
            <button type="button" className={s.secondary} disabled={uploading} onClick={onReceipt}>{uploading ? 'در حال ثبت رسید…' : 'ارسال رسید برای بررسی'}</button>
          </>
          : <p className={v.muted}>اطلاعات واریز هنوز آماده نیست؛ وضعیت را تازه کنید.</p>}
        </> : <Resolution data={data} expired={expired} busy={busy} uploading={uploading} back={back} onRenew={onRenew} onReceipt={onReceipt} />}
    </section>}
    <footer className={v.footer}><span>{merchant ? 'پردازش پرداخت با موبوکام‌پی' : 'درگاه مستقیم موبوکام'}</span>{back && pending && <a href={back}>{merchant ? 'بازگشت به سفارش' : 'بازگشت به فاکتور'}</a>}</footer>
  </main>
}
