"use client"

import { useState } from "react"
import type { AdminPayPaymentDetails } from "@/modules/billing/domain/pay"
import { api } from "../client"
import { ErrorNotice } from "../shared"
import PaymentFollowup from "./payment-followup"
import CustomerHistory from "./customer-history"
import PaymentDossier from "./payment-dossier"
import PaymentTickets from "./payment-tickets"
import s from "../Pay.module.css"

const tehran = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
})

function timestamp(value: string | null) {
  return value ? <time dateTime={value}><bdi>{tehran.format(new Date(value))}</bdi></time> : "ثبت نشده"
}

function identifier(value: string | number | null) {
  return value === null ? "ثبت نشده" : <bdi dir="ltr">{value}</bdi>
}

export default function PaymentIdentity({ id }: { id: string }) {
  const [data, setData] = useState<AdminPayPaymentDetails>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function load() {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      setData(await api<AdminPayPaymentDetails>("/api/admin/mobocom-pay/payment-details", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      }))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "دریافت اطلاعات تراکنش ناموفق بود")
    } finally { setBusy(false) }
  }

  return <section aria-label="اطلاعات تراکنش و واریز" aria-busy={busy}>
    {data ? <><PaymentContact data={data} /><PaymentFollowup data={data.followup} timestamp={timestamp} /><PaymentIdentityFacts data={data} /><PaymentDossier id={id} />{data.canLinkSupportTicket && <PaymentTickets key={id} id={id} initialTickets={data.supportTickets} />}{data.canReadCustomerHistory && <CustomerHistory key={id} id={id} />}</> : <><ErrorNotice error={error} /><button type="button" className={s.secondary} disabled={busy} onClick={() => void load()}>
      {busy ? "در حال دریافت اطلاعات…" : "نمایش پروندهٔ پرداخت"}
    </button></>}
  </section>
}

function PaymentContact({ data }: { data: AdminPayPaymentDetails }) {
  const phone = data.payerPhone ?? (data.payerPhoneLast4 ? "•••• " + data.payerPhoneLast4 : null)
  const bot = data.botCustomer
  const account = data.payerAccount
  return <section className={s.stack} aria-label="اطلاعات تماس پرداخت‌کننده">
      <h4>اطلاعات تماس پرداخت‌کننده</h4>
      <dl>
        {account?.name && <div><dt>نام حساب موبوکام</dt><dd><bdi>{account.name}</bdi></dd></div>}
        {account?.telegramId && <div><dt>شناسهٔ عددی تلگرام حساب</dt><dd>{identifier(account.telegramId)}</dd></div>}
        {account?.telegramUsername && <div><dt>نام کاربری تلگرام حساب</dt><dd>{identifier('@' + account.telegramUsername)}</dd></div>}
        <div><dt>موبایل تأییدشده در درگاه</dt><dd>{identifier(phone)}</dd></div>
        <div><dt>زمان تأیید موبایل</dt><dd>{timestamp(data.payerVerifiedAt)}</dd></div>
        {bot && <>
          <div><dt>نام اعلام‌شده توسط ربات</dt><dd>{bot.name ? <bdi>{bot.name}</bdi> : "ثبت نشده"}</dd></div>
          <div><dt>شناسهٔ عددی تلگرام از ربات</dt><dd>{identifier(bot.telegramId)}</dd></div>
          <div><dt>نام کاربری تلگرام از ربات</dt><dd>{identifier(bot.username ? "@" + bot.username : null)}</dd></div>
          {bot.phone && <div><dt>شمارهٔ تماس اعلام‌شده توسط ربات</dt><dd>{identifier(bot.phone)}</dd></div>}
        </>}
      </dl>
    </section>
}

function PaymentIdentityFacts({ data }: { data: AdminPayPaymentDetails }) {
  const receiptReference = data.receiptReference !== data.bankReference ? data.receiptReference : null
  const reportedReference = [data.bankReference, data.receiptReference].includes(data.reportedReference) ? null : data.reportedReference
  return <>
    {data.receiptAlerts.length > 0 && <section className={s.notice} aria-label="هشدارهای بررسی رسید">
      <h4>هشدارهای بررسی رسید</h4>
      <ul>{data.receiptAlerts.map(alert => <li key={alert.receiptId}>
        رسید {alert.receiptId.toLocaleString('fa-IR')} · {[alert.repeatedImage && 'فایل تصویر یکسان در فاکتور دیگر', alert.repeatedReference && 'شمارهٔ پیگیری تکرارشده برای همین حساب'].filter(Boolean).join(' · ')}
      </li>)}</ul>
    </section>}
    <details>
      <summary>شماره‌ها و زمان‌های تراکنش</summary>
      <p className={s.muted}>زمان‌ها به وقت تهران هستند.</p>
      <dl>
        <div><dt>فاکتور</dt><dd>{identifier(data.invoiceNumber)}</dd></div>
        <div><dt>شماره تراکنش ثبت‌شده</dt><dd>{identifier(data.transactionNumber)}</dd></div>
        <div><dt>شماره پیگیری بانک</dt><dd>{identifier(data.bankReference)}</dd></div>
        {receiptReference && <div><dt>شماره پیگیری ثبت‌شده برای رسید</dt><dd>{identifier(receiptReference)}</dd></div>}
        {reportedReference && <div><dt>شناسه پیگیری اعلام‌شده</dt><dd>{identifier(reportedReference)}</dd></div>}
        <div><dt>زمان ایجاد پرداخت</dt><dd>{timestamp(data.createdAt)}</dd></div>
        <div><dt>زمان صدور فاکتور</dt><dd>{timestamp(data.invoiceIssuedAt)}</dd></div>
        <div><dt>مهلت پرداخت</dt><dd>{timestamp(data.expiresAt)}</dd></div>
        <div><dt>زمان تأیید پرداخت</dt><dd>{timestamp(data.confirmedAt)}</dd></div>
        <div><dt>زمان واریز اعلام‌شده از بانک</dt><dd>{data.bankOccurredAt ? timestamp(data.bankOccurredAt) : data.bankOccurredFrom && data.bankOccurredBefore
          ? <>{timestamp(data.bankOccurredFrom)} تا پیش از {timestamp(data.bankOccurredBefore)}</>
          : "در دسترس نیست"}</dd></div>
        {data.receiptPaidAt && <div><dt>زمان واریز اعلام‌شده روی رسید</dt><dd>{timestamp(data.receiptPaidAt)}</dd></div>}
        {data.receiptSubmittedAt && <div><dt>زمان ثبت رسید</dt><dd>{timestamp(data.receiptSubmittedAt)}</dd></div>}
        {data.receiptReviewedAt && <div><dt>زمان بررسی رسید</dt><dd>{timestamp(data.receiptReviewedAt)}</dd></div>}
      </dl>
    </details>
  </>
}
