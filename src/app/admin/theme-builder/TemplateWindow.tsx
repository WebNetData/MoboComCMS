'use client'

import type { TemplateWindow } from '@/modules/site/domain/template-window'
import { useState } from 'react'
import { displayWindow, type WeeklyDisplay } from '@/modules/site/domain/builder-weekly'
import WeeklyDisplayFields from '../builder/WeeklyDisplayFields'
import { invalidTemplateWeek, weeklyClock, weeklyDays, weeklyWindows } from '../builder/weekly-display'
import styles from './TemplateWindow.module.css'

type Field = 'startsAt' | 'endsAt'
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

function WeeklySummary({ value, fa }: { value: WeeklyDisplay; fa: boolean }) {
  const selected = new Set(value.days)
  const days = (fa ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6]).filter(day => selected.has(day))
    .map(day => weeklyDays[day][fa ? 1 : 0]).join(fa ? '، ' : ', ')
  const zone = value.timeZone ?? `UTC${value.offset < 0 ? '−' : '+'}${weeklyClock(Math.abs(value.offset))}`
  return <span className={styles.weeklySummary} data-template-weekly-summary>
    <span>{fa ? 'هر هفته' : 'Every week'} · {days}</span>
    {weeklyWindows(value).map(({ from, until }) => <span key={`${from}-${until}`}>
      <bdi dir="ltr">{weeklyClock(from)}–{weeklyClock(until)}</bdi>
      {until === from && (fa ? ' (یک روز کامل)' : ' (full day)')}
      {until < from && (fa ? ' (پایان روز بعد)' : ' (ends next day)')}
    </span>)}
    <bdi dir="ltr">{zone}</bdi>
  </span>
}

export function WindowSummary({ value, fa }: Props) {
  if (!value) return null
  return <span className={styles.summary} data-template-window="">
    {value.startsAt && <span>{fa ? 'از' : 'From'} <time dateTime={value.startsAt}>{formatStamp(value.startsAt, fa)}</time></span>}
    {value.endsAt && <span>{fa ? 'تا' : 'Until'} <time dateTime={value.endsAt}>{formatStamp(value.endsAt, fa)}</time></span>}
    {value.weekly && !invalidTemplateWeek(value.weekly) && <WeeklySummary fa={fa} value={value.weekly} />}
  </span>
}

function RunPreview({ value, fa }: { value: TemplateWindow; fa: boolean }) {
  const [now, setNow] = useState(Date.now)
  const { start, end } = displayWindow(value, now)
  const available = start < end && now < end
  const stamp = (time: number) => {
    const iso = new Date(time).toISOString()
    return <time dateTime={iso}>{formatStamp(iso, fa)}</time>
  }
  return <div data-template-run className={styles.run}>
    <div role="status">
      {available ? <>
        <strong>{start <= now ? (fa ? 'نوبت جاری' : 'Current interval') : (fa ? 'نوبت بعدی' : 'Next interval')}</strong>
        {' · '}<bdi>{english.resolvedOptions().timeZone}</bdi>
        <div>{stamp(start)} {fa ? 'تا' : 'to'} {stamp(end)}</div>
      </> : (fa ? 'در محدودهٔ انتخابی نوبتی باقی نمانده است.' : 'No intervals remain within the selected dates.')}
    </div>
    <button className="btn btn-ghost btn-sm" type="button" onClick={() => setNow(Date.now())}>
      {fa ? 'بررسی دوباره با ساعت فعلی' : 'Check again at current time'}
    </button>
  </div>
}

export function TemplateWindowFields({ fa, value, invalid, invalidWeekly, onChange }: Props & {
  invalid: boolean; invalidWeekly: boolean; onChange: (value?: TemplateWindow) => void
}) {
  const update = (next: TemplateWindow) => onChange(next.startsAt || next.endsAt || next.weekly ? next : undefined)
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
    update(next)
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
    <div className={styles.weekly} data-template-weekly>
      <WeeklyDisplayFields value={value?.weekly} L={(en, persian) => fa ? persian : en}
        onChange={weekly => update({ ...value, weekly })} />
      {invalidWeekly && <p role="alert" data-template-weekly-error>{fa
        ? 'زمان‌بندی هفتگی معتبر نیست. روزها، بازه‌های تکراری و منطقهٔ زمانی را بررسی کنید.'
        : 'Invalid weekly schedule. Check the days, duplicate intervals, and time zone.'}</p>}
    </div>
    {invalid ? <p role="alert" id="tb-time-error">{fa ? 'پایان باید بعد از شروع باشد.' : 'End must be after start.'}</p>
      : <WindowSummary fa={fa} value={value} />}
    {!invalid && !invalidWeekly && value?.weekly && <RunPreview value={value} fa={fa} />}
    {value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(undefined)}>
      {fa ? 'حذف زمان‌بندی' : 'Clear schedule'}
    </button>}
  </fieldset>
}
