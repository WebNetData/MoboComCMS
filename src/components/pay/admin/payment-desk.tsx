"use client";
import RefundDesk from "./refund-desk";

import { useEffect, useState, type FormEvent } from "react";
import JalaliDateInput from "@/components/date/JalaliDateInput";
import workbench from './OperationsWorkbench.module.css'
import type { PayPaymentView } from "@/modules/billing/domain/pay";
import { api, json, labels } from "../client";
import { ErrorNotice, Field } from "../shared";
import { Pager, PaymentTable } from "../dashboard/tables";
import s from "../Pay.module.css";
import layout from "../WorkspaceContent.module.css";
import PaymentIdentity from "./payment-identity";

type PaymentPage = { items: PayPaymentView[]; page: number; pages: number; total: number };
type Result = { request: string; data: PaymentPage } | { request: string; error: string };
const advancedFields = ["from", "to", "dateField", "minAmount", "maxAmount", "merchant", "terminal", "provider", "receipt", "phoneLast4", "sort"] as const;
const defaultFilters = { q: "", phone: "", status: "", page: 1, advanced: [] as [string, string][] };
const providers = [
  ["CARD_TRANSFER", "کارت‌به‌کارت"], ["MOBOCOM_PAY", "موبوکام‌پی"], ["MANUAL", "پرداخت دستی"],
  ["MELLAT", "ملت"], ["FRENZYEX", "فرنزی"], ["PLISIO", "پلیسیو"], ["SNAPPPAY", "اسنپ‌پی"],
  ["DIGIPAY", "دیجی‌پی"], ["AZKI", "ازکی‌وام"], ["UNSELECTED", "درگاه انتخاب نشده"],
];

