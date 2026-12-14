"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import JalaliDateInput from "@/components/date/JalaliDateInput";
import type { PaySettlementCenter } from "@/modules/billing/domain/pay-settlement-center";
import { newIdempotencyKey } from "@/shared/security/idempotency";
import type {
  PayOverview,
  PaySettlementView,
  PayQuoteView,
  PayRailId,
} from "@/modules/billing/domain/pay";
import { api, json, money, date } from "../client";
import { Field } from "../shared";
import { ListControls, Pager, SettlementTable } from "./tables";
import s from "../Pay.module.css";
import Icon from "@/components/site/Icon";
import w from "./Withdrawal.module.css";
import SavedDestinations from "./saved-destinations";
import SettlementCalendar from "./settlement-calendar";
type Page<T> = { items: T[]; page: number; pages: number; total: number };
function localInput(d: Date) { const n = (v: number) => String(v).padStart(2, '0'); return `${d.getFullYear()}-${n(d.getMonth()+1)}-${n(d.getDate())}T${n(d.getHours())}:${n(d.getMinutes())}` }
function scheduleUtc(value: string, maxDays: number, now: number | null): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, y, m, day, h, min] = match;
  const d = new Date(Number(y), Number(m)-1, Number(day), Number(h), Number(min));
  if (now === null || localInput(d) !== value || d.getTime() <= now || d.getTime() > now + maxDays * 86400000) return null;
  return d.toISOString();
}
export default function Settlements({
  revision,
  data,
  active,
  busy,
  action,
  amount,
  setAmount,
  query,
  status,
  page,
  setQuery,
  setStatus,
  setPage,
  error,
  settlementKey,
  rail,
  setRail,
  destination,
  setDestination,
  quote,
  setQuote,
  settlements,
  setSettlements,
}: {
  revision: number;
  data: PayOverview;
  active: boolean;
  busy: boolean;
  action: (fn: () => Promise<unknown>) => Promise<void>;
  amount: string;
  setAmount: (x: string) => void;
  query: string;
  status: string;
  page: number;
  setQuery: (x: string) => void;
  setStatus: (x: string) => void;
  setPage: (x: number) => void;
  error: string;
  settlementKey: { current: string };
  rail: PayRailId;
  setRail: (x: PayRailId) => void;
  destination: string;
  setDestination: (x: string) => void;
  quote: PayQuoteView | null;
  setQuote: (x: PayQuoteView | null) => void;
  settlements: Page<PaySettlementView> | null;
  setSettlements: (x: Page<PaySettlementView> | null) => void;
}) {
  const [sourceCurrency, setSourceCurrency] = useState<"IRR" | "USDT">("IRR");
  const [success, setSuccess] = useState(false);
  const [ackNetwork, setAckNetwork] = useState(false);
  const [center, setCenter] = useState<PaySettlementCenter | null>(null);
  const [centerError, setCenterError] = useState("");
  const [profileId, setProfileId] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [clock, setClock] = useState<number | null>(null);
  const centerRequest = useRef<AbortController | null>(null);
  const loadCenter = useCallback(async () => {
    centerRequest.current?.abort();
    const request = new AbortController();
    centerRequest.current = request;
    try {
      const next = await api<PaySettlementCenter>("/api/pay/settlement-center", { signal: request.signal, cache: "no-store" });
      if (!request.signal.aborted) { setCenter(next); setCenterError(""); }
    } catch (error) {
      if (!request.signal.aborted) setCenterError(error instanceof Error ? error.message : "دریافت مرکز تسویه ناموفق بود");
    }
  }, []);
  useEffect(() => {
    void loadCenter();
    return () => centerRequest.current?.abort();
  }, [loadCenter, revision]);
  useEffect(() => { setClock(Date.now()); const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer) }, []);
  const available = center?.balances.find(balance => balance.currency === sourceCurrency)?.availableAmount;
  const routeEnabled = data.rails.some(route => route.enabled && route.id === rail);
  const profile = center?.destinations.find(x => x.id === profileId && x.active && x.railId === rail);
  const maxDays = Math.min(center?.maxScheduleDays ?? 30, 30);
  const scheduledUtc = scheduledFor ? scheduleUtc(scheduledFor, maxDays, clock) : null;
  const now = clock === null ? null : new Date(clock);
  const expired = !quote || clock === null || !(Date.parse(quote.expiresAt) > clock);
  const needsNetworkAck = quote?.railId === "USDT_BSC" || quote?.railId === "USDT_ETHEREUM";
  return (
    <>
      {centerError && <p role="alert">{centerError}</p>}
      {success && <p role="status" className={w.success}>درخواست تسویه ثبت شد. نتیجه را در سوابق برداشت پیگیری کنید.</p>}
      {!data.rails.some(route => route.enabled) && <p role="status" className={s.notice}>در حال حاضر هیچ مسیر تسویه‌ای فعال نیست.</p>}
      <div className={w.workspace}>
        <aside className={w.accounts} aria-label="وضعیت کیف پول‌ها">
          {!center && !centerError && <p role="status">در حال دریافت مرکز تسویه…</p>}
          {center?.balances.map(b => <section className={w.account} data-selected={sourceCurrency === b.currency} key={b.currency}>
            <h2><Icon name="wallet" size={19} />موجودی قابل استفاده <bdi>{b.currency}</bdi></h2>
            <strong><bdi>{b.currency === "IRR" ? money(b.availableAmount) : b.availableAmount + " USDT"}</bdi></strong>
            <div>رزرو شده <bdi>{b.currency === "IRR" ? money(b.reservedAmount) : b.reservedAmount + " USDT"}</bdi></div>
            {b.currency !== "IRR" && <><div>معادل ریالی <bdi>{b.equivalentRial != null ? money(b.equivalentRial) : "در دسترس نیست"}</bdi></div>
            <small>نرخ {b.rateStatus === "CURRENT" ? "به‌روز" : b.rateStatus === "STALE" ? "قدیمی" : "ناموجود"}{b.rateAt && " · " + date(b.rateAt)}</small></>}
          </section>)}
          {center && <p>{center.approvalThresholdRial === "0" ? "تأیید دوم برای درخواست‌های جدید غیرفعال است" : <>آستانهٔ تأیید دوم درخواست‌های جدید <bdi>{money(center.approvalThresholdRial)}</bdi></>}</p>}
        </aside>
      <form
        className={w.form}
        onChange={() => setSuccess(false)}
        onSubmit={(e) => {
          e.preventDefault();
          if (!active || busy || !routeEnabled || !amount.trim() || (scheduledFor && !scheduledUtc)) return;
          setSuccess(false);
          setAckNetwork(false);
          setQuote(null);
          void action(async () => {
            setQuote(
              await api<PayQuoteView>(
                "/api/pay/quotes",
                json("POST", sourceCurrency === "IRR" ? { amountRial: amount, railId: rail, sourceCurrency } : { amount, railId: rail, sourceCurrency }),
              ),
            );
            settlementKey.current = "";
          });
        }}
      >
        <h2><Icon name="bank" size={22} />برداشت وجه</h2>
        <fieldset disabled={busy || !active}>
          <legend>۱. انتخاب کیف پول و مبلغ</legend>
          <div className={w.fields}>
          <Field label="کیف پول مبدأ"><select value={sourceCurrency} onChange={e => { setSourceCurrency(e.target.value as "IRR" | "USDT"); setAmount(""); setProfileId(""); setDestination(""); setQuote(null); setAckNetwork(false); settlementKey.current = "" }}><option value="IRR">ریال</option><option value="USDT">USDT داخلی</option></select></Field>
          <Field label={sourceCurrency === "IRR" ? "مبلغ به ریال" : "مبلغ USDT"}>
            <input
              inputMode={sourceCurrency === "IRR" ? "numeric" : "decimal"}
              dir="ltr"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setQuote(null);
                setAckNetwork(false);
                settlementKey.current = "";
              }}
            />
          </Field>
          </div>
          {available && <button type="button" className={w.max} disabled={!/[1-9]/.test(available) || !!centerError} onClick={() => {
            setSuccess(false); setAmount(available); setQuote(null); setAckNetwork(false); settlementKey.current = "";
          }}>کل موجودی قابل استفاده · <bdi>{sourceCurrency === "IRR" ? money(available) : available + " USDT"}</bdi></button>}
        </fieldset>
        <fieldset disabled={busy || !active}>
          <legend>۲. مسیر و مقصد انتقال</legend>
          <div className={w.fields}>
          <Field label="مسیر تسویه">
            <select
              value={routeEnabled ? rail : ""}
              onChange={(e) => {
                setRail(e.target.value as PayRailId);
                setProfileId("");
                setDestination("");
                setQuote(null);
                setAckNetwork(false);
                settlementKey.current = "";
              }}
            >
              {!routeEnabled && <option disabled value="">مسیر فعال را انتخاب کنید</option>}
              {data.rails
                .filter((r) => r.enabled)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id === "USDT_BSC" ? "USDT · BSC/BEP20 · پیشنهادی" : `${r.asset} · ${r.network}`}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="مقصد ذخیره‌شده"><select value={profileId} onChange={e => { const p = center?.destinations.find(x => x.id === e.target.value && x.active && x.railId === rail); setProfileId(e.target.value); setDestination(p?.destination || ""); setQuote(null); setAckNetwork(false); settlementKey.current = "" }}><option value="">ورود دستی مقصد</option>{center?.destinations.filter(x => x.active && x.railId === rail).map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Field>
          </div>
          <Field label="مقصد">
            <input
              dir="ltr"
              value={destination}
              readOnly={!!profile}
              onChange={(e) => {
                setDestination(e.target.value);
                setQuote(null);
                setAckNetwork(false);
                settlementKey.current = "";
              }}
            />
          </Field>
        </fieldset>
        <fieldset disabled={busy || !active}>
          <legend>۳. زمان برداشت</legend>
          <Field label="زمان تسویه به وقت محلی دستگاه (اختیاری)"><JalaliDateInput withTime disabled={busy || !active} min={now ? localInput(now) : undefined} max={now ? localInput(new Date(now.getTime() + maxDays * 86400000)) : undefined} value={scheduledFor} onChange={value => { setScheduledFor(value); setQuote(null); setAckNetwork(false); settlementKey.current = "" }} invalid={!!scheduledFor && !scheduledUtc} aria-describedby="settlement-schedule-help" /></Field>
          <p id="settlement-schedule-help">خالی بگذارید تا درخواست بلافاصله برای بررسی ارسال شود. زمان انتخابی به UTC تبدیل می‌شود و حداکثر {maxDays.toLocaleString("fa-IR")} روز آینده است.</p>
          {scheduledFor && <p role="status">{scheduledUtc ? "مبلغ با ثبت نهایی رزرو می‌شود. بررسی و پرداخت پس از سررسید انجام می‌شود." : "زمانی معتبر در بازهٔ آینده انتخاب کنید."}</p>}
        </fieldset>
        <div className={w.submit}>
          <button className={s.button} disabled={busy || !active || !amount.trim() || !routeEnabled || (!!scheduledFor && !scheduledUtc)} type="submit">
            {quote ? "به‌روزرسانی نرخ" : "دریافت نرخ و کارمزد"}
          </button>
          <small>پس از تأیید شما و بررسی مدیریت، انتقال انجام می‌شود.</small>
        </div>
        {quote && (
          <div className={w.review}>
            <h3 role="status">بررسی پیش از ثبت</h3>
            <dl>
              <div><dt>مبلغ</dt><dd>{money(quote.amountRial)}</dd></div>
              <div><dt>کارمزد تسویه</dt><dd>{money(quote.feeRial)}</dd></div>
              {quote.sourceAmount && <div><dt>برداشت از کیف پول</dt><dd><bdi>{quote.sourceAmount} {quote.sourceCurrency}</bdi></dd></div>}
              {quote.feeAmount && <div><dt>کارمزد در واحد اصلی</dt><dd><bdi>{quote.feeAmount} {quote.feeCurrency}</bdi></dd></div>}
              {quote.railId === "USDT_BSC" && <div><dt>دارایی</dt><dd>Binance-Peg BSC-USD (bridged)</dd></div>}
              <div><dt>نرخ هر واحد {quote.asset}</dt><dd>{money(quote.rateRialPerUnit)}</dd></div>
              <div><dt>شبکه</dt><dd><bdi>{quote.network}</bdi></dd></div>
              <div><dt>مقصد</dt><dd><bdi>{destination || "وارد نشده"}</bdi></dd></div>
              <div><dt>اعتبار تا</dt><dd>{date(quote.expiresAt)}</dd></div>
              <div><dt>مبلغ دریافتی</dt><dd><bdi>{quote.payoutAmount} {quote.asset}</bdi></dd></div>
            </dl>
            {expired && <p role="alert">اعتبار نرخ به پایان رسید. نرخ را به‌روزرسانی کنید.</p>}
            {!routeEnabled || quote.railId !== rail ? <p role="alert">مسیر تسویه تغییر کرده است. دوباره مسیر و نرخ را بررسی کنید.</p> : null}
            {!!profileId && !profile && <p role="alert">مقصد ذخیره‌شده دیگر فعال نیست. مقصد دیگری انتخاب کنید.</p>}
            {!destination.trim() && <p>برای ثبت درخواست، مقصد را وارد کنید و دوباره نرخ بگیرید.</p>}
            {needsNetworkAck && <label className={s.check}><input type="checkbox" checked={ackNetwork} onChange={e => setAckNetwork(e.target.checked)} />تأیید می‌کنم مقصد با شبکهٔ {quote.network} سازگار است.</label>}
            <button
              type="button"
              className={s.button}
              disabled={
                busy ||
                !active ||
                !routeEnabled || quote.railId !== rail ||
                !destination.trim() ||
                (!!profileId && !profile) ||
                (!!scheduledFor && !scheduledUtc) ||
                (needsNetworkAck && !ackNetwork) ||
                expired
              }
              onClick={() =>
                action(async () => {
                  settlementKey.current ||= newIdempotencyKey("settlement");
                  await api(
                    "/api/pay/settlements",
                    json(
                      "POST",
                      { quoteId: quote.id, destination, ...(needsNetworkAck ? { ackNetwork: true } : {}), ...(profile ? { destinationProfileId: profile.id, destinationVersion: profile.version } : {}), ...(scheduledUtc ? { scheduledFor: scheduledUtc } : {}) },
                      settlementKey.current,
                    ),
                  );
                  settlementKey.current = "";
                  setQuote(null);
                  setAmount("");
                  setDestination("");
                  setProfileId("");
                  setScheduledFor("");
                  setAckNetwork(false);
                  setSuccess(true);
                  await loadCenter();
                })
              }
            >
              تأیید و ثبت درخواست
            </button>
          </div>
        )}
      </form>
      </div>
      {center && <SavedDestinations key={rail} {...{center, loadCenter, setCenterError, rail, routeEnabled}} />}
      {center && <SettlementCalendar calendar={center.calendar} refresh={() => void loadCenter()} />}
      <h2 className={w.history}>سوابق برداشت</h2>
      <ListControls
        {...{ query, status, page }}
        setQuery={(x) => {
          setSettlements(null);
          setQuery(x);
        }}
        setStatus={(x) => {
          setSettlements(null);
          setStatus(x);
        }}
        setPage={(x) => {
          setSettlements(null);
          setPage(x);
        }}
        kind="settlements"
      />
      {settlements ? (
        <><SettlementTable items={settlements.items} /></>
      ) : error ? (
        <p>دریافت فهرست ناموفق بود. از به‌روزرسانی استفاده کنید.</p>
      ) : (
        <p role="status">در حال دریافت تسویه‌ها…</p>
      )}
      <Pager page={page} pages={settlements?.pages || 1} setPage={setPage} />
    </>
  );
}
