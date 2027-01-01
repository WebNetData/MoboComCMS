'use client'

import { useId, useState } from 'react'
import { KIT_INTERVAL_LIMIT, STYLE_RANGE_MAX, STYLE_RANGE_MIN, validateKitIntervals, type KitInterval } from '@/modules/site/domain/builder-style-ranges'
import { readWidth } from './preview-width'

type L = (en: string, fa: string) => string
type Props = { value?: KitInterval[]; disabled?: boolean; onChange: (value?: KitInterval[]) => void; L: L }

export default function KitIntervals({ value, disabled, onChange, L }: Props) {
  const [editing, setEditing] = useState<number | undefined>()
  const [name, setName] = useState('')
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')
  const [error, setError] = useState('')
  const errorId = useId()
  const intervals = value ?? []
  const format = (n: number) => n.toLocaleString(L('en-US', 'fa-IR'), { useGrouping: false })
  const begin = (index: number) => {
    const item = intervals[index]
    setEditing(index); setName(item?.name ?? ''); setMin(item ? format(item.min) : ''); setMax(item ? format(item.max) : ''); setError('')
  }
  const clear = () => { setEditing(undefined); setName(''); setMin(''); setMax(''); setError('') }
  const save = () => {
    const next = [...intervals]
    const row = { name: name.trim(), min: readWidth(min), max: readWidth(max) }
    if (editing === undefined) return
    if (editing === -1) next.push(row)
    else next[editing] = row
    const parsed = validateKitIntervals(next)
    if (!parsed) {
      setError(L('Use a unique name and whole widths from 241 to 2559 px.', 'نام یکتا و عرض صحیح بین ۲۴۱ تا ۲۵۵۹ پیکسل وارد کنید.'))
      return
    }
    onChange(parsed); clear()
  }
  return <section data-kit-intervals="" aria-labelledby={errorId + '-title'}>
    <h3 id={errorId + '-title'}>{L('Saved viewport intervals', 'بازه‌های عرض ذخیره‌شده')}</h3>
    <p className="muted">{L('Name up to eight reusable width ranges. A layer copies the numbers when you choose one.', 'تا هشت بازهٔ عرض قابل استفادهٔ مجدد نام‌گذاری کنید. لایه هنگام انتخاب، عددها را کپی می‌کند.')}</p>
    {error && <p role="alert" id={errorId}>{error}</p>}
    {intervals.length > 0 && <ul className="bld-style-range-list" role="list">
      {intervals.map((item, index) => <li key={item.name} data-kit-interval-row="">
        <bdi dir="ltr">{item.name} · {format(item.min)}–{format(item.max)} px</bdi>
        <span className="bld-style-range-actions">
          <button type="button" className="btn btn-ghost btn-sm" disabled={disabled || editing !== undefined} data-kit-interval-edit="" onClick={() => begin(index)}>{L('Edit', 'ویرایش')}</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={disabled || editing !== undefined} data-kit-interval-remove="" onClick={() => {
            const next = intervals.filter((_, current) => current !== index)
            onChange(next.length ? next : undefined)
          }}>{L('Remove', 'حذف')}</button>
        </span>
      </li>)}
    </ul>}
    {editing === undefined && intervals.length < KIT_INTERVAL_LIMIT && <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} data-kit-interval-add="" onClick={() => begin(-1)}>{L('Add interval', 'افزودن بازه')}</button>}
    {editing !== undefined && <div className="bld-style-range-form" data-kit-interval-form="">
      <label className="bld-field"><span>{L('Name', 'نام')}</span><input className="input" dir="auto" value={name} maxLength={32} disabled={disabled} data-kit-interval-name="" aria-describedby={errorId} onChange={event => setName(event.currentTarget.value)} /></label>
      <label className="bld-field"><span>{L('Minimum width', 'کمترین عرض')}</span><input className="input" dir="ltr" inputMode="numeric" value={min} disabled={disabled} data-kit-interval-min="" onChange={event => setMin(event.currentTarget.value)} /></label>
      <label className="bld-field"><span>{L('Maximum width', 'بیشترین عرض')}</span><input className="input" dir="ltr" inputMode="numeric" value={max} disabled={disabled} data-kit-interval-max="" onChange={event => setMax(event.currentTarget.value)} /></label>
      <p className="muted">{L('Whole numbers from 241 to 2559 px are accepted.', 'عدد صحیح از ۲۴۱ تا ۲۵۵۹ پیکسل پذیرفته می‌شود.')}</p>
      <button type="button" className="btn btn-primary btn-sm" disabled={disabled} data-kit-interval-save="" onClick={save}>{L('Save interval', 'ذخیرهٔ بازه')}</button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} data-kit-interval-cancel="" onClick={clear}>{L('Cancel', 'انصراف')}</button>
    </div>}
  </section>
}
