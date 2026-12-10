'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  PlatformPurchaseList,
  PlatformPurchaseRow,
} from '@/modules/repository/domain/platform-purchases';
import { parsePurchaseFilters } from '@/modules/repository/domain/platform-purchases';
import { latinDigits } from '@/shared/text/digits';
import { RepoShell, Notice, fa, faDate } from '../shared';
import PurchaseCheck from './PurchaseCheck';
import PurchaseFacts from './PurchaseFacts';
import PurchaseRefund from './PurchaseRefund';
import styles from './purchases.module.css';

type DraftFilters = {
  userId: string;
  licenseId: string;
  requestId: string;
  operation: '' | 'BUY' | 'RENEW';
};

type RequestState = {
  data: PlatformPurchaseList | null;
  error: string | null;
  loading: boolean;
  revision: number;
  url: string;
};

const initialFilters: DraftFilters = {
  userId: '',
  licenseId: '',
  requestId: '',
  operation: '',
};

function boundedJsonError(status: number, body: unknown): string {
  if (status === 403) return 'دسترسی مشاهدهٔ رسیدها را ندارید.';
  if (status === 404) return 'ماژول مخزن در دسترس نیست.';
  if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
    return body.error.slice(0, 300);
  }
  return `دریافت رسیدها با خطای ${status} روبه‌رو شد.`;
}

function asPurchaseList(value: unknown): PlatformPurchaseList | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<PlatformPurchaseList>;
  if (!Array.isArray(candidate.rows) || typeof candidate.total !== 'number' || !Number.isSafeInteger(candidate.total) || candidate.total < 0 || !Number.isSafeInteger(candidate.page) || candidate.pageSize !== 25) return null;
  return candidate as PlatformPurchaseList;
}

function usePurchaseList(filters: DraftFilters, page: number) {
  const [state, setState] = useState<RequestState>({
    data: null,
    error: null,
    loading: true,
    revision: 0,
    url: '',
  });
  const controllerRef = useRef<AbortController | null>(null);
  const revisionRef = useRef(0);

  const query = useMemo(() => {
    try {
    const raw: Record<string, string> = {
      page: latinDigits(String(page)),
    };
    if (filters.userId) raw.userId = filters.userId;
    if (filters.licenseId) raw.licenseId = filters.licenseId;
    if (filters.requestId) raw.requestId = filters.requestId;
    if (filters.operation) raw.operation = filters.operation;
    const parsed = parsePurchaseFilters(raw);
    const params = new URLSearchParams({ view: 'platform-purchases' });
    Object.entries(parsed).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    });
    return `/api/admin/repository?${params.toString()}`;
    } catch { return null; }
  }, [filters, page]);

  const reload = useCallback(() => {
    if (!query) {
      setState((current) => ({ ...current, data: null, error: 'فیلترهای واردشده معتبر نیستند.', loading: false }));
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const revision = ++revisionRef.current;
    setState({ data: null, error: null, loading: true, revision, url: query });
    void fetch(query, { method: 'GET', cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error(boundedJsonError(response.status, body));
        const list = asPurchaseList(body);
        if (!list) throw new Error('پاسخ دریافت رسیدها معتبر نیست.');
        return list;
      })
      .then((data) => {
        if (controller.signal.aborted || revisionRef.current !== revision) return;
        setState({ data, error: null, loading: false, revision, url: query });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || revisionRef.current !== revision) return;
        setState({
          data: null,
          error: error instanceof Error ? error.message : 'دریافت رسیدها ناموفق بود.',
          loading: false,
          revision,
          url: query,
        });
      });
  }, [query]);

  useEffect(() => {
    reload();
    return () => controllerRef.current?.abort();
  }, [reload]);

  if (!query) return {...state,data:null,error:'فیلترهای واردشده معتبر نیستند.',loading:false,reload};
  const current=state.url===query;
  return {...state,data:current?state.data:null,error:current?state.error:null,loading:!current||state.loading,reload};
}

function operationLabel(operation: PlatformPurchaseRow['operation']) {
  return operation === 'RENEW' ? 'تمدید' : 'خرید';
}

