'use client'

import type { TemplateWindow } from '@/modules/site/domain/template-window'
import styles from './TemplateWindow.module.css'

type Field = keyof TemplateWindow
type Props = { fa: boolean; value?: TemplateWindow }
const options = { dateStyle: 'medium', timeStyle: 'short' } as const
const persian = new Intl.DateTimeFormat('fa-IR', options)
const english = new Intl.DateTimeFormat('en', options)
const formatStamp = (value: string, fa: boolean) => (fa ? persian : english).format(new Date(value))

function localValue(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.valueOf() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function WindowSummary({ value, fa }: Props) {
  if (!value) return null
  return <span className={styles.summary} data-template-window="">
    {value.startsAt && <span>{fa ? 'از' : 'From'} <time dateTime={value.startsAt}>{formatStamp(value.startsAt, fa)}</time></span>}
    {value.endsAt && <span>{fa ? 'تا' : 'Until'} <time dateTime={value.endsAt}>{formatStamp(value.endsAt, fa)}</time></span>}
  </span>
}

export function TemplateWindowFields({ fa, value, invalid, onChange }: Props & {
  invalid: boolean; onChange: (value?: TemplateWindow) => void
}) {
  const set = (key: Field, input: HTMLInputElement) => {
    const next = { ...value }
    if (!input.value) delete next[key]
    else {
      const date = new Date(input.value)
      if (!Number.isFinite(date.valueOf()) || localValue(date.toISOString()) !== input.value.slice(0, 16)) {
        input.value = localValue(value?.[key])
        input.setCustomValidity(fa ? 'زمان محلی معتبر نیست' : 'Invalid local time')
        input.reportValidity()
        return
      }
      next[key] = date.toISOString()
    }
    input.setCustomValidity('')
    onChange(next.startsAt || next.endsAt ? next : undefined)
  }
  return <fieldset className={styles.panel} data-window-fields="">
    <legend>{fa ? 'زمان نمایش قالب' : 'Template display window'}</legend>
    <div className={styles.fields}>
      {(['startsAt', 'endsAt'] as const).map(key => <label key={key}>
        <span>{key === 'startsAt' ? (fa ? 'شروع' : 'Start') : (fa ? 'پایان' : 'End')}</span>
        <input className="input" dir="ltr" type="datetime-local" name={key} min="0001-01-01T00:00" max="9999-12-31T23:59"
          aria-invalid={invalid} aria-describedby={invalid ? 'tb-time-error' : 'tb-time-help'}
          value={localValue(value?.[key])} onChange={event => set(key, event.currentTarget)} />
      </label>)}
    </div>
    <p id="tb-time-help" className={styles.help}>{fa
      ? 'زمان محلی مرورگر است. هر دو زمان اختیاری‌اند. بیرون این بازه، قالب مجاز بعدی یا نمای اصلی نمایش داده می‌شود. پیش‌نویس را باید جداگانه منتشر کنید.'
      : 'Times use your browser zone. Both are optional. Outside this window the next eligible design or native page appears. Drafts still require publication.'}
      {' '}<bdi>{english.resolvedOptions().timeZone}</bdi></p>
    {invalid ? <p role="alert" id="tb-time-error">{fa ? 'پایان باید بعد از شروع باشد.' : 'End must be after start.'}</p>
      : <WindowSummary fa={fa} value={value} />}
    {value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(undefined)}>
      {fa ? 'حذف زمان‌بندی' : 'Clear schedule'}
    </button>}
  </fieldset>
}
