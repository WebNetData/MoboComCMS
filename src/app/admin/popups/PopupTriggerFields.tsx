'use client'

import { useId } from 'react'
import { POPUP_CLICK_ANCHOR_PATTERN, type PopupTrigger } from '@/modules/popups/domain/triggers'

const TRIGGERS = [
  { value: 'page', label: 'پس از ورود به صفحه' },
  { value: 'scroll', label: 'پس از پیمایش صفحه' },
  { value: 'exit', label: 'هنگام خروج نشانگر از بالای صفحه' },
  { value: 'click', label: 'پس از کلیک روی لینک یا دکمه' },
] as const

const DELAY = {
  page: 'تأخیر پس از باز شدن صفحه (ثانیه)',
  scroll: 'تأخیر پس از رسیدن به درصد پیمایش (ثانیه)',
  exit: 'تأخیر پس از خروج نشانگر (ثانیه)',
  click: 'تأخیر پس از کلیک (ثانیه)',
}

const DEFAULT_TRIGGER: PopupTrigger = { kind: 'page' }
const SUGGESTED_ANCHOR = '#mc-popup-offer'

type Props = {
  trigger?: PopupTrigger
  delay: number
  invalid: boolean
  onTrigger: (trigger: PopupTrigger) => void
  onDelay: (delay: number) => void
}

export default function PopupTriggerFields({ trigger = DEFAULT_TRIGGER, delay, invalid, onTrigger, onDelay }: Props) {
  const id = useId()
  const switchTrigger = (kind: PopupTrigger['kind']) => {
    if (kind === 'scroll') onTrigger({ kind, percent: 50 })
    else if (kind === 'click') onTrigger({ kind, anchor: '' })
    else onTrigger({ kind })
  }
  const clickInvalid = trigger.kind === 'click' && (invalid || !!trigger.anchor) && !POPUP_CLICK_ANCHOR_PATTERN.test(trigger.anchor.trim())
  const scrollInvalid = trigger.kind === 'scroll' && (invalid || trigger.percent !== 0)
    && (!Number.isInteger(trigger.percent) || trigger.percent < 5 || trigger.percent > 95)

  return <fieldset className="pm-trigger">
    <legend>زمان شروع نمایش</legend>
    <div className="pm-row">
      <label className="sa-field">
        <span>رویداد نمایش</span>
        <select className="select" value={trigger.kind} onChange={(event) => switchTrigger(event.target.value as PopupTrigger['kind'])}>
          {TRIGGERS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="sa-field">
        <span>{DELAY[trigger.kind]}</span>
        <input className="input" type="number" dir="ltr" min={0} max={120} value={delay}
          onChange={(event) => onDelay(Number(event.target.value) || 0)} />
      </label>
    </div>
    {trigger.kind === 'scroll' && <label className="sa-field">
      <span>درصد پیمایش صفحه</span>
      <input className="input" type="number" dir="ltr" min={5} max={95} step={1} value={trigger.percent || ''}
        aria-invalid={scrollInvalid || undefined} aria-describedby={`${id}-scroll`}
        onChange={(event) => onTrigger({ kind: 'scroll', percent: event.target.valueAsNumber || 0 })} />
      <small id={`${id}-scroll`} className={scrollInvalid ? 'error-text' : 'sa-hint'}>یک عدد صحیح از ۵ تا ۹۵ وارد کنید.</small>
    </label>}
    {trigger.kind === 'exit' && <p className="sa-hint">این رویداد فقط برای دستگاه‌هایی با نشانگر ماوس فعال است.</p>}
    {trigger.kind === 'click' && <label className="sa-field">
      <span>نشانی دکمه یا لینک</span>
      <input className="input" type="text" dir="ltr" autoComplete="off" spellCheck={false} maxLength={51}
        value={trigger.anchor} placeholder={SUGGESTED_ANCHOR} aria-invalid={clickInvalid || undefined}
        aria-describedby={`${id}-anchor${clickInvalid ? ` ${id}-anchor-error` : ''}`}
        onChange={(event) => onTrigger({ kind: 'click', anchor: event.target.value })} />
      <small id={`${id}-anchor`} className="sa-hint">
        همین نشانی را در فیلد «نشانی» (URL) دکمه در استودیو بگذارید. برای نمونه <bdi dir="ltr">{SUGGESTED_ANCHOR}</bdi>.
      </small>
      {clickInvalid && <small id={`${id}-anchor-error`} className="error-text">
        بعد از <bdi dir="ltr">#mc-popup-</bdi> با یک حرف کوچک انگلیسی شروع کنید و فقط حروف کوچک، اعداد یا خط تیره به کار ببرید.
      </small>}
    </label>}
  </fieldset>
}
