'use client'
import { useCallback, useEffect, useState } from 'react'
import type { PayOverview } from '@/modules/billing/domain/pay'
import type { PayBotIntegrationView } from '@/modules/billing/domain/pay-bot'
import { api, json } from '../client'
import { ErrorNotice, Field } from '../shared'
import Link from '@/components/AppLink'
import RoutingRules from './routing-rules'
import s from '../Pay.module.css'

const profiles = [
  ['UNCONFIGURED', 'هنوز بررسی نکرده‌ام'],
  ['JSON_OK', 'پاسخ JSON با ok برابر true'],
  ['JSON_SUCCESS', 'پاسخ JSON با status برابر success'],
  ['JSON_STATUS_TRUE', 'پاسخ JSON با status برابر true (بولی)'],
  ['HTTP_2XX', 'هر پاسخ HTTP موفق (فقط با قرارداد ربات)'],
] as const

export default function BotIntegration({ data }: { data: PayOverview }) {
  const [items, setItems] = useState<PayBotIntegrationView[]>([]), [gateways, setGateways] = useState<{ ref: string; name: string }[]>([])
  const [selected, setSelected] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [ready, setReady] = useState(false), [revision, setRevision] = useState(0)
  const [token, setToken] = useState(''), [saved, setSaved] = useState(false), [copied, setCopied] = useState(false)
  const [routingBusy, setRoutingBusy] = useState(false), [rulesSaved, setRulesSaved] = useState(false)
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    const controller = new AbortController()
    api<{ items: PayBotIntegrationView[]; gateways: { ref: string; name: string }[] }>('/api/pay/bot-integrations', { signal: controller.signal })
      .then(connections => { if (controller.signal.aborted) return; setItems(connections.items); setGateways(connections.gateways); setReady(true); setError('') })
      .catch(cause => { if (!controller.signal.aborted && cause.name !== 'AbortError') setError(cause.message) })
    return () => controller.abort()
  }, [revision])
  const eligible = data.terminals.filter(item => item.channelType==='BOT'||Boolean(data.merchant?.website)&&(!item.channelType||item.channelType==='WEBSITE'))
  const terminalId = eligible.some(item => item.id === selected) ? selected : eligible[0]?.id || ''
  const current = items.find(item => item.terminalId === terminalId)
  const selectedTerminal=eligible.find(item=>item.id===terminalId)
  const endpoint = current && typeof window !== 'undefined' ? new URL('/api/v1/pay/bot/' + current.id, window.location.origin).toString() : ''
  async function save(form: HTMLFormElement) {
    const values = new FormData(form)
    setBusy(true); setError(''); setSaved(false); setToken(''); setCopied(false)
    try {
      const result = await api<{ integration: PayBotIntegrationView; token?: string }>('/api/pay/bot-integrations', json('POST', {
        terminalId, version: current?.version || 0, callbackUrl: String(values.get('callbackUrl') || ''),
        callbackToken: String(values.get('callbackToken') || ''), ackPolicy: String(values.get('ackPolicy') || ''),
        responseMode: String(values.get('responseMode') || 'URL'), active: values.get('active') === 'on', rotateKey: values.get('rotateKey') === 'on',
        statusRecovery: values.get('statusRecovery') === 'on',
        walletProfile: String(values.get('walletProfile') || 'NONE'),
      }))
      setToken(result.token || ''); setSaved(true); refresh()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'ثبت اتصال انجام نشد') }
    finally { setBusy(false) }
  }
  return <section className={s.integration} aria-label="اتصال درگاه به ربات" aria-busy={busy}>
    <header className={s.integrationHead}><span className={s.eyebrow}>ربات تلگرام کسب‌وکار شما</span><h2>از پرداخت تا تأیید سفارش</h2><p className={s.muted}>ربات متعلق به شماست؛ موبوکام‌پی لینک پرداخت می‌سازد و نتیجه را به پنل همان ربات می‌فرستد.</p></header>
    <ErrorNotice error={error} />
    {!ready && !error && <p role="status">در حال دریافت اتصال‌ها…</p>}
    {error && <button type="button" className={s.secondary} onClick={refresh}>تازه‌کردن اتصال‌ها</button>}
    {!eligible.length ? <p className={s.notice}>ابتدا یک پایانه از نوع «ربات» بسازید. برای پایانهٔ وب‌سایت، دامنهٔ ثبت‌شده هم لازم است.</p> : ready && <>
      <div className={s.connectGrid}>
        <form key={terminalId + ':' + (current?.version || 0)} className={s.card + ' ' + s.stack} onSubmit={event => { event.preventDefault(); void save(event.currentTarget) }}>
          <Field label="۱. پایانهٔ این ربات"><select aria-label="پایانهٔ اتصال ربات" disabled={busy || routingBusy} value={terminalId} onChange={event => { setSelected(event.target.value); setToken(''); setSaved(false); setRulesSaved(false) }}>{eligible.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          <Field label="۲. API پرداخت پنل ربات شما"><input name="callbackUrl" type="url" dir="ltr" required placeholder="https://your-bot-panel.example/api/payment" defaultValue={current?.callbackUrl || (selectedTerminal?.channelType!=='BOT'&&data.merchant?.website?new URL('/api/payment',data.merchant.website).toString():'')} /></Field>
          <Field label={current?.hasCallbackToken ? 'کلید API پرداخت ربات (خالی یعنی حفظ کلید فعلی)' : '۳. کلید API پرداخت ربات'}><input name="callbackToken" type="password" autoComplete="new-password" dir="ltr" required={!current?.hasCallbackToken} maxLength={512} /></Field>
          <p className={s.muted}>این آدرس و کلید متعلق به پنل کسب‌وکار شماست. کلید را از تنظیمات کلیدهای API همان پنل با دسترسی پرداخت بگیرید؛ توکن BotFather لازم نیست.</p>
          <Field label="۴. معیار پاسخ موفق ربات"><select name="ackPolicy" defaultValue={current?.ackPolicy || 'UNCONFIGURED'}>{profiles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
          <p className={s.muted}>قالب پاسخ ربات را بررسی کنید. پاسخ ناشناخته تحویل موفق محسوب نمی‌شود و خودکار تکرار نخواهد شد.</p>
          <p className={s.muted}>اگر پاسخ قطع شد، پیش از تلاش مجدد سفارش را در پنل خودتان بررسی کنید. خطای قطعی قبل از ارسال، با فاصله و حداکثر پنج بار خودکار تلاش می‌شود.</p>
          <label className={s.check}><input name="statusRecovery" type="checkbox" defaultChecked={current?.statusRecovery ?? false} aria-describedby="bot-status-recovery-help" />استعلام وضعیت سفارش‌های جدید</label>
          <p id="bot-status-recovery-help" className={s.muted}>وقتی پنل ربات قرارداد استعلام نسخهٔ ۱ و شناسهٔ تحویل یکتا را پشتیبانی می‌کند، این گزینه را روشن کنید.</p>
          <Field label="شارژ کیف پول برای اختلاف مبلغ"><select name="walletProfile" defaultValue={current?.walletProfile || 'NONE'}><option value="NONE">غیرفعال؛ کم‌واریزی در بررسی بماند</option><option value="MIRZA_WALLET_V1">MirzaPro / Mirzabot با پل کیف پول نسخهٔ ۱</option><option value="CIRO_WALLET_V1">Ciro با پل کیف پول نسخهٔ ۱</option><option value="MIRZA_WALLET_V2">MirzaPro / Mirzabot با پل نسخهٔ ۲؛ کم‌واریزی و اضافه‌واریزی</option><option value="CIRO_WALLET_V2">Ciro با پل نسخهٔ ۲؛ کم‌واریزی و اضافه‌واریزی</option></select></Field>
          <p className={s.muted}>نصب پل سازگار در پنل ربات لازم است. هنگام ذخیره، شارژ یکتا، استعلام نتیجه و جلوگیری از تحویل سرویس بررسی می‌شوند. API عمومی افزایش موجودی به‌تنهایی کافی نیست.</p>
          {current?.walletProfile && current.walletProfile !== 'NONE' && <p role="status">{current.walletReady ? 'پل کیف پول برای تنظیمات ذخیره‌شده بررسی شده است؛ هر کم‌واریزی همچنان به بررسی دستی نیاز دارد.' : 'پل کیف پول آماده نیست؛ تنظیمات را بررسی و دوباره ذخیره کنید.'}</p>}
          <Field label="پاسخ ساخت لینک"><select name="responseMode" defaultValue={current?.responseMode || 'URL'}><option value="URL">یک لینک پرداخت (url)</option><option value="LINKS">فهرست دکمه‌ها (links)</option></select></Field>
          <label className={s.check}><input name="active" type="checkbox" defaultChecked={current?.active || false} />اتصال این ربات فعال باشد</label>
          {current && <label className={s.check}><input name="rotateKey" type="checkbox" />کلید ساخت لینک را تعویض کن؛ کلید قبلی از کار می‌افتد</label>}
          <button type="submit" className={s.button} disabled={busy || routingBusy || data.merchant?.status !== 'ACTIVE'}>{busy ? 'در حال ثبت…' : current ? 'ذخیرهٔ اتصال ربات' : 'ساخت اتصال و کلید'}</button>
        </form>
        <aside className={s.card + ' ' + s.stack}>
          <h3>تنظیم در پنل ربات</h3>
          <p className={s.notice}>در «مالی ← تنظیمات درگاه سفارشی» ربات خودتان، آدرس API و کلید ساخت لینک زیر را وارد کنید. دامنهٔ API پرداخت بالای فرم را در آن قسمت نگذارید.</p>
          <p className={s.muted}>ساخت لینک به فعال بودن API عمومی و دریافت وجه در تنظیمات درگاه نیاز دارد.</p>
          <ol className={s.guideSteps}><li><strong>آدرس API</strong><p>نشانی اتصال همین پایانه را در «تنظیمات درگاه سفارشی» ربات قرار دهید.</p></li><li><strong>توکن API</strong><p>کلید ساخت لینک را یک‌بار کپی کنید. رمز پرداخت ربات را در این فیلد نگذارید.</p></li><li><strong>پرداخت آزمایشی و نتیجه</strong><p>پرداخت موفق و یک درخواست تکراری را با همان order_id بررسی کنید؛ تحویل سرویس با سامانهٔ ربات است.</p></li></ol>
          {endpoint && <><Field label="آدرس API ساخت لینک"><input readOnly dir="ltr" value={endpoint} onFocus={event => event.currentTarget.select()} /></Field><p className={s.muted}>کلید فعلی: <bdi>{current?.keyPrefix}…</bdi> · {current?.active ? 'فعال' : 'غیرفعال'}</p></>}
          {token && <div className={s.oneTimeKey} role="status"><strong>کلید ساخت لینک؛ فقط همین‌بار نمایش داده می‌شود</strong><Field label="توکن API برای تنظیمات ربات"><input readOnly dir="ltr" value={token} onFocus={event => event.currentTarget.select()} /></Field><button type="button" className={s.secondary} onClick={() => void navigator.clipboard.writeText(token).then(() => setCopied(true)).catch(() => setError('کپی خودکار انجام نشد؛ کلید را از فیلد انتخاب و کپی کنید.'))}>{copied ? 'کلید کپی شد' : 'کپی کلید ساخت لینک'}</button></div>}
          {saved && <p role="status">اتصال ثبت شد. تغییر تنظیمات، ارسال‌های در انتظار با نسخهٔ قبلی را برای بررسی نگه می‌دارد.</p>}
          <p className={s.muted}>مبلغ درخواست ربات تومان است؛ صفحهٔ پرداخت، مبلغ و کارمزد نهایی را نمایش می‌دهد. انتخاب روش‌های فعال پرداخت در همان صفحه انجام می‌شود.</p>
<p className={s.muted}>مدیریت موبوکام تأیید پیامکی و کارت مقصد را فعال می‌کند. مسیر پروکسی پنل نیز از مدیریت سرور تعیین می‌شود.</p>
        </aside>
      </div>
      {rulesSaved && <p role="status">قواعد انتخاب روش پرداخت ذخیره شد؛ سفارش‌های قبلی مسیر ثبت‌شدهٔ خود را حفظ می‌کنند.</p>}
      {current && <RoutingRules key={current.id + ':routing:' + current.routingVersion} integration={current} gateways={gateways} locked={busy} onBusyChange={setRoutingBusy} onSaved={() => { setRulesSaved(true); refresh() }} />}
      <p className={s.notice}>برای جست‌وجو، وضعیت صف و بررسی نتیجهٔ سفارش‌ها به <Link href="/pay/merchant/operations">عملیات ربات</Link> بروید.</p>
    </>}
  </section>
}
