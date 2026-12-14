"use client";
import LedgerDiscrepancies from "./ledger-discrepancies";
import CheckoutFunnel from "./checkout-funnel";
import MerchantPeriod from "./merchant-period";
import ReceivingUsage from "./receiving-usage";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import JalaliDateInput from "@/components/date/JalaliDateInput";
import Icon from "@/components/site/Icon";
import type { PayFinancialReport, PayReportDay } from "@/modules/billing/domain/pay-report";
import type { PayTerminalView } from "@/modules/billing/domain/pay";
import { api, money } from "./client";
import { Badge, ErrorNotice, Field } from "./shared";
import s from "./Pay.module.css";
import layout from "./WorkspaceContent.module.css";
import styles from "./FinancialReport.module.css";
import DailyBank from "./admin/daily-bank";
import DiscrepancyCases, { type DiscrepancySelection } from "./admin/discrepancy-cases";
import { lastDays } from "@/shared/time/day";
import FinancialPeriod from "./admin/financial-period";

const localDate = new Intl.DateTimeFormat("fa-IR", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const showDay = (day: string) => localDate.format(new Date(day + "T12:00:00Z"));
const formatCount = (count: number) => count.toLocaleString("fa-IR");
const columns = [
  ["receivedRial", "وصول وجه"],
  ["platformFeeRial", "کارمزد درگاه"],
  ["bankServiceFeeRial", "هزینهٔ تطبیق بانکی"],
  ["roundingRial", "اختلاف گرد کردن"],
  ["netRial", "خالص قرارداد پذیرنده"],
  ["creditedRial", "اعتبار ریالی"],
  ["creditedUsdt", "اعتبار تتری"],
] as const;
type Result = { key: number; revision: number } & ({ report: PayFinancialReport } | { error: string });

function Breakdown({ report, children }: { report: PayFinancialReport; children: ReactNode }) {
  const [chosen, setChosen] = useState("");
  const maximum = report.days.reduce((max, day) => BigInt(day.receivedRial) > max ? BigInt(day.receivedRial) : max, 0n);
  const selected = report.days.find(day => day.date === chosen) ?? report.days.filter(day => day.paidCount > 0).at(-1) ?? report.days.at(-1);
  const display = (row: Omit<PayReportDay, "date">, field: (typeof columns)[number][0]) =>
    field === "creditedUsdt" ? <bdi dir="ltr">{row.creditedUsdt} USDT</bdi> : <bdi>{money(row[field])}</bdi>;
  return <>
    <section className={`${layout.panel} ${styles.flow}`} aria-labelledby="pay-report-summary">
      <div className={layout.sectionHead}><div><h2 id="pay-report-summary">خلاصهٔ وصول وجه</h2><p>{showDay(report.from)} تا {showDay(report.to)} · {formatCount(report.totals.paidCount)} پرداخت تأییدشده</p></div><Icon name="chart" size={24} /></div>
      <dl className={styles.totals}>
        {columns.map(([field, name]) => <div key={field}><dt>{name}</dt><dd>{display(report.totals, field)}</dd></div>)}
      </dl>
    </section>
    {children}
    <section className={layout.panel} aria-labelledby="pay-report-trend">
      <div className={layout.sectionHead}>
        <div><h2 id="pay-report-trend">روند روزانهٔ وصول</h2><p>تاریخ تأیید پرداخت به وقت تهران</p></div>
        {selected && <Field label="روز گزارش"><select value={selected.date} onChange={event => setChosen(event.target.value)}>{report.days.map(day => <option key={day.date} value={day.date}>{showDay(day.date)}</option>)}</select></Field>}
      </div>
      {selected && <p className={styles.selectedDay} aria-live="polite"><strong>{money(selected.receivedRial)}</strong><span>{showDay(selected.date)} · {formatCount(selected.paidCount)} پرداخت</span></p>}
      {maximum > 0n ? <div className={styles.chart} aria-hidden="true" dir="ltr">
        {report.days.map(day => <meter key={day.date} data-selected={selected?.date === day.date || undefined} min={0} max={10000} value={Number(BigInt(day.receivedRial) * 10000n / maximum)} />)}
      </div> : <p className={styles.empty}>در این بازه وصول تأییدشده‌ای ثبت نشده است.</p>}
    </section>
    <section className={layout.panel} aria-labelledby="pay-report-days">
      <div className={layout.sectionHead}><div><h2 id="pay-report-days">جزئیات روزانه</h2><p>اعتبار کیف پول و هزینه‌ها در ستون‌های جداگانه آمده‌اند.</p></div></div>
      <div className={`${s.tableWrap} ${styles.table}`} role="region" tabIndex={0} aria-label="جدول جزئیات روزانه">
        <table className={s.table}><thead><tr><th scope="col">روز</th><th scope="col">پرداخت</th>{columns.map(([field, name]) => <th scope="col" key={field}>{name}</th>)}</tr></thead>
          <tbody>{report.days.map(row => <tr key={row.date}><th scope="row">{showDay(row.date)}</th><td>{formatCount(row.paidCount)}</td>{columns.map(([field]) => <td key={field}>{display(row, field)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>
  </>;
}

function Closing({ report }: { report: PayFinancialReport }) {
  return <section className={layout.panel} aria-labelledby="pay-period-close">
    <div className={layout.sectionHead}><div><h2 id="pay-period-close">جمع‌بندی دریافت و تسویهٔ بازه</h2>
      <p>ثبت اعتبار پرداخت‌ها منهای تسویه‌های انجام‌شده در همین بازه، بر اساس تاریخ انجام تسویه. اختلاف، تغییر خالص این دو جریان است.</p></div></div>
    <div className={`${s.tableWrap} ${styles.table} ${styles.closingTable}`} role="region" tabIndex={0} aria-label="جدول جمع‌بندی دریافت و تسویه">
      <table className={s.table}>
        <thead><tr><th scope="col">ارز</th><th scope="col">اعتبار ثبت‌شده</th><th scope="col">تسویهٔ انجام‌شده</th><th scope="col">اختلاف بازه</th></tr></thead>
        <tbody>{report.closing.map(row => <tr key={row.currency}>
          <th scope="row"><bdi>{row.currency === "IRR" ? "ریال" : "USDT"}</bdi></th>
          <td><bdi dir="ltr">{row.credited}</bdi></td><td><bdi dir="ltr">{row.paid}</bdi></td><td><strong><bdi dir="ltr">{row.difference}</bdi></strong></td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

export default function FinancialReport({ area, terminals = [], revision = 0 }: { revision?: number; area: "admin" | "merchant"; terminals?: PayTerminalView[] }) {
  const [discrepancy, setDiscrepancy] = useState<DiscrepancySelection | null>(null);
  const endpoint = area === "admin" ? "/api/admin/mobocom-pay/reports" : "/api/pay/reports";
  const [request, setRequest] = useState({ key: 0, from: "", to: "", terminalId: "" });
  const [result, setResult] = useState<Result>();
  const [terminalId, setTerminalId] = useState("");
  const [draft, setDraft] = useState<{ from?: string; to?: string }>({});
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ from: request.from, to: request.to, terminalId: request.terminalId });
    api<PayFinancialReport>(endpoint + "?" + query, { signal: controller.signal })
      .then(report => { if (!controller.signal.aborted) setResult({ revision, key: request.key, report }); })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ revision, key: request.key, error: error instanceof Error ? error.message : "دریافت گزارش ناموفق بود" });
      });
    return () => controller.abort();
  }, [endpoint, request, revision]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setRequest(previous => ({ key: previous.key + 1, from: String(fields.get("from") ?? ""), to: String(fields.get("to") ?? ""), terminalId: String(fields.get("terminalId") ?? "") }));
  }

  function selectPeriod(from: string, to: string, selectedTerminal = "") {
    setTerminalId(selectedTerminal);
    setDraft({ from, to });
    setRequest(previous => ({ key: previous.key + 1, from, to, terminalId: selectedTerminal }));
  }

  const current = result?.key === request.key && result.revision === revision ? result : undefined;
  const lastReport = result && "report" in result ? result.report : undefined;
  const report = current && "report" in current ? current.report : undefined;
  const exportQuery = report ? new URLSearchParams({ from: report.from, to: report.to, format: "csv" }) : undefined;
  if (report?.terminalId) exportQuery?.set("terminalId", report.terminalId);
  const diagnostics = <>
        {exportQuery && <LedgerDiscrepancies key={exportQuery.toString()} endpoint={endpoint} query={exportQuery.toString()} area={area} />}
        {exportQuery && <CheckoutFunnel key={exportQuery.toString()} endpoint={endpoint} query={exportQuery.toString()} />}
  </>;
  const downloads = exportQuery && <div className={styles.exports}>
          <a className={layout.guideLink} href={endpoint + "?" + exportQuery} download><Icon name="download" size={18} /> CSV وصول روزانه</a>
          <a className={layout.guideLink} href={endpoint + "?" + exportQuery + "&section=transactions"} download><Icon name="download" size={18} /> CSV جزئیات تراکنش‌ها (تا ۱۰۰۰ ردیف)</a>
          <a className={layout.guideLink} href={endpoint + "?" + exportQuery + "&section=refunds"} download><Icon name="download" size={18} /> CSV بازگشت وجه ثبت‌شده</a>
          {!report?.terminalId && <>
            <a className={layout.guideLink} href={endpoint + "?" + exportQuery + "&section=closing"} download><Icon name="download" size={18} /> CSV جمع‌بندی بازه</a>
            <a className={layout.guideLink} href={endpoint + "?" + exportQuery + "&section=settlements"} download><Icon name="download" size={18} /> CSV درخواست‌های تسویه</a>
          </>}
        </div>;
  return (
    <div className={area === "merchant" ? `${layout.workspace} ${styles.merchant}` : layout.workspace}>
      <section className={`${layout.panel} ${styles.control}`} aria-labelledby="pay-report-period">
        <div className={layout.sectionHead}><div><h2 id="pay-report-period">بازهٔ گزارش مالی</h2><p>تقویم شمسی · حداکثر ۹۰ روز · بر مبنای ساعت تهران</p></div></div>
        {area === "merchant" && <div className={styles.presets} role="group" aria-label="بازه‌های سریع گزارش">
          {[1, 7, 30, 90].map(count => {
            const days = lastDays(count);
            const from = days[0], to = days[days.length - 1];
            return <button key={count} type="button" aria-pressed={!!report && report.from === from && report.to === to}
              onClick={() => selectPeriod(from, to, terminalId)}>{count === 1 ? "امروز" : formatCount(count) + " روز اخیر"}</button>;
          })}
        </div>}
        <form className={terminals.length ? `${layout.filterForm} ${styles.terminalFilter}` : layout.filterForm} onSubmit={apply}>
          <Field label="از تاریخ">
            <JalaliDateInput aria-label="از تاریخ" name="from" value={draft.from ?? lastReport?.from ?? request.from} onChange={from => setDraft(previous => ({ ...previous, from }))} required />
          </Field>
          <Field label="تا تاریخ">
            <JalaliDateInput aria-label="تا تاریخ" name="to" value={draft.to ?? lastReport?.to ?? request.to} onChange={to => setDraft(previous => ({ ...previous, to }))} required />
          </Field>
          {terminals.length > 0 && <Field label="پایانه">
            <select name="terminalId" aria-label="پایانه" value={terminalId} onChange={event => setTerminalId(event.target.value)}>
              <option value="">همهٔ پایانه‌ها</option>
              {terminals.map(terminal => <option key={terminal.id} value={terminal.id}>{terminal.name}</option>)}
            </select>
          </Field>}
          <div className={s.actions}><button className={`${s.button} ${layout.primaryAction}`} type="submit">اعمال بازه</button></div>
        </form>
        {area === "admin" && <div className={s.actions}>
          <button type="button" className={s.secondary} onClick={() => { const [yesterday] = lastDays(2); selectPeriod(yesterday, yesterday); }}>تطبیق و بستن روز قبل</button>
        </div>}
        {area === "merchant" && report && <p className={styles.scope} role="status">
          گزارش و فایل‌ها برای <strong>{report.terminalId ? terminals.find(t => t.id === report.terminalId)?.name ?? report.terminalId : "همهٔ پایانه‌ها"}</strong> از {showDay(report.from)} تا {showDay(report.to)}
        </p>}
        {area === "merchant" ? exportQuery && <details className={styles.downloads}>
          <summary><Icon name="download" size={17} />دریافت فایل‌های CSV این بازه</summary>
          {downloads}
        </details> : downloads}
      </section>
      {area === "admin" && <DiscrepancyCases selection={discrepancy} select={setDiscrepancy} />}

      {!current && <p className={styles.empty} role="status">در حال دریافت گزارش…</p>}
      {current && "error" in current && <ErrorNotice error={current.error} />}
      {report && <>
        {area === "admin" && diagnostics}
        {report.dailyBank && <DailyBank key={report.dailyBank.day} data={report.dailyBank} onTrack={selection => {
          setDiscrepancy(selection);
          document.getElementById("pay-discrepancy-title")?.focus();
        }} />}
        {area === "admin" && <FinancialPeriod key={report.from + report.to} from={report.from} to={report.to} onSelect={selectPeriod} />}

        <Breakdown key={report.from + report.to + report.terminalId} report={report}>
          {report.terminalId ? <p className={s.notice}>تسویه به کیف پول پذیرنده تعلق دارد. برای دیدن جمع‌بندی تسویه، «همهٔ پایانه‌ها» را انتخاب کنید.</p> : <Closing report={report} />}
        </Breakdown>
        {!report.terminalId && (
          <section className={layout.panel} aria-labelledby="pay-report-settlements">
          <div className={layout.sectionHead}><div><h2 id="pay-report-settlements">درخواست‌های تسویه</h2><p>درخواست‌های ثبت‌شده در همین بازه، با وضعیت فعلی و مبلغ از موجودی مبدأ</p></div><Icon name="bank" size={23} /></div>
          {report.settlements.length > 0 ? <div className={`${s.tableWrap} ${styles.table}`} role="region" tabIndex={0} aria-label="گزارش درخواست‌های تسویه">
            <table className={s.table}><thead><tr><th scope="col">وضعیت</th><th scope="col">تعداد</th><th scope="col">مبلغ مبدأ</th></tr></thead><tbody>
              {report.settlements.map(row => <tr key={row.currency + row.status}><td><Badge value={row.status} /></td><td>{formatCount(row.count)}</td><td><bdi>{row.currency === "IRR" ? money(row.sourceAmount) : row.sourceAmount + " USDT"}</bdi></td></tr>)}
            </tbody></table>
          </div> : <p className={styles.empty}>در این بازه درخواست تسویه‌ای ثبت نشده است.</p>}
          </section>
        )}
        {area === "merchant" && <>
          {!report.terminalId && <MerchantPeriod key={report.from + report.to} from={report.from} to={report.to} selectRange={selectPeriod} />}
          {diagnostics}
        </>}
      </>}
      {area === "merchant" && <ReceivingUsage />}
      {area === "merchant" && <section className={layout.panel} aria-labelledby="pay-report-exports">
        <div className={layout.sectionHead}><div><h2 id="pay-report-exports">خروجی ردیف‌های پرداخت و تسویه</h2><p>این فایل‌ها مستقل از بازهٔ بالا هستند و هر فایل تا ۱۰۰۰ ردیف دارد.</p></div></div>
        <div className={layout.guideIndex}><a className={layout.guideLink} href="/api/pay/payments?format=csv" download>CSV فهرست پرداخت‌ها</a><a className={layout.guideLink} href="/api/pay/settlements?format=csv" download>CSV فهرست تسویه‌ها</a></div>
      </section>}
    </div>
  );
}
