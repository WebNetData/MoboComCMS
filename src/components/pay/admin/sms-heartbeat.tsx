'use client'
import { useState } from 'react'
import type { TransferSourceHealth } from '@/modules/billing/domain/pay-transfer-operations'
import { api, date, json } from '../client'
import { ErrorNotice, Field } from '../shared'
import s from '../Pay.module.css'
import o from './TransferOperations.module.css'

const labels = {
  UNMONITORED: 'پایش دوره‌ای فعال نیست', AWAITING: 'منتظر اولین پیام سلامت',
  ONLINE: 'ارتباط دوره‌ای برقرار است', STALE: 'پیام سلامت دیر شده است',
}

export default function SmsHeartbeat({ source, onSaved }: { source: TransferSourceHealth; onSaved: () => void }) {
  const connection = source.connection
  const [enabled, setEnabled] = useState(connection.intervalSeconds !== null)
  const [seconds, setSeconds] = useState(String(connection.intervalSeconds ?? 120))
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      await api('/api/admin/mobocom-pay/sms-heartbeat', json('PATCH', {
        sourceId: source.id, sourceVersion: connection.sourceVersion, configVersion: connection.configVersion,
        intervalSeconds: enabled ? Number(seconds) : null,
      }))
      onSaved()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'ذخیرهٔ پایش اتصال انجام نشد') }
    finally { setBusy(false) }
  }
  return <section className={o.smsConnection} aria-label="سلامت ارتباط جمع‌کننده">
    <dl className={o.facts}>
      <div><dt>ارتباط جمع‌کننده</dt><dd>{labels[connection.state]}</dd></div>
      <div><dt>آخرین پیام سلامت</dt><dd>{connection.lastSeenAt ? date(connection.lastSeenAt) : 'ثبت نشده'}</dd></div>
    </dl>
    <p className={s.muted}>پیام سلامت فقط ارتباط جمع‌کننده را نشان می‌دهد؛ دریافت پیام بانکی یا تأیید پرداخت را ثابت نمی‌کند. نبود واریز هم نشانهٔ قطع ارتباط نیست.</p>
    {connection.state === 'STALE' && <p className={s.notice}>بیش از سه دوره از آخرین پیام سلامت گذشته است؛ اتصال شبکه و اجرای جمع‌کننده را بررسی کنید.</p>}
    {connection.canConfigure && <details className={o.smsActivity}>
      <summary>تنظیم پایش دوره‌ای اتصال</summary>
      <p className={s.muted}>فقط برای جمع‌کننده‌ای فعال کنید که ارسال دوره‌ای مستقل دارد. تنظیم معمول SMS Forwarder به‌تنهایی پیام سلامت ارسال نمی‌کند.</p>
      <form className={s.stack} onSubmit={save} aria-busy={busy}>
        <ErrorNotice error={error} />
        <label className={s.check}><input type="checkbox" checked={enabled} disabled={busy} onChange={event => setEnabled(event.target.checked)} />پایش دوره‌ای این منبع فعال باشد</label>
        {enabled && <Field label="فاصلهٔ ارسال پیام سلامت (ثانیه)"><input type="number" min="60" max="3600" step="1" required value={seconds} disabled={busy} onChange={event => setSeconds(event.target.value)} /></Field>}
        <button type="submit" className={s.secondary} disabled={busy}>{busy ? 'در حال ذخیره…' : 'ذخیرهٔ پایش اتصال'}</button>
      </form>
      {connection.intervalSeconds !== null && <div className={o.smsProtocol}>
        <p>با دامنهٔ HTTPS همین سایت، هر {connection.intervalSeconds.toLocaleString('fa-IR')} ثانیه:</p>
        <code dir="ltr">POST /api/payment/mobocom-pay/sms/{source.id}/heartbeat</code>
        <p>سربرگ‌ها: <code dir="ltr">Content-Type: application/json</code> و <code dir="ltr">Authorization: Bearer &lt;source-token&gt;</code></p>
        <pre dir="ltr">{JSON.stringify({ version: 1, sourceVersion: connection.sourceVersion, configVersion: connection.configVersion, sequence: 1, sentAt: 'YYYY-MM-DDTHH:mm:ss.sssZ' }, null, 2)}</pre>
        <p className={s.muted}>زمان UTC تازه و شمارهٔ ترتیبی افزایشی بفرستید. تکرار همان شماره، زمان آخرین ارتباط را تازه نمی‌کند. پس از تغییر نسخهٔ منبع یا تنظیم پایش، نسخه‌های جدید را در جمع‌کننده ثبت کنید.</p>
      </div>}
    </details>}
  </section>
}
