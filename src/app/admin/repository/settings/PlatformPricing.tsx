'use client';

import { useEffect, useRef, useState } from 'react';
import { Notice, send, useJson } from '../shared';
import { latinDigits } from '@/shared/text/digits';
import type {
  PlatformPricing as PlatformPricingValues,
  PlatformPricingView,
} from '@/modules/repository/domain/platform-commerce';

export default function PlatformPricing() {
  const { data, error, reload } = useJson<PlatformPricingView>(
    '/api/admin/repository?view=platform-pricing',
  );
  const [form, setForm] = useState<PlatformPricingValues>({
    enabled: false,
    currency: 'IRT',
    monthlyMinor: '',
    yearlyMinor: '',
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [refreshRequired, setRefreshRequired] = useState(false);
  const initialized = useRef(false);
  const version = useRef('');

  useEffect(() => {
    if (data && !initialized.current) {
      setForm(data.pricing);
      version.current = data.version;
      initialized.current = true;
    }
  }, [data]);

  if (!data && !error) {
    return (
      <section className="sa-card" aria-busy="true">
        <div className="sa-card-head">
          <h2>فروش اشتراک پایه</h2>
        </div>
        <p>در حال دریافت تنظیمات قیمت‌گذاری…</p>
      </section>
    );
  }

  if (error && !data) {
    return (
      <section className="sa-card" aria-live="polite">
        <div className="sa-card-head">
          <h2>فروش اشتراک پایه</h2>
        </div>
        <Notice tone="error">دریافت تنظیمات قیمت‌گذاری ناموفق بود: {String(error)}</Notice>
        <div className="sa-row-actions">
          <button type="button" className="btn btn-primary" onClick={reload}>
            تلاش دوباره
          </button>
        </div>
      </section>
    );
  }

  if (!data) return null;

  const monthlyPreview = /^[1-9][0-9]*$/.test(form.monthlyMinor)
    ? BigInt(form.monthlyMinor).toLocaleString('fa-IR')
    : '—';
  const yearlyPreview = /^[1-9][0-9]*$/.test(form.yearlyMinor)
    ? BigInt(form.yearlyMinor).toLocaleString('fa-IR')
    : '—';

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !event.currentTarget.reportValidity() || !data || data.invalid) return;

    setBusy(true);
    setNotice(null);
    setRefreshRequired(false);

    try {
      const result = await send('/api/admin/repository', 'POST', {
        op: 'platform.pricing',
        pricing: { ...form },
        version: version.current,
      });

      if (!result.ok) {
        setNotice({ tone: 'error', text: result.error });
        setRefreshRequired(true);
        return;
      }

      setNotice({ tone: 'ok', text: 'قیمت و وضعیت فروش با موفقیت ذخیره شد.' });
      initialized.current = false;
      await reload();
    } catch {
      setNotice({tone: 'error', text: 'ذخیره انجام نشد؛ وضعیت را دوباره دریافت کنید.'});
      setRefreshRequired(true);
    } finally {
      setBusy(false);
    }
  }

  function refreshFromServer() {
    initialized.current = false;
    setNotice(null);
    setRefreshRequired(false);
    reload();
  }

  return (
    <section className="sa-card">
      <div className="sa-card-head">
        <h2>فروش اشتراک پایه</h2>
      </div>

      {data.invalid && (
        <Notice tone="error">
          تنظیمات قیمت‌گذاری نامعتبر است؛ پس از اصلاح داده‌های پیکربندی، ذخیره‌سازی دوباره ممکن می‌شود.
        </Notice>
      )}
      {notice && (
        <div aria-live="polite">
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}
      {refreshRequired && (
        <div className="sa-row-actions">
          <button type="button" className="btn btn-primary" onClick={refreshFromServer}>
            دریافت آخرین تنظیمات
          </button>
        </div>
      )}

      <form className="sa-form" onSubmit={handleSubmit}>
        <div className="sa-field">
          <label htmlFor="platform-pricing-monthly">ماهانه (تومان)</label>
          <input
            id="platform-pricing-monthly"
            name="monthlyMinor"
            className="input"
            disabled={busy || data.invalid}
            type="text"
            inputMode="numeric"
            pattern="[1-9][0-9]*"
            maxLength={15}
            required
            value={form.monthlyMinor}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                monthlyMinor: latinDigits(event.target.value).replace(/[^0-9]/g, ''),
              }))
            }
            aria-describedby="platform-pricing-monthly-hint"
          />
          <span id="platform-pricing-monthly-hint" className="sa-hint">
            مبلغ نمایشی: {monthlyPreview} تومان
          </span>
        </div>

        <div className="sa-field">
          <label htmlFor="platform-pricing-yearly">سالانه (تومان)</label>
          <input
            id="platform-pricing-yearly"
            name="yearlyMinor"
            className="input"
            disabled={busy || data.invalid}
            type="text"
            inputMode="numeric"
            pattern="[1-9][0-9]*"
            maxLength={15}
            required
            value={form.yearlyMinor}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                yearlyMinor: latinDigits(event.target.value).replace(/[^0-9]/g, ''),
              }))
            }
            aria-describedby="platform-pricing-yearly-hint"
          />
          <span id="platform-pricing-yearly-hint" className="sa-hint">
            مبلغ نمایشی: {yearlyPreview} تومان
          </span>
        </div>

        <div className="sa-field">
          <label className="sa-check" htmlFor="platform-pricing-enabled">
            <input
              id="platform-pricing-enabled"
              name="enabled"
              type="checkbox"
              disabled={busy || data.invalid}
              checked={form.enabled}
              onChange={(event) =>
                setForm((current) => ({ ...current, enabled: event.target.checked }))
              }
            />
            فعال‌سازی فروش اشتراک پایه
          </label>
          <p className="sa-hint">
            فعال‌سازی، خرید و تمدید دستی اشتراک یک سایت از موجودی کیف پول را مجاز می‌کند؛ تمدید خودکار انجام نمی‌شود.
          </p>
        </div>

        <div className="sa-row-actions">
          <button type="submit" className="btn btn-primary" disabled={busy || data.invalid}>
            {busy ? 'در حال ذخیره…' : 'ذخیرهٔ قیمت و وضعیت فروش'}
          </button>
        </div>
      </form>
    </section>
  );
}
