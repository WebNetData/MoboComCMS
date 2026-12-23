"use client";
import { useEffect, useState, type FormEvent } from "react";
import type {
  PayAdminOverview,
  PaySettings,
} from "@/modules/billing/domain/pay";
import { ErrorNotice, Field } from "../shared";
import s from "../Pay.module.css";
import SmsSources from './sms-sources';
import Link from '@/components/AppLink';
import OperatorGuide from "./operator-guide";
import layout from "../WorkspaceContent.module.css";
import Icon from "@/components/site/Icon";
import d from "./AdminSettings.module.css";
import FeeFields from "./fee-fields";
import { readFeeFields } from "./fee-form-values";
import feeStyle from "./FeeFields.module.css";
import { latinDigits } from "@/shared/text/digits";
import ReceiptRetentionStatus from "./receipt-retention-status";
import ReceivingSetupGuide from "./receiving-setup-guide";
import ReceivingReadiness from "./receiving-readiness";
import FxReadiness from "./fx-readiness";
import { useSearchParams } from "next/navigation";
export default function Settings({
  data,
  settings,
  update,
  action,
  busy,
  settingsSaved,
  error,
}: {
  data: PayAdminOverview;
  settings: PaySettings;
  update: (patch: Partial<PaySettings>) => void;
  action: (url: string, body: unknown) => Promise<void>;
  busy: boolean;
  settingsSaved: boolean;
  error: string;
}) {
  const [feeError, setFeeError] = useState("");
  const search = useSearchParams();
  const selectedAccounts = new Set(settings.bankAccountIds);
  useEffect(() => {
    function reveal() {
      const id = location.hash.slice(1)
      if (!id.startsWith('pay-') && id !== 'sms-forwarder-guide-title') return
      const target = document.getElementById(id)
      let group = target?.closest('details')
      while (group) {
        group.open = true
        group = group.parentElement?.closest('details')
      }
      target?.scrollIntoView()
    }
    reveal()
    window.addEventListener('hashchange', reveal)
    return () => window.removeEventListener('hashchange', reveal)
  }, [])
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeeError("");
    const fields = new FormData(event.currentTarget);
    try {
      const fee = readFeeFields(fields, "collection-fee");
      const rails = settings.rails.map(rail => ({
        ...rail, fees: { currency: rail.fees?.currency ?? "IRR", ...readFeeFields(fields, `fee-${rail.id}`) },
      }));
      void action("/api/admin/mobocom-pay/settings", {
        ...settings, rails, feeBps: fee.bps, flatFeeRial: fee.flat, feeCapRial: fee.cap,
        ...(data.permissions.manageReceiptRetention && { receiptRetentionDays: Number(fields.get("receiptRetentionDays")) }),
        settingsRevision: data.settingsRevision,
      });
    } catch (failure) {
      setFeeError(failure instanceof Error ? failure.message : "مقادیر کارمزد را بررسی کنید.");
    }
  }
  return (
    <div className={d.workspace}>
    <section className={`${layout.panel} ${d.index}`} aria-labelledby="pay-settings-index">
      <div className={d.title}><span className={d.icon}><Icon name="sliders" size={19} /></span><div><h2 id="pay-settings-index">تنظیمات مشترک موبوکام‌پی</h2><p>سیاست مبلغ یکتا، کارمزد و تسویه را اینجا مدیریت کنید.</p></div></div>
      <div className={layout.guideIndex}>
        <a className={layout.guideLink} href="#pay-receive-settings">دریافت و کارمزد</a>
        <a className={layout.guideLink} href="#pay-sms-policy">تنظیمات مبلغ یکتا</a>
        <a className={layout.guideLink} href="#pay-receipt-retention">نگهداری رسیدها</a>
        <a className={layout.guideLink} href="#pay-settlement-settings">مسیرهای تسویه</a>
        <a className={layout.guideLink} href="#pay-fx-readiness">نرخ تتر و منبع نرخ</a>
        <Link className={layout.guideLink} href="/admin/mobocom-pay/merchants">کارت مقصد هر پذیرنده</Link>
        {data.permissions.managePlatformGateways && <Link className={layout.guideLink} href="/admin/gateways?view=accounts">حساب‌ها و تأیید خودکار</Link>}
        <a className={layout.guideLink} href="#pay-setup-check">بررسی آمادگی دریافت</a>
        <a className={layout.guideLink} href="#pay-admin-guide">راهنمای مدیریت</a>
      </div>
    </section>
    <details className={d.fold} id="pay-setup-check">
      <summary>راهنمای راه‌اندازی و بررسی آمادگی دریافت</summary>
      <ReceivingSetupGuide current="sms" />
      <ReceivingReadiness />
    </details>
    <section aria-label="تنظیمات دریافت و تسویه">
      <form className={d.workspace} key={data.settingsRevision}
        onInvalidCapture={event => {
          let group = (event.target as Element).closest('details')
          while (group) { group.open = true; group = group.parentElement?.closest('details') ?? null }
        }} onSubmit={save} onChange={() => setFeeError("")}>
      <section id="pay-receive-settings" className={`${s.card} ${d.section}`} aria-labelledby="pay-receive-title">
      <div className={d.title}><span className={d.icon}><Icon name="bank" size={19} /></span><div><h2 id="pay-receive-title">دریافت و کارمزد</h2><p>مهلت فاکتور، سقف مبلغ و کارمزد پیش‌فرض پذیرندگان را تعیین کنید.</p></div></div>
      <div className={d.fields}>
      <label className={`${s.check} ${d.toggle}`}>
        <input
          type="checkbox"
          checked={settings.incomingEnabled}
          onChange={(e) => update({ incomingEnabled: e.target.checked })}
        />{" "}
        فعال بودن دریافت
      </label>
      <Field label="شناسه ارائه‌دهنده بانک">
        <input
          value={settings.providerId}
          onChange={(e) => update({ providerId: e.target.value })}
        />
      </Field>
      </div>
      {!data.permissions.managePlatformGateways && <details className={d.group}>
        <summary>فهرست مشترک حساب‌ها</summary>
      <fieldset>
        <legend>فهرست مشترک حساب‌های مقصد</legend>
        <p className={s.muted}>درگاهی که مقصدش «فهرست مشترک» است از این انتخاب‌ها استفاده می‌کند. حساب ثابتِ خود درگاه این فهرست را جایگزین می‌کند؛ کارت تعیین‌شده برای پایانه هم باید با سیاست درگاه سازگار باشد.</p>
        <p className={s.muted}>برای هر حساب، منبع پیامک جدا لازم است. حساب عمومی در پرداخت پذیرندگان قابل استفاده است؛ دریافت خودکار فاکتور عادی سایت به حساب اختصاصی نیاز دارد. تغییر انتخاب‌ها تا «ذخیره تنظیمات» اعمال نمی‌شود.</p>
        {!data.bankAccounts.length && <p className={s.muted}>برای انتخاب مقصد، ابتدا یک کارت یا حساب بانکی ثبت کنید.</p>}
        <div className={d.accountGrid}>
        {data.bankAccounts.map((a) => (
          <label key={a.id} className={d.account} data-selected={selectedAccounts.has(a.id)}>
            <span><strong>{a.title} · {a.bankName}</strong><small><bdi>{a.cardNumber}</bdi>{!a.active && " · غیرفعال"}{a.collectionUse === "MOBOCOM_PAY" && " · حساب اختصاصی"}</small></span>
            <input
              type="checkbox"
              disabled={!a.active && !selectedAccounts.has(a.id)}
              checked={selectedAccounts.has(a.id)}
              onChange={(event) => {
                if (event.target.checked) {
                  update({ bankAccountIds: [...settings.bankAccountIds, a.id] })
                } else {
                  const bankOpenQuoteLimits = { ...settings.bankOpenQuoteLimits }
                  delete bankOpenQuoteLimits[a.id]
                  update({ bankAccountIds: settings.bankAccountIds.filter(id => id !== a.id), bankOpenQuoteLimits })
                }
              }}
            />
          </label>
        ))}
        </div>
      </fieldset>
      </details>}
      <fieldset className={d.group}>
        <legend>مهلت فاکتورهای موبوکام‌پی</legend>
        <Field label="مهلت پرداخت هر فاکتور (دقیقه)"><input type="number" dir="ltr" min={5} max={120} list="pay-invoice-minutes" value={settings.paymentMinutes} onChange={event => { if (event.target.value) update({ paymentMinutes: Number(event.target.value) }) }} required /></Field>
        <datalist id="pay-invoice-minutes"><option value="30" /><option value="60" /></datalist>
        <p className={s.muted}>از صدور لینک تا پایان فرصت واریز. تغییر مهلت روی فاکتورهای تازه اعمال می‌شود.</p>
      </fieldset>
      <fieldset className={d.group}>
        <legend>کارمزد پیش‌فرض دریافت</legend>
        <p className={s.muted}>کارمزد برابر درصد مبلغ سفارش به‌علاوهٔ مبلغ ثابت است و حداکثر تا سقف تعیین‌شده محاسبه می‌شود.</p>
        <FeeFields name="collection-fee" values={{ bps: settings.feeBps, flat: settings.flatFeeRial, cap: settings.feeCapRial }} />
      </fieldset>
      <div className={d.fields}>
        {(
          [
            ["minPaymentRial", "حداقل پرداخت ریال"],
            ["maxPaymentRial", "حداکثر پرداخت ریال"],
            ["minSettlementRial", "حداقل تسویه ریال"],
          ] as const
        ).map(([key, label]) => (
          <Field key={key} label={label}>
            <input
              dir="ltr"
              inputMode="numeric"
              value={settings[key]}
              onChange={(e) => {
                const v = e.target.value;
                update({ [key]: v });
              }}
            />
          </Field>
        ))}
      </div>
      </section>
 <details id="pay-sms-policy" className={d.fold}>
        <summary>مبلغ یکتا برای کارت‌به‌کارت</summary>
        <section className={`${s.card} ${d.section}`} aria-labelledby="pay-sms-policy-title">
 <div className={d.title}><span className={d.icon}><Icon name="phone" size={19} /></span><div><h2 id="pay-sms-policy-title">تنظیمات مبلغ یکتا</h2><p>فعال‌سازی تأیید پیامکی از صفحهٔ درگاه‌ها انجام می‌شود</p></div></div>
 <label className={s.check}><input type="checkbox" checked={settings.bale.enabled} onChange={(e) => update({ bale: { ...settings.bale, enabled: e.target.checked } })} /> مبلغ یکتا برای کارت‌به‌کارت دستی پذیرندگان</label>
 <p className={s.muted}>درگاه دارای تأیید خودکار، مبلغ یکتا را برای تطبیق حساب مقصد، مبلغ و زمان واریز به‌کار می‌برد. اگر پیامک تطبیق پیدا نکند، رسید برای بررسی دستی قابل ثبت است.</p>
 <label className={s.check}><input type="checkbox" aria-describedby="pay-sms-health-routing-hint" checked={settings.preferHealthySms} onChange={(event) => update({ preferHealthySms: event.target.checked })} /> اولویت با کارت‌های دارای اتصال پیامکی سالم</label>
 <p id="pay-sms-health-routing-hint" className={s.muted}>برای پرداخت جدید با مقصد گردشی، اگر کارت دیگری اتصال تأییدشده داشته باشد، کارت‌هایی که همهٔ منابع پیامکی‌شان از دسترس خارج شده‌اند موقتاً از گردش کنار می‌روند. با دریافت دوبارهٔ پیام سلامت به گردش برمی‌گردند.</p>
 <label className={s.check}><input type="checkbox" aria-describedby="pay-open-quotes-routing-hint" checked={settings.balanceOpenQuotes} onChange={(event) => update({ balanceOpenQuotes: event.target.checked })} /> اولویت با کارت دارای درخواست باز کمتر</label>
 <p id="pay-open-quotes-routing-hint" className={s.muted}>در انتخاب خودکار مقصد تازه، درخواست‌های منتظر واریز که هنوز اعتبار دارند شمرده می‌شوند. اگر چند کارت شمار برابر داشته باشند، به نوبت انتخاب می‌شوند.</p>
 {selectedAccounts.size > 0 && <fieldset aria-describedby="pay-bank-open-quotes-limit-hint">
   <legend>سقف درخواست‌های باز هر کارت</legend>
   <p id="pay-bank-open-quotes-limit-hint" className={s.muted}>این سقف فقط هنگام تخصیص درخواست جدید از فهرست مشترک اعمال می‌شود. برای گردش بدون سقف، فیلد را خالی بگذارید.</p>
   <div className={d.fields}>
     {data.bankAccounts.filter((account) => selectedAccounts.has(account.id)).map((account) => (
       <Field key={account.id} label={`سقف درخواست باز ${account.title} · ${account.bankName} · ${account.cardNumber.slice(-4)}`}>
         <input dir="ltr" inputMode="numeric" value={settings.bankOpenQuoteLimits[account.id] ?? ''} onChange={(event) => {
           const value = latinDigits(event.target.value)
           const limit = Number(value)
           if (value && (!/^[1-9]\d*$/.test(value) || limit > 2147483647)) return
           const bankOpenQuoteLimits = { ...settings.bankOpenQuoteLimits }
           if (value) bankOpenQuoteLimits[account.id] = limit
           else delete bankOpenQuoteLimits[account.id]
           update({ bankOpenQuoteLimits })
         }} />
       </Field>
     ))}
   </div>
 </fieldset>}

 <details className={feeStyle.progressive}>
 <summary>بازهٔ مبلغ تشخیص و تنظیمات سایر فاکتورهای سایت</summary>
 <div className={d.fields}>
 <Field label="حداقل مبلغ تشخیص (ریال)"><input dir="ltr" inputMode="numeric" value={settings.bale.minAdjustmentRial} onChange={(e) => update({ bale: { ...settings.bale, minAdjustmentRial: latinDigits(e.target.value) } })} /></Field>
 <Field label="حداکثر مبلغ افزوده به واریز (ریال)"><input dir="ltr" inputMode="numeric" value={settings.bale.maxAdjustmentRial} onChange={(e) => update({ bale: { ...settings.bale, maxAdjustmentRial: latinDigits(e.target.value) } })} /></Field>
 <Field label="مهلت فاکتورهای خارج از پنل پذیرندگان (دقیقه)"><input dir="ltr" type="number" min={5} max={120} value={settings.bale.minutes} onChange={(e) => { const value = e.target.value; if (/^\d+$/.test(value) && Number.isSafeInteger(Number(value))) update({ bale: { ...settings.bale, minutes: Number(value) } }) }} /></Field>
 </div>
 <p className={s.muted}>حدها باید مضرب ۱۰ ریال باشند. اگر مبلغ فاکتور مضرب ۱۰ نباشد، تا ۹ ریال گردکردن جداگانه در مبلغ نهایی لحاظ می‌شود.</p>
 </details>
 </section>
      </details>
      <details id="pay-receipt-retention" className={d.fold}>
        <summary>نگهداری تصویر رسیدها</summary>
        <section className={`${s.card} ${d.section}`} aria-labelledby="pay-receipt-retention-title">
        <div className={d.title}>
          <span className={d.icon}><Icon name="image" size={19} /></span>
          <div><h2 id="pay-receipt-retention-title">نگهداری تصویر رسیدها</h2><p>مدت نگهداری تصویر رسید پس از پایان بررسی را تعیین کنید.</p></div>
        </div>
        <div className={d.fields}>
          <Field label="مدت نگهداری تصویر رسید (روز)">
            <input name="receiptRetentionDays" type="number" dir="ltr" min={0} max={3650} step={1} required
              defaultValue={settings.receiptRetentionDays} readOnly={!data.permissions.manageReceiptRetention}
              aria-describedby="pay-receipt-retention-help" />
          </Field>
        </div>
        <p id="pay-receipt-retention-help" className={s.muted}>پیش‌فرض ۹۰ روز است. صفر پاکسازی خودکار را خاموش می‌کند. رسیدهای در انتظار بررسی و سابقهٔ مالی حفظ می‌شوند.</p>
        {data.permissions.manageReceiptRetention && <ReceiptRetentionStatus key={data.settingsRevision} revision={data.settingsRevision} />}
      </section>
      </details>
      <details id="pay-settlement-settings" className={d.fold}>
        <summary>تسویه و کارمزد مسیرها</summary>
        <section className={`${s.card} ${d.section}`} aria-labelledby="pay-settlement-settings-title">
      <div className={d.title}><span className={d.icon}><Icon name="wallet" size={19} /></span><div><h2 id="pay-settlement-settings-title">مسیرهای تسویه</h2><p>سیاست تأیید، اعتبار نرخ و کارمزد هر مسیر را مدیریت کنید.</p></div></div>
      <div className={d.fields}>
      <div>
      <Field label="آستانهٔ تأیید دو مدیر (ریال؛ صفر یعنی غیرفعال)"><input dir="ltr" inputMode="numeric" value={settings.settlementApprovalThresholdRial} onChange={e => update({ settlementApprovalThresholdRial: e.target.value })} /></Field>
      <p className={s.muted}>برای درخواست‌های جدید با مبلغ معادل ریالی برابر یا بالاتر از آستانه، تأیید دو مدیر متفاوت لازم است. سیاست هر درخواست هنگام رزرو ثبت می‌شود.</p>
      </div>
      <div>
      <Field label="حداکثر عمر نرخ USDT (دقیقه، ۱۵ تا ۱۴۴۰)"><input dir="ltr" type="number" min={15} max={1440} value={settings.usdtRateMaxAgeMinutes ?? 60} onChange={e => { const raw = e.target.value; const value = Number(raw); if (raw.trim() && Number.isInteger(value)) update({ usdtRateMaxAgeMinutes: value }) }} /></Field>
      <p className={s.muted}>نرخ ریالی از تنظیمات فعلی تأمین می‌شود؛ نرخ ناموجود یا قدیمی مانع دریافت نرخ تسویه است.</p>
      </div>
      </div>
      <div className={d.railGrid}>
      {settings.rails.map((r, index) => (
        <fieldset key={r.id} className={d.group}>
          <legend>
            {r.asset} · {r.network}{r.id === "USDT_BSC" && " · Binance-Peg BSC-USD (bridged)"}
          </legend>
          <label className={s.check}>
            <input
              type="checkbox"
              checked={r.enabled}
              onChange={(e) =>
                update({
                  rails: settings.rails.map((x, i) =>
                    i === index ? { ...x, enabled: e.target.checked } : x,
                  ),
                })
              }
            />{" "}
            فعال
          </label>
          <div className={s.railFields}>
            {(["rialPerUnit"] as const).map((key) => (
              <Field
                key={key}
                label={
                  key === "rialPerUnit" ? "ریال به ازای واحد" : "کارمزد ریال"
                }
              >
                <input
                  dir="ltr"
                  value={r[key]}
                  onChange={(e) =>
                    update({
                      rails: settings.rails.map((x, i) =>
                        i === index ? { ...x, [key]: e.target.value } : x,
                      ),
                    })
                  }
                />
              </Field>
            ))}
            <Field label="واحد کارمزد"><select value={r.fees?.currency ?? "IRR"} onChange={e => update({ rails: settings.rails.map((x, i) => i === index ? { ...x, fees: { ...(x.fees ?? { currency: "IRR", bps: 0, flat: x.feeRial, cap: "0" }), currency: e.target.value as "IRR" | "USDT" } } : x) })}><option value="IRR">ریال</option><option value="USDT">USDT</option></select></Field>
          </div>
          <FeeFields name={`fee-${r.id}`} currency={r.fees?.currency} values={r.fees ?? { bps: 0, flat: r.feeRial, cap: "0" }} />
        </fieldset>
      ))}
      </div>
      </section>
      </details>
      <div className={d.saveBar}>
        <button
          type="submit"
          className={`${s.button} ${layout.primaryAction}`}
          disabled={busy}
        >
          {busy ? "در حال ذخیره…" : "ذخیره تنظیمات"}
        </button>
        {settingsSaved && <p role="status" className={layout.saveState}>تنظیمات دریافت و تسویه ذخیره شد.</p>}
        {!settingsSaved && error && <p className={layout.saveState}>{error}</p>}
        <ErrorNotice error={feeError} />
      </div>
      </form>
    </section>
    <section id="pay-sms-sources" className={d.sourceSection} aria-label="پیکربندی منابع دریافت">
      {data.permissions.managePlatformGateways ? <Link className={layout.guideLink}
        href={'/admin/gateways?' + new URLSearchParams({ view: 'accounts', ...(search.get('bankAccountId') && { bankAccountId: search.get('bankAccountId')! }) })}>
        اتصال، آزمون و تأیید خودکار حساب‌های پلتفرم
      </Link> : <>
      <div className={layout.guideIndex}>
        <a className={layout.guideLink} href="#sms-forwarder-guide-title">راهنمای SMS Forwarder</a>
      </div>
      <SmsSources key={search.get('bankAccountId') ?? 'all'} accountFilter={search.get('bankAccountId')} bankAccounts={data.bankAccounts} savedAccountIds={data.settings.bankAccountIds} />
      </>}
    </section>
    <details className={d.fold}><summary>نرخ تتر و منبع نرخ</summary><FxReadiness key={data.settingsRevision} /></details>
    <details className={d.fold}><summary>راهنمای مدیریت</summary><OperatorGuide /></details>
    </div>
  );
}
