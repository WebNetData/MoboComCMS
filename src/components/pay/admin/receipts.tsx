"use client";
import DeskHeader from './desk-header'
import { useEffect, useState } from "react";
import type { PayReceiptView } from "@/modules/billing/domain/pay";
import { api, json, money, date } from "../client";
import { Badge, Field, ErrorNotice } from "../shared";
import s from "../Pay.module.css";
import styles from "./Receipts.module.css";
import StatementImport from "./statement-preview";
import type { StatementPreview } from "@/modules/billing/domain/pay-statement";
import WalletResolution from './wallet-resolution'
import Link from '@/components/AppLink'

const methodLabels = { NONE: "تأیید نشده", AUTO: "خودکار", MANUAL: "دستی", BANK: "بانک", PROVIDER: "ارائه‌دهنده" } as const;
const sourceLabels = { "": "ثبت نشده", SMS: "پیامک", BALE: "بله", BANK: "بانک", STAFF: "کارشناس", PROVIDER: "ارائه‌دهنده" } as const;

type ReceiptPage = { items: PayReceiptView[]; counts: Record<string, number>; total: number; page: number; pages: number };

type ReviewResult = { status: string; alreadyPaid: boolean; confirmation: PayReceiptView["confirmation"]; message: string };

export default function Receipts() {
  const [queuePage, setQueuePage] = useState<ReceiptPage | null>(null);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reviewError, setReviewError] = useState<{ id: number; text: string } | null>(null)
  const [paidResults, setPaidResults] = useState<Record<number, ReviewResult>>({})
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [trackingCodes, setTrackingCodes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [reviewModes, setReviewModes] = useState<Record<number, string>>({});
  const [filter, setFilter] = useState("PENDING");
  const [statement, setStatement] = useState<StatementPreview | null>(null);
  const [matchedRows, setMatchedRows] = useState<PayReceiptView[] | null>(null);
  const status = filter === "STATEMENT" ? "PENDING" : filter;
  const statementIds = statement?.suggestions.map(item => item.receiptId).join(",");
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ status, page: String(page) });
    api<ReceiptPage>("/api/admin/mobocom-pay/receipts?" + query, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setQueuePage(result); })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "دریافت رسیدها ناموفق بود");
      });
    return () => controller.abort();
  }, [status, page, refresh]);

  useEffect(() => {
    if (!statementIds) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ ids: statementIds });
    api<{ items: PayReceiptView[] }>("/api/admin/mobocom-pay/receipts?" + query, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setMatchedRows(result.items); })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "دریافت رسیدهای پیشنهادی ناموفق بود");
      });
    return () => controller.abort();
  }, [statementIds, refresh]);

  function filterReceipts(next: string) {
    if (next === filter) return;
    if ((next === "STATEMENT" ? "PENDING" : next) !== status || page !== 1) setQueuePage(null);
    setError("");
    setPaidResults({})
    setPage(1);
    setFilter(next);
  }
  function goTo(next: number) {
    setError("");
    setQueuePage(null);
    if (next === page) reload();
    else setPage(next);
  }
  function reload() {
    setError("");
    setReviewError(null)
    setRefresh(current => current + 1);
  }
  async function review(id: number, action: "approve" | "reject") {
    if (busy) return
    // The server checks the locked invoice before requiring a transfer reference.
    setReviewError(null)
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await api<ReviewResult>("/api/admin/mobocom-pay/receipts", json("PATCH", { id, action, note: notes[id] || "", trackingCode: (trackingCodes[id] || "").trim() || undefined }));
      if (result.alreadyPaid) {
        setPaidResults(current => ({ ...current, [id]: result }))
        return
      }
      setMessage(result.message);
      reload();
    } catch (e) { setReviewError({ id, text: e instanceof Error ? e.message : "بررسی ناموفق بود" }); }
    finally { setBusy(false); }
  }
  const proposals = new Map(statement?.suggestions.map(item => [item.receiptId, item.entry]));
  const visible = filter === "STATEMENT"
    ? statementIds ? matchedRows?.filter(r => r.status === "PENDING" && proposals.has(r.id)) : []
    : queuePage?.items;
  const pending = queuePage?.counts.PENDING ?? 0;
  const reviewed = (queuePage?.counts.APPROVED ?? 0) + (queuePage?.counts.REJECTED ?? 0);
  return <section className={`${s.stack} ${styles.queue}`}>
    <DeskHeader icon="receipt" title="صف رسیدهای مشتریان" description="تصویر و شناسهٔ انتقال را با گردش حساب بانک تطبیق دهید.">
      <button type="button" className={s.secondary} disabled={busy} onClick={reload}>به‌روزرسانی رسیدها</button>
    </DeskHeader>
    <ErrorNotice error={error} />
    <StatementImport result={statement} onResult={result => { setStatement(result); setMatchedRows(null); filterReceipts(result ? "STATEMENT" : "PENDING"); if (result) reload(); }} />
    {message && <p className={styles.result} role="status">{message}</p>}
    {queuePage && <div className={styles.summary} aria-label="خلاصه صف رسیدها">
      <div><span>کل رسیدها</span><strong>{(pending + reviewed).toLocaleString("fa-IR")}</strong></div>
      <div><span>در انتظار بررسی</span><strong>{pending.toLocaleString("fa-IR")}</strong></div>
      <div><span>بررسی‌شده</span><strong>{reviewed.toLocaleString("fa-IR")}</strong></div>
    </div>}
    <div className={styles.filter}><Field label="وضعیت رسید"><select value={filter} onChange={e => filterReceipts(e.target.value)}><option value="ALL">همه رسیدها</option><option value="PENDING">در انتظار بررسی</option><option value="APPROVED">تأیید شده</option><option value="REJECTED">رد شده</option>{statement && <option value="STATEMENT">پیشنهادهای گردش حساب</option>}</select></Field>
      <span role="status">{visible ? `${(filter === "STATEMENT" ? visible.length : queuePage?.total ?? 0).toLocaleString("fa-IR")} رسید` : error ? "" : "در حال دریافت رسیدها…"}</span>
    </div>
    {visible && <>
      {visible?.length === 0 && <p className={styles.empty}>رسیدی با این وضعیت یافت نشد.</p>}
      {visible?.map(item => {
        const result = paidResults[item.id]
        const r: PayReceiptView = result ? { ...item, status: result.status, paymentStatus: 'PAID', confirmation: result.confirmation, canWalletResolve: false } : item
        const alreadyPaid = r.paymentStatus === "PAID";
        const reportedDifference = Boolean(r.canWalletResolve && r.reportedRial && r.reportedRial !== r.totalRial)
        const defaultMode = reportedDifference ? 'FULL_WALLET' : 'PAYMENT'
        const selectedMode = reviewModes[r.id] || defaultMode
        const walletMode = !alreadyPaid && r.canWalletResolve && selectedMode !== 'PAYMENT';
        const proposal = r.status === "PENDING" && !alreadyPaid ? proposals.get(r.id) : null;
        return <article className={`${s.card} ${styles.receipt}`} key={r.id}>
          <div className={`${s.sectionHead} ${styles.receiptHead}`}><div><h3>{r.merchantName}</h3><p className={s.muted}>سفارش <bdi>{r.externalId}</bdi> · {date(r.createdAt)}</p></div><Badge value={r.status} /></div>
          {result && <div className={styles.paidNotice}>
            <p role="status"><strong>رسید {r.id.toLocaleString('fa-IR')} · </strong>{result.message}</p>
            <button type="button" className={s.secondary} disabled={busy} onClick={reload}>به‌روزرسانی صف</button>
          </div>}
          {alreadyPaid && !result && <p className={styles.paidNotice}>این پرداخت قبلاً {r.confirmation?.method === "AUTO" ? "به‌صورت خودکار " : ""}تأیید شده است. مبلغ دوباره به کیف پول اضافه نمی‌شود.</p>}
          {r.walletResolution && <div className={s.notice}><strong>{r.walletResolution.resolutionMode === 'SERVICE_SURPLUS' ? 'پرداخت سرویس ثبت شده؛ مازاد به کیف پول مشتری در ربات اختصاص یافته است' : 'خرید سرویس لغو شده؛ مقصد وجه کیف پول مشتری در ربات است'}</strong><p>واریز واقعی: {money(r.walletResolution.receivedRial)} · شارژ مشتری: {money(r.walletResolution.customerCreditRial)} · خالص پذیرنده: {money(r.walletResolution.merchantCreditRial)}</p><p role="status">{r.walletResolution.deliveryStatus === 'SENT' ? 'ربات شارژ همین کیف پول را تأیید کرده است.' : 'ثبت مالی انجام شده؛ شارژ کیف پول هنوز از ربات تأیید قطعی نگرفته است.'}</p><Link href={'/admin/mobocom-pay/payments?payment=' + r.walletResolution.settlementPaymentId}>پروندهٔ مالی و نتیجهٔ شارژ</Link></div>}
          {proposal && <div className={`${s.notice} ${styles.statementMatch}`}>
            <strong>پیشنهاد از گردش حساب</strong>
            <dl className={styles.facts}><div><dt>مبلغ واریز</dt><dd>{money(proposal.amountRial)}</dd></div><div><dt>زمان واریز</dt><dd>{date(proposal.at)}</dd></div><div><dt>شناسهٔ بانکی</dt><dd><bdi>{proposal.reference}</bdi></dd></div></dl>
            {!r.trackingCode && <button className={s.secondary} type="button" onClick={() => setTrackingCodes(current => ({ ...current, [r.id]: proposal.reference }))}>انتقال شناسه به فرم تأیید</button>}
          </div>}
          <div className={styles.body}>
            {r.hasImage ? <a className={styles.imageLink} href={`/api/pay/receipt-image/${r.id}`} target="_blank" rel="noreferrer"><img className={s.receiptImage} loading="lazy" src={`/api/pay/receipt-image/${r.id}`} alt={`رسید سفارش ${r.externalId}`} /><span>مشاهده تصویر در اندازه اصلی (پنجره جدید)</span></a> : <p className={s.muted}>تصویر رسید در دسترس نیست</p>}
            <div className={styles.details}>
              <dl className={styles.facts}><div><dt>{alreadyPaid ? "مبلغ وصول‌شده" : "مبلغ درخواست پرداخت"}</dt><dd>{money(r.totalRial)}</dd></div>{r.reportedRial != null && <div><dt>مبلغ ثبت‌شده همراه رسید</dt><dd>{money(r.reportedRial)}</dd></div>}{r.feeRial != null && <div><dt>کارمزد قرارداد پرداخت</dt><dd>{money(r.feeRial)}</dd></div>}{r.netRial != null && <div><dt>خالص پذیرنده</dt><dd>{money(r.netRial)}</dd></div>}{r.platformFeeRial != null && <div><dt>کارمزد پلتفرم{!alreadyPaid ? " (برآورد)" : ""}</dt><dd>{money(r.platformFeeRial)}</dd></div>}{r.creditAmount != null && <div><dt>اعتبار پذیرنده</dt><dd><bdi>{r.creditAmount} {r.creditCurrency}</bdi></dd></div>}</dl>
              {r.platformFeeRial != null && <p className={styles.caption}>کارمزد پلتفرم در خالص اعتبار پذیرنده لحاظ نمی‌شود</p>}
              <dl className={styles.facts}><div><dt>پرداخت‌کننده</dt><dd>{r.payerName}</dd></div><div><dt>شماره تأییدشده</dt><dd><bdi dir="ltr">{r.payerPhone || (r.phoneLast4 ? '…' + r.phoneLast4 : '—')}</bdi></dd></div><div><dt>شناسه پیگیری</dt><dd><bdi>{r.trackingCode || "ثبت نشده"}</bdi></dd></div>{r.confirmation && <><div><dt>روش تأیید پرداخت</dt><dd>{methodLabels[r.confirmation.method]}</dd></div><div><dt>منبع تأیید</dt><dd>{sourceLabels[r.confirmation.source]}</dd></div></>}</dl>
              {r.adminNote && <p className={styles.caption}>توضیح بررسی: {r.adminNote}</p>}
            </div>
          </div>
          {r.status === "PENDING" && <div className={styles.review}>
            <h4>ثبت نتیجهٔ بررسی</h4>
            {r.canWalletResolve && <Field label={`نوع تصمیم برای رسید ${r.id}`}>
              <select disabled={busy} value={selectedMode} onChange={event => setReviewModes(current => ({ ...current, [r.id]: event.target.value }))}>
                <option value="PAYMENT">تأیید مبلغ دقیق فاکتور</option>
                <option value="FULL_WALLET">اصلاح مبلغ و شارژ کل واریزی به کیف پول ربات</option>
                {!r.botTopUp && <optgroup label="سایر روش‌های تسویه طبق قرارداد">
                  <option value="UNDERPAID_WALLET">کمتر از اصل سفارش، شارژ پس از کارمزد</option>
                  <option value="SHORTFALL_WALLET">کسری کارمزد یا مبلغ یکتا، شارژ پس از کارمزد</option>
                  <option value="OVERPAID_WALLET">اضافه‌واریزی، شارژ پس از کارمزد و لغو سرویس</option>
                  <option value="SERVICE_SURPLUS">پرداخت سرویس و شارژ مازاد</option>
                </optgroup>}
              </select>
            </Field>}
            {r.canWalletResolve && !walletMode && <button type="button" disabled={busy} className={s.secondary}
              onClick={() => setReviewModes(current => ({ ...current, [r.id]: 'FULL_WALLET' }))}>واریز کمتر یا بیشتر؟ اصلاح مبلغ</button>}
            {reviewError?.id === r.id && <p role="alert" className={styles.paidNotice}>{reviewError.text}</p>}
            {!r.trackingCode && !alreadyPaid && <Field label={`شناسه پیگیری انتقال برای رسید ${r.id} (برای تأیید الزامی)`}><input disabled={busy} value={trackingCodes[r.id] || ""} onChange={e => setTrackingCodes({ ...trackingCodes, [r.id]: e.target.value })} dir="auto" /></Field>}
            <Field label={`توضیح بررسی رسید ${r.id}`}><input disabled={busy} value={notes[r.id] || ""} onChange={e => setNotes({ ...notes, [r.id]: e.target.value })} maxLength={300} /></Field>
            {walletMode && <WalletResolution key={selectedMode} resolutionMode={selectedMode} reportedRial={r.reportedRial} receiptId={r.id} trackingCode={r.trackingCode || trackingCodes[r.id] || ''} note={notes[r.id] || ''} busy={busy} onBusy={setBusy} onSaved={text => { setMessage(text); reload() }} />}
            <div className={s.actions}>{!walletMode && <button type="button" className={s.button} disabled={busy} onClick={() => void review(r.id, "approve")}>{alreadyPaid ? "ثبت بررسی رسید" : "تأیید وصول وجه"}</button>}<button type="button" className={s.secondary} disabled={busy || alreadyPaid || (notes[r.id] || "").trim().length < 3} onClick={() => void review(r.id, "reject")}>رد رسید با دلیل</button></div>
          </div>}
        </article>;
      })}
      {filter !== "STATEMENT" && <p className={s.muted}>حداکثر ۱۰۰ رسید اخیر در این نما نمایش داده می‌شود</p>}
      {filter !== "STATEMENT" && queuePage && queuePage.pages > 1 && <nav className={styles.pagination} aria-label="صفحه‌بندی رسیدها">
        <button type="button" className={s.secondary} disabled={busy || queuePage.page <= 1} onClick={() => goTo(queuePage.page - 1)}>صفحه قبل</button>
        <span>صفحه {queuePage.page.toLocaleString("fa-IR")} از {queuePage.pages.toLocaleString("fa-IR")}</span>
        <button type="button" className={s.secondary} disabled={busy || queuePage.page >= queuePage.pages} onClick={() => goTo(queuePage.page + 1)}>صفحه بعد</button>
      </nav>}
    </>}
  </section>;
}