export default function PurchasesPage() {
  const [draft, setDraft] = useState<DraftFilters>(initialFilters);
  const [submitted, setSubmitted] = useState<DraftFilters>(initialFilters);
  const [page, setPage] = useState(1);
  const [filterError,setFilterError]=useState('');
  const { data, error, loading, reload } = usePurchaseList(submitted, page);

  function update(key: keyof DraftFilters, value: string) {
    setDraft((current) => ({ ...current, [key]: key==='userId'||key==='licenseId'?latinDigits(value):value }));
  }

  function applyFilters(event: React.FormEvent) {
    event.preventDefault();
    try { parsePurchaseFilters({...draft,page:'1'}); } catch {setFilterError('فیلترهای واردشده معتبر نیستند.');return;}
    setFilterError('');
    setPage(1);
    setSubmitted({ ...draft });
  }

  function clearFilters() {
    setFilterError('');
    setDraft(initialFilters);
    setSubmitted(initialFilters);
    setPage(1);
  }

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.min(10000, Math.ceil(total / 25)));

  return (
    <RepoShell title="رسیدهای اشتراک پایه">
      <p className="sa-hint">سوابق خرید و تمدید از کیف پول و پیگیری درخواست‌های اشتراک.</p>
      <PurchaseCheck />
      <PurchaseRefund onRefund={reload} />

      <section className="sa-card" aria-labelledby="purchase-filters-title">
        <div className="sa-card-head"><h2 id="purchase-filters-title">فیلتر رسیدها</h2></div>
        <form className="ad-fields" onSubmit={applyFilters}>
          <label className="sa-field">شناسهٔ کاربر<input className="input" dir="ltr" inputMode="numeric" maxLength={10} value={draft.userId} onChange={(event) => update('userId', event.target.value)} /></label>
          <label className="sa-field">شناسهٔ لایسنس<input className="input" dir="ltr" inputMode="numeric" maxLength={10} value={draft.licenseId} onChange={(event) => update('licenseId', event.target.value)} /></label>
          <label className="sa-field">شناسهٔ درخواست<input className="input" dir="ltr" maxLength={64} value={draft.requestId} onChange={(event) => update('requestId', event.target.value)} /></label>
          <label className="sa-field">نوع عملیات<select className="input" value={draft.operation} onChange={(event) => update('operation', event.target.value)}><option value="">همه</option><option value="BUY">خرید</option><option value="RENEW">تمدید</option></select></label>
          <div className="sa-row-actions">
            <button className="btn btn-primary" type="submit">اعمال فیلترها</button>
            <button className="btn btn-ghost" type="button" onClick={clearFilters}>پاک کردن فیلترها</button>
          </div>
        </form>
        {filterError && <p role="alert">{filterError}</p>}
      </section>

      <section className="sa-card" aria-labelledby="purchase-list-title" aria-busy={loading}>
        <div className="sa-card-head"><h2 id="purchase-list-title">رسیدها</h2><span className="sa-hint">تعداد: {data ? fa(total) : '—'}</span></div>
        <div className={styles.resultActions}>
          <button className="btn btn-ghost" type="button" onClick={reload} disabled={loading}>دریافت دوبارهٔ رسیدها</button>
        </div>
        {loading && <p className="sa-hint" role="status">در حال دریافت رسیدها…</p>}
        {!loading && error && <Notice tone="error">{error}</Notice>}
        {!loading && !error && data && data.rows.length === 0 && <p className="sa-empty">رسیدی با این فیلترها ثبت نشده است.</p>}
        {!loading && !error && data && data.rows.length > 0 && (
          <div className="sa-table-wrap" tabIndex={0} aria-label="جدول رسیدها">
            <table className={`data sa-table ${styles.table}`}>
              <thead><tr><th scope="col">شماره</th><th scope="col">نوع و مدت</th><th scope="col">مبلغ تومان</th><th scope="col">حساب و لایسنس</th><th scope="col">ثبت و دوره</th><th scope="col">جزئیات</th></tr></thead>
              <tbody>{data.rows.map((row) => <tr key={row.id}>
                <td><bdi dir="ltr" className={styles.longValue}>{row.id}</bdi></td>
                <td>{operationLabel(row.operation)}، {row.months === 12 ? 'سالانه' : 'ماهانه'}</td>
                <td><bdi dir="ltr">{BigInt(row.priceMinor).toLocaleString('fa-IR')}</bdi> تومان</td>
                <td><div>کاربر: <bdi dir="ltr" className={styles.longValue}>{row.userId}</bdi></div><div>لایسنس: <bdi dir="ltr" className={styles.longValue}>{row.licenseId}</bdi></div></td>
                <td><div>{faDate(row.createdAt)}</div><div>{row.operation === 'RENEW' ? 'تمدید تا' : 'دوره تا'}: {faDate(row.entitlementUntil)}</div></td>
                <td><details><summary className="btn btn-ghost btn-sm">نمایش</summary><PurchaseFacts row={row} /></details></td>
              </tr>)}</tbody>
            </table>
          </div>
        )}
        {data && !error && <nav className={styles.pager} aria-label="صفحه‌بندی رسیدها">
          <button className="btn btn-ghost" type="button" disabled={loading || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>قبلی</button>
          <span aria-live="polite">صفحهٔ {fa(page)} از {fa(totalPages)}</span>
          <button className="btn btn-ghost" type="button" disabled={loading || page >= totalPages} onClick={() => setPage((value) => Math.min(10000, value + 1))}>بعدی</button>
        </nav>}
      </section>
    </RepoShell>
  );
}
