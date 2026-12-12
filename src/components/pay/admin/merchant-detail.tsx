'use client'
import MerchantTerminals from './merchant-terminals'
import Icon from '@/components/site/Icon'
import { useEffect, useRef, useState } from 'react'
import type { MerchantDetail } from '@/modules/billing/domain/pay-merchant-admin'
import { api, json, money, date } from '../client'
import { Badge, ErrorNotice, Field } from '../shared'
import MerchantProfile from './merchant-profile'
import MerchantCredit from './merchant-credit'
import MerchantGatewayAccess from './merchant-gateway-access'
import ReceivingUsage from '../receiving-usage'
import MerchantTerminalKeys from './merchant-terminal-keys'
import s from '../Pay.module.css'
import o from './Merchants.module.css'

export type MerchantAdminAction = (patch: Record<string, unknown>) => Promise<void>
const titles: Record<string,string> = { provision: 'ایجاد پذیرندگی', 'admin-credit-mode': 'تغییر ارز اعتبار پرداخت‌های تازه', 'admin-profile': 'ویرایش مشخصات', 'admin-status': 'تغییر وضعیت پذیرندگی', 'admin-terms': 'تغییر قرارداد کارمزد', 'admin-auto-access': 'تغییر مجوز تأیید خودکار', 'admin-terminal': 'تغییر وضعیت پایانه', 'admin-terminal-account': 'تغییر کارت مقصد پایانه', 'admin-revoke-bot': 'توقف اتصال ربات', 'admin-terminal-add': 'ایجاد پایانه', 'admin-terminal-edit': 'ویرایش پایانه', 'admin-terminal-delete': 'حذف پایانه', status: 'تغییر وضعیت', terms: 'تغییر قرارداد', 'bale-access': 'تغییر مجوز درگاه' }
const areas = {
  cards: 'پایانه‌ها و کارت مقصد', gateways: 'درگاه‌های مجاز', profile: 'مشخصات و کارمزد',
  history: 'مانده و سوابق', keys: 'کلیدهای اتصال',
} as const

function decisionText(data: MerchantDetail, patch: Record<string, unknown>) {
  const name = data.terminals.find(item => item.id === patch.terminalId)?.name
  const card = data.bankAccounts.find(item => item.id === patch.bankAccountId)
  switch (patch.action) {
    case 'terminal-account': return 'کارت مقصد «' + name + '» برای پرداخت‌های جدید به ' +
      (card ? [card.bankName, card.holderName, 'پایان ' + card.cardLast4].join(' · ') : 'انتخاب درگاه') + ' تغییر می‌کند.'
    case 'terminal-add': return 'افزودن پایانهٔ «' + patch.name + '»'
    case 'terminal-edit': return 'ذخیرهٔ تغییرات پایانهٔ «' + patch.name + '»'
    case 'terminal-delete': return 'حذف پایانهٔ «' + name + '» با حفظ سوابق مالی'
    case 'terminal': return (patch.active ? 'فعال‌سازی' : 'توقف') + ' پایانهٔ «' + name + '»'
    case 'revoke-bot': return 'توقف اتصال ربات «' + name + '» و لغو کلید آن'
    case 'profile': return 'ذخیرهٔ مشخصات کسب‌وکار «' + patch.name + '»'
    case 'status': return patch.status === 'ACTIVE' ? 'فعال‌سازی پذیرنده' : 'تعلیق پذیرنده و توقف دسترسی به پنل'
    case 'terms': return patch.inherit ? 'بازگشت به کارمزد پلتفرم' : 'ثبت کارمزد اختصاصی پذیرنده'
    case 'credit-mode': return 'ارز اعتبار پرداخت‌های جدید به ' + patch.creditCurrency + ' تغییر می‌کند.'
    default: return 'ثبت تغییرات پذیرنده'
  }
}

