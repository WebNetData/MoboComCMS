'use client'

import { useState, type FormEvent } from 'react'
import type { BankReplacementPlan } from '@/modules/billing/domain/pay-bank-replacement'
import { api, json } from '../client'
import { ErrorNotice, Field } from '../shared'
import s from '../Pay.module.css'
import styles from './Followup.module.css'

type Choice = { id: number; bankName: string; holderName: string; active: boolean; cardNumber?: string; suffix?: string }
const endpoint = '/api/admin/mobocom-pay/bank-replacement'
const label = (bank: Choice) => [bank.bankName, bank.holderName, bank.suffix || bank.cardNumber?.slice(-4)].filter(Boolean).join(' · ')
const n = (value: number) => value.toLocaleString('fa-IR')

export default function BankReplacement({ sources, active, onSaved }: { sources: Choice[]; active: Choice[]; onSaved: () => void }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [plan, setPlan] = useState<BankReplacementPlan>()
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const proposal = plan?.from === Number(from) && plan.to === Number(to) ? plan : undefined

  function invalidate() { setPlan(undefined); setConfirmed(false); setError(''); setSuccess(false) }

  async function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    invalidate(); setBusy(true)
    try {
      setPlan(await api<BankReplacementPlan>(endpoint + '?' + new URLSearchParams({ from, to }), { cache: 'no-store' }))
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'پیش‌نمایش دریافت نشد') }
    finally { setBusy(false) }
  }

  async function replace() {
    if (!proposal || !confirmed || proposal.blocking.length || busy) return
    setBusy(true); setError('')
    try {
      await api<BankReplacementPlan>(endpoint, json('POST', { from: proposal.from, to: proposal.to, fingerprint: proposal.fingerprint, confirmed: true }))
      invalidate(); setSuccess(true); onSaved()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'جایگزینی انجام نشد')
      setPlan(undefined); setConfirmed(false)
    } finally { setBusy(false) }
  }

  return <section className={styles.panel} aria-labelledby="pay-bank-replacement">
    <h2 id="pay-bank-replacement">جایگزینی حساب در موبوکام پی</h2>
    <p className={styles.text}>پایانه‌ها و درگاه‌های وابسته به حساب قبلی را با یک تأیید به حساب فعال جدید منتقل کنید.</p>
    <form onSubmit={preview} className={s.stack} aria-busy={busy}>
      <div className={s.grid}>
        <Field label="حساب فعلی"><select required disabled={busy} value={from} onChange={event => { setFrom(event.target.value); setTo(''); invalidate() }}>
          <option value="">انتخاب حساب فعلی</option>{sources.map(bank => <option key={bank.id} value={bank.id}>{label(bank)}{!bank.active ? ' · غیرفعال یا بایگانی' : ''}</option>)}
        </select></Field>
        <Field label="حساب جایگزین"><select required disabled={busy || !from} value={to} onChange={event => { setTo(event.target.value); invalidate() }}>
          <option value="">انتخاب حساب جایگزین</option>{active.filter(bank => String(bank.id) !== from).map(bank => <option key={bank.id} value={bank.id}>{label(bank)}</option>)}
        </select></Field>
      </div>
      <div><button type="submit" className={s.secondary} disabled={busy || !from || !to}>پیش‌نمایش جایگزینی</button></div>
    </form>
    <ErrorNotice error={error} />
    {success && <p role="status">حساب جایگزین برای پرداخت‌های جدید اعمال شد.</p>}
    {proposal && <ReplacementImpact plan={proposal} busy={busy} confirmed={confirmed} onConfirm={setConfirmed} onReplace={replace} />}
  </section>
}

function ReplacementImpact({ plan, busy, confirmed, onConfirm, onReplace }: {
  plan: BankReplacementPlan; busy: boolean; confirmed: boolean; onConfirm: (value: boolean) => void; onReplace: () => void
}) {
  return <>
    <dl className={styles.metrics}>
      <div><dt>پایانه‌های وابسته</dt><dd>{n(plan.terminals.length)}</dd></div>
      <div><dt>درگاه‌های وابسته</dt><dd>{n(plan.gateways.length)}</dd></div>
      <div><dt>پرداخت و رسید باز</dt><dd>{n(plan.openPayments)} پرداخت · {n(plan.pendingReceipts)} رسید</dd></div>
      <div><dt>منبع پیامک سازگار</dt><dd>{plan.smsReady ? 'آماده' : 'آماده نیست'}</dd></div>
      <div><dt>فهرست حساب‌های دریافت</dt><dd>{plan.poolChanges ? 'به‌روز می‌شود' : 'بدون تغییر'}</dd></div>
    </dl>
    {plan.terminals.length > 0 && <details><summary>پایانه‌های وابسته</summary><ul className={styles.list}>{plan.terminals.map(item =>
      <li key={item.id}>{item.name} · {item.merchant}{!item.active && ' · غیرفعال'}</li>)}</ul></details>}
    {plan.gateways.length > 0 && <details><summary>درگاه‌های وابسته</summary><ul className={styles.list}>{plan.gateways.map(item => <li key={item.id}>{item.name}</li>)}</ul></details>}
    <ul className={styles.list}>{[...plan.blocking, ...plan.warnings].map(text => <li key={text}>{text}</li>)}</ul>
    {!plan.blocking.length && <>
      <label className={s.check}><input type="checkbox" checked={confirmed} disabled={busy} onChange={event => onConfirm(event.target.checked)} />اثر تغییر را بررسی کرده‌ام.</label>
      <div><button type="button" className={s.button} disabled={!confirmed || busy} onClick={onReplace}>اعمال جایگزینی حساب</button></div>
    </>}
  </>
}