export default function PaymentDesk({ canSearchPhone, initialPayment = "", initialStatus = "" }: { canSearchPhone: boolean; initialPayment?: string; initialStatus?: string }) {
  const [filters, setFilters] = useState({ ...defaultFilters, q: initialPayment, status: initialStatus });
  const [queryInput, setQueryInput] = useState(initialPayment);
  const [statusInput, setStatusInput] = useState(initialStatus);
  const [result, setResult] = useState<Result>();
  const [refresh, setRefresh] = useState(0);
  const [dates, setDates] = useState({ from: "", to: "" });
  const query = new URLSearchParams([
    ["q", filters.q], ["status", filters.status], ["page", String(filters.page)], ...filters.advanced,
  ]).toString();
  const phone = filters.phone;
  const request = query + "#" + refresh;

  useEffect(() => {
    const controller = new AbortController();
    api<PaymentPage>("/api/admin/mobocom-pay/payments?" + query, { ...(phone ? json("POST", { phone }) : {}), signal: controller.signal, cache: "no-store" })
      .then(data => { if (!controller.signal.aborted) setResult({ request, data }); })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ request, error: error instanceof Error ? error.message : "دریافت پرداخت‌ها ناموفق بود" });
      });
    return () => controller.abort();
  }, [query, request, phone]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const field = (name: string) => String(values.get(name) ?? "").trim();
    const advanced = advancedFields.flatMap((name): [string, string][] => {
      const value = field(name);
      return value ? [[name, value]] : [];
    });
    setFilters({ q: field("q"), phone: field("phone"), status: field("status"), page: 1, advanced });
    setRefresh(value => value + 1);
  }

  function reset() {
    setDates({ from: "", to: "" });
    setQueryInput("");
    setStatusInput("");
    setFilters(defaultFilters);
    setRefresh(value => value + 1);
  }

  const current = result?.request === request ? result : undefined;
  return (
    <div className={layout.workspace}>
      <RefundDesk />
      <section className={layout.panel} aria-labelledby="admin-payment-search">
        <div className={layout.sectionHead}>
          <div><h2 id="admin-payment-search">جست‌وجوی پرداخت‌ها</h2><p>با شمارهٔ فاکتور، تراکنش، پیگیری، شناسهٔ سفارش یا نام پذیرنده جست‌وجو کنید. شماره‌ها را می‌توانید با ارقام فارسی یا لاتین وارد کنید.</p></div>
        </div>
        <form className={workbench.paymentSearch} method="post" onSubmit={search} onReset={reset}>
          <div className={workbench.paymentFilters}>
            <Field label="شماره، شناسه یا نام پذیرنده"><input name="q" maxLength={100} dir="auto" value={queryInput} onChange={event => setQueryInput(event.target.value)} /></Field>
            {canSearchPhone && <Field label="موبایل کامل تأییدشده"><input name="phone" type="tel" maxLength={24} autoComplete="off" dir="ltr" /></Field>}
            <Field label="وضعیت پرداخت"><select name="status" value={statusInput} onChange={event => setStatusInput(event.target.value)}>
              <option value="">همهٔ وضعیت‌ها</option>{["PENDING", "UNDER_REVIEW", "PAID", "EXPIRED", "CANCELLED"].map(value => <option key={value} value={value}>{labels[value]}</option>)}
              <option value="BOT_ATTENTION">پرداخت‌شده، تحویل ربات نیازمند پیگیری</option>
              <option value="BOT_UNDELIVERED">همهٔ پرداخت‌های تحویل‌نشده به ربات</option>
              <option value="AUTO_BANK_DAY">تأیید خودکار کارت‌به‌کارت در ۲۴ ساعت اخیر</option>
              <option value="REVIEWED_BANK_DAY">تأیید پس از بررسی کارت‌به‌کارت در ۲۴ ساعت اخیر</option>
            </select></Field>
          </div>
          <details className={workbench.paymentAdvanced}>
            <summary>فیلترهای پیشرفته {filters.advanced.length > 0 && <small>· {filters.advanced.length.toLocaleString("fa-IR")} انتخاب</small>}</summary>
            <div className={workbench.paymentFilters}>
              <Field label="پذیرنده"><input name="merchant" maxLength={100} dir="auto" /></Field>
              <Field label="پایانه"><input name="terminal" maxLength={100} dir="auto" /></Field>
              <Field label="درگاه استفاده‌شده"><select name="provider"><option value="">همهٔ درگاه‌ها</option>{providers.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="وضعیت رسید"><select name="receipt"><option value="">همهٔ رسیدها</option><option value="NONE">بدون رسید</option>{["PENDING", "APPROVED", "REJECTED"].map(value => <option key={value} value={value}>{labels[value]}</option>)}</select></Field>
              <Field label="چهار رقم آخر موبایل تأییدشده"><input name="phoneLast4" maxLength={4} inputMode="numeric" dir="ltr" /></Field>
              <Field label="مرتب‌سازی"><select name="sort"><option value="">جدیدترین ثبت</option><option value="oldest">قدیمی‌ترین ثبت</option><option value="paidNewest">جدیدترین تأیید پرداخت</option><option value="amountHigh">بیشترین مبلغ سفارش</option><option value="amountLow">کمترین مبلغ سفارش</option></select></Field>
              <Field label="حداقل مبلغ سفارش (ریال)"><input name="minAmount" inputMode="numeric" maxLength={16} dir="ltr" /></Field>
              <Field label="حداکثر مبلغ سفارش (ریال)"><input name="maxAmount" inputMode="numeric" maxLength={16} dir="ltr" /></Field>
              <Field label="مبنای تاریخ"><select name="dateField"><option value="">ثبت پرداخت</option><option value="paidAt">تأیید پرداخت</option></select></Field>
              <Field label="از تاریخ (تهران)"><JalaliDateInput name="from" aria-label="از تاریخ (تهران)" value={dates.from} onChange={from => setDates(current => ({ ...current, from }))} /></Field>
              <Field label="تا تاریخ (تهران)"><JalaliDateInput name="to" aria-label="تا تاریخ (تهران)" value={dates.to} onChange={to => setDates(current => ({ ...current, to }))} /></Field>
            </div>
          </details>
          <div className={s.actions}><button className={`${s.button} ${layout.primaryAction}`} type="submit">جست‌وجو</button><button className={s.secondary} type="reset">پاک‌کردن فیلترها</button></div>
        </form>
      </section>
      <div className={workbench.resultPanel} aria-busy={!current}>
        {!current && <p role="status">در حال دریافت پرداخت‌ها…</p>}
        {current && "error" in current && <><ErrorNotice error={current.error} /><button type="button" className={s.secondary} onClick={() => setRefresh(value => value + 1)}>تلاش دوباره</button></>}
        {current && "data" in current && <>
          <p role="status">{current.data.total.toLocaleString("fa-IR")} پرداخت یافت شد.</p>
          <PaymentTable items={current.data.items} adminReceipts initiallyExpanded={initialPayment} renderDetails={id => <PaymentIdentity id={id} />} />
          {current.data.pages > 1 && <Pager page={current.data.page} pages={current.data.pages} setPage={page => setFilters(previous => ({ ...previous, page }))} />}
        </>}
      </div>
    </div>
  );
}
