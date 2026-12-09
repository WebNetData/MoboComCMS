'use client';

import { useEffect, useRef, useState } from 'react';
import type { PlatformPurchaseCheck } from '@/modules/repository/domain/platform-purchases';
import { parsePurchaseCheck } from '@/modules/repository/domain/platform-purchases';
import { minorToDecimal } from '@/shared/money';
import { latinDigits } from '@/shared/text/digits';
import PurchaseFacts from './PurchaseFacts';
import styles from './purchases.module.css';

type CheckResult = PlatformPurchaseCheck | null;

function errorText(status: number, body: unknown) {
  if (status === 403) return 'دسترسی پیگیری رسیدها را ندارید.';
  if (status === 404) return 'ماژول مخزن در دسترس نیست.';
  if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') return body.error.slice(0, 300);
  return `پیگیری درخواست با خطای ${status} روبه‌رو شد.`;
}

function walletAmount(amountMinor: string, currency: string) {
  if (currency === 'IRT') return <><bdi dir="ltr">{BigInt(amountMinor).toLocaleString('fa-IR')}</bdi> تومان</>;
  if (currency === 'IRR') return <><bdi dir="ltr">{BigInt(amountMinor).toLocaleString('fa-IR')}</bdi> ریال</>;
  return <><bdi dir="ltr">{minorToDecimal(BigInt(amountMinor), currency)}</bdi> <bdi dir="ltr">{currency}</bdi></>;
}

export default function PurchaseCheck() {
  const [userId, setUserId] = useState('');
  const [requestId, setRequestId] = useState('');
  const [result, setResult] = useState<CheckResult>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);

  useEffect(() => () => controllerRef.current?.abort(), []);

  function edit(setter: (value: string) => void, value: string) {
    setter(value);
    setResult(null);
    setError(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busyRef.current) return;
    try {parsePurchaseCheck({userId,requestId});} catch {setResult(null);setError('شناسهٔ کاربر و شناسهٔ درخواست را معتبر وارد کنید.');return;}
    busyRef.current = true;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const submittedUserId = userId;
    const submittedRequestId = requestId;
    const params = new URLSearchParams({ view: 'platform-purchase-check', userId: submittedUserId, requestId: submittedRequestId });
    setLoading(true); setResult(null); setError(null);
    try {
      const response = await fetch(`/api/admin/repository?${params.toString()}`, { method: 'GET', cache: 'no-store', signal: controller.signal });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorText(response.status, body));
      if (!controller.signal.aborted) setResult(body as PlatformPurchaseCheck);
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'پیگیری درخواست ناموفق بود.');
    } finally {
      busyRef.current=false;if (!controller.signal.aborted) setLoading(false);
    }
  }

  return <section className="sa-card" aria-labelledby="purchase-check-title" aria-busy={loading}>
    <div className="sa-card-head"><h2 id="purchase-check-title">پیگیری رسید</h2></div>
    <form className="ad-fields" onSubmit={submit}>
      <label className="sa-field">شناسهٔ کاربر برای پیگیری<input className="input" dir="ltr" inputMode="numeric" maxLength={10} value={userId} disabled={loading} onChange={(event) => edit(setUserId, latinDigits(event.target.value))} /></label>
      <label className="sa-field">شناسهٔ درخواست برای پیگیری<input className="input" dir="ltr" maxLength={64} value={requestId} disabled={loading} onChange={(event) => edit(setRequestId, event.target.value)} /></label>
      <button className="btn btn-primary" type="submit" disabled={loading}>{loading ? 'در حال پیگیری…' : 'پیگیری درخواست'}</button>
    </form>
    {loading && <p className="sa-hint" role="status">در حال پیگیری درخواست…</p>}
    {!loading && error && <p className="sa-state is-bad" role="alert">{error}</p>}
    {!loading && result?.outcome === 'RECORDED' && <div className={styles.checkResult}><h3>رسید ثبت شده است</h3><PurchaseFacts row={result.receipt} /></div>}
    {!loading && result?.outcome === 'LEDGER_ONLY' && <div className={styles.checkResult}><h3>تراکنش بدون رسید اشتراک</h3><dl className={styles.facts}><div><dt>شناسه</dt><dd><bdi dir="ltr" className={styles.longValue}>{result.wallet.id}</bdi></dd></div><div><dt>وضعیت</dt><dd>{result.wallet.status}</dd></div><div><dt>نوع</dt><dd>{result.wallet.type}</dd></div><div><dt>واحد پول</dt><dd><bdi dir="ltr">{result.wallet.currency}</bdi></dd></div><div><dt>مبلغ</dt><dd>{walletAmount(result.wallet.amountMinor, result.wallet.currency)}</dd></div></dl><p className="sa-state is-bad">پیش از هر اقدام، تراکنش و سوابق را بررسی کنید؛ برداشت، صدور یا بازپرداخت خودکار انجام نمی‌شود.</p></div>}
    {!loading && result?.outcome === 'NOT_FOUND' && <p className="sa-hint">تا این لحظه سابقهٔ ثبت‌شده‌ای دیده نمی‌شود؛ ممکن است درخواست هنوز در حال پردازش باشد. این نتیجه مجوز برداشت دوباره نیست.</p>}
  </section>;
}