export default function MerchantDetailPanel({ id, onSaved }: { id: string; onSaved: () => void }) {
  const [data, setData] = useState<MerchantDetail | null>(null), [reload, setReload] = useState(0), [error, setError] = useState(''), [feedback, setFeedback] = useState(''), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [note, setNote] = useState('')
  const [area, setArea] = useState<keyof typeof areas>('cards')
  const [pending, setPending] = useState<Record<string, unknown> | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [id])
  useEffect(() => { if (pending) dialog.current?.showModal() }, [pending])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    api<MerchantDetail>('/api/admin/mobocom-pay/merchant-directory?id=' + encodeURIComponent(id), { signal: controller.signal })
      .then(detail => { if (!controller.signal.aborted) setData(detail) })
      .catch(error => {
        if (controller.signal.aborted) return
        setData(null)
        setError(error instanceof Error ? error.message : 'جزئیات دریافت نشد')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [id, reload])
  const refresh = (message: string) => {
    setLoading(true)
    setFeedback(message)
    setReload(n => n + 1)
    onSaved()
  }
  const action: MerchantAdminAction = async patch => {
    if (!data || loading || busy || pending) return
    setNote('')
    setError('')
    setFeedback('')
    setPending(patch)
  }
  function dismiss() {
    dialog.current?.close()
    setPending(null)
    setError('')
  }
  async function submit() {
    if (!data || !pending || busy || note.trim().length < 3) return
    setBusy(true)
    setError('')
    try {
      await api('/api/admin/mobocom-pay/merchant-directory', json('PATCH', {
        ...pending, id, version: data.merchant.version, note: note.trim(),
      }))
      dismiss()
      refresh(pending.action === 'terminal-account' ? 'کارت مقصد پرداخت‌های جدید ذخیره شد.' : 'تغییر ثبت شد.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تغییر ثبت نشد')
    } finally { setBusy(false) }
  }
  const disabled = busy || loading
  return <section className={`${s.card} ${o.detail}`} aria-busy={loading || busy} aria-labelledby="merchant-detail-title">
    <div className={`${s.row} ${o.detailBar}`}><h2 ref={heading} id="merchant-detail-title" tabIndex={-1}>پروندهٔ پذیرندگی</h2><button type="button" className={s.secondary} disabled={busy || loading} onClick={() => setReload(n => n + 1)}>بازخوانی پروندهٔ پذیرنده</button></div>
    {!pending && <ErrorNotice error={error} />}{feedback && <p className={s.notice} role="status">{feedback}</p>}{loading && <p role="status">در حال دریافت پرونده…</p>}
    {data && !loading && <>
      <div className={o.identity}><span className={o.icon}><Icon name="store" size={21} /></span><div><h3>{data.merchant.name}</h3><p><bdi>{data.merchant.phone || 'شمارهٔ موبایل ثبت نشده'}</bdi> · شناسهٔ کاربر {data.merchant.userId.toLocaleString('fa-IR')} · <Badge value={data.merchant.status} /></p><p className={s.muted}>وضعیت حساب اصلی: {data.merchant.userStatus === 'ACTIVE' ? 'فعال' : 'غیرفعال'} · ثبت {date(data.merchant.createdAt)}</p></div></div>
      <nav className={o.areas} aria-label="بخش‌های پروندهٔ پذیرنده">
        {(Object.keys(areas) as (keyof typeof areas)[]).map(key =>
          <button type="button" className={area === key ? s.button : s.secondary} key={key} aria-pressed={area === key}
            onClick={() => { setArea(key); setFeedback('') }}>{areas[key]}</button>)}
      </nav>
      <div hidden={area !== 'cards'}>
        <MerchantTerminals terminals={data.terminals} bankAccounts={data.bankAccounts} disabled={disabled} action={action} />
      </div>
      <div hidden={area !== 'gateways'}>
        <MerchantGatewayAccess merchantId={id} disabled={disabled} onSaved={() => refresh('درگاه‌های مجاز به‌روز شدند.')} />
      </div>
      <div hidden={area !== 'profile'}><div className={s.stack}>
        <MerchantProfile merchant={data.merchant} disabled={disabled} action={action} />
        <MerchantCredit merchant={data.merchant} disabled={disabled} action={action} />
        <div className={o.panel}><h3>وضعیت پذیرندگی</h3><div className={s.actions}>{data.merchant.status !== 'ACTIVE' && <button type="button" className={s.button} disabled={disabled} onClick={() => void action({ action: 'status', status: 'ACTIVE' })}>فعال‌سازی پذیرنده</button>}{data.merchant.status !== 'SUSPENDED' && <button type="button" className={s.secondary} disabled={disabled} onClick={() => void action({ action: 'status', status: 'SUSPENDED' })}>تعلیق پذیرنده</button>}</div></div>
      </div></div>
      {area === 'keys' && <MerchantTerminalKeys key={id} merchantId={id} disabled={disabled} />}
      {area === 'history' && <>
      <dl className={o.facts}><div><dt>پرداخت‌های تأییدشده</dt><dd>{data.stats.payments.toLocaleString('fa-IR')}</dd></div><div><dt>مجموع دریافت تأییدشده</dt><dd>{money(data.stats.paidRial)}</dd></div><div><dt>تسویه‌های باز</dt><dd>{data.stats.pendingSettlements.toLocaleString('fa-IR')}</dd></div></dl>
      <section className={s.stack} aria-label="موجودی‌های پذیرنده"><h3>اعتبار قابل تسویه</h3><dl className={o.facts}>{data.assetBalances?.map(a => <div key={a.currency}><dt>{a.currency === 'IRR' ? 'ریال' : 'USDT داخلی'}</dt><dd><bdi dir="ltr">{a.availableAmount} {a.currency}</bdi></dd><dd className={s.muted}>رزروشده: <bdi>{a.reservedAmount}</bdi></dd></div>)}</dl></section>
      <ReceivingUsage merchantId={id} />
      <section className={`${s.stack} ${o.historyGroup}`}><h3>سابقهٔ مدیریت · ۵۰ رویداد اخیر</h3>{!data.history.length && <p className={s.muted}>رویدادی ثبت نشده است.</p>}<ol className={o.history}>{data.history.map(h => <li key={h.id}><strong>{titles[h.action.replace('mobocom-pay.merchant.', '')] || 'تغییر پذیرندگی'}</strong><p className={s.muted}>{date(h.at)} · مدیر {h.actorId.toLocaleString('fa-IR')}</p>{h.note && <p>{h.note}</p>}</li>)}</ol></section>
      </>}
      {pending && <dialog className={o.confirm} ref={dialog} aria-labelledby="merchant-decision"
        onCancel={event => { event.preventDefault(); if (!busy) dismiss() }}>
        <form className={s.stack} onSubmit={event => { event.preventDefault(); void submit() }}>
          <h3 id="merchant-decision">تأیید تغییر برای {data.merchant.name}</h3>
          <p>{decisionText(data, pending)}</p>
          <Field label="دلیل تغییر برای ثبت در سوابق (حداقل ۳ حرف)">
            <textarea rows={2} value={note} onChange={event => setNote(event.target.value)} minLength={3} maxLength={300} disabled={busy} required />
          </Field>
          <ErrorNotice error={error} />
          <div className={s.actions}>
            <button type="submit" className={s.button} disabled={busy || note.trim().length < 3}>تأیید و ذخیره</button>
            <button type="button" className={s.secondary} disabled={busy} onClick={dismiss}>انصراف</button>
          </div>
        </form>
      </dialog>}
    </>}
  </section>
}
