'use client'

import { useId, useRef, useState } from 'react'
import type { BuilderDoc } from '@/modules/site/domain/builder'
import { displayBoundaries, localDisplayTime, readDisplayTime } from './preview-time'
import './preview-time.css'

type Props = {
  doc: BuilderDoc
  value: string
  onChange: (time: string) => void
  L: (en: string, fa: string) => string
}

export default function PreviewTime({ doc, value, onChange, L }: Props) {
  const title = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const boundary = useRef<HTMLSelectElement>(null)
  const [invalid, setInvalid] = useState(false)
  const [times, setTimes] = useState<ReturnType<typeof displayBoundaries>>([])
  const locale = L('en', 'fa-IR')
  const label = (date: Date) => date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'medium' })
  function open() {
    setTimes(displayBoundaries(doc, value ? Date.parse(value) : Date.now()))
    setInvalid(false)
    if (input.current) input.current.value = localDisplayTime(value ? new Date(value) : new Date(Math.floor(Date.now() / 60000) * 60000))
    dialog.current?.showModal()
  }
  function apply(time: string) {
    onChange(time)
    dialog.current?.close()
  }
  function jump(delta: number) {
    const stamp = boundary.current?.value
    if (stamp) apply(new Date(Number(stamp) + delta).toISOString())
  }
  return <>
    <button type="button" className="btn btn-ghost btn-sm" data-preview-time-open="" aria-haspopup="dialog"
      aria-label={value ? L('Preview time', 'زمان پیش‌نمایش') + ' ' + label(new Date(value)) : undefined}
      onClick={open}>
      {value ? <time dateTime={value} dir="auto">{label(new Date(value))}</time> : L('Preview time', 'زمان پیش‌نمایش')}
    </button>
    <dialog ref={dialog} data-preview-time-dialog="" aria-labelledby={title} onClose={() => setTimes([])}>
      <form onSubmit={event => {
        event.preventDefault()
        const time = readDisplayTime(input.current?.value ?? '')
        if (time) apply(time)
        else { setInvalid(true); input.current?.focus() }
      }}>
        <h2 id={title}>{L('Preview display conditions', 'پیش‌نمایش شرط‌های زمانی')}</h2>
        <p>{L('Use this device’s time zone. Only layer visibility changes in preview and comparison. Content, access and publication times stay live.',
          'زمان بر اساس منطقهٔ زمانی این دستگاه است. فقط نمایش لایه‌ها در پیش‌نمایش و مقایسه تغییر می‌کند. محتوا، دسترسی و زمان انتشار به وضعیت واقعی وابسته‌اند.')}</p>
        <label className="bld-field">
          <span>{L('Local date and time', 'تاریخ و ساعت محلی')}</span>
          <input ref={input} className="input" type="datetime-local" step="any" dir="ltr" required data-preview-time-input=""
            aria-invalid={invalid} onChange={() => setInvalid(false)} />
        </label>
        {invalid && <p role="alert">{L('Choose a valid local time.', 'یک زمان محلی معتبر انتخاب کنید.')}</p>}
        <div>
          <button type="submit" className="btn btn-primary btn-sm" data-preview-time-apply="">{L('Preview at this time', 'نمایش در این زمان')}</button>
          {value && <button type="button" className="btn btn-ghost btn-sm" data-preview-time-reset="" onClick={() => apply('')}>
            {L('Return to live time', 'بازگشت به زمان فعلی')}</button>}
        </div>
        {times.length > 0 && <fieldset>
          <legend>{L('Schedule in this design', 'زمان‌بندی همین طرح')}</legend>
          <select ref={boundary} className="select" data-preview-time-boundary="" aria-label={L('Start or end', 'زمان شروع یا پایان')}>
            {times.map(([stamp, counts]) => <option key={stamp} value={stamp}>
              {label(new Date(stamp))} · {[
                counts.starts && L('Starting', 'شروع') + ' ' + counts.starts.toLocaleString(locale),
                counts.ends && L('Ending', 'پایان') + ' ' + counts.ends.toLocaleString(locale),
              ].filter(Boolean).join(L(', ', '، '))}
            </option>)}
          </select>
          <div>
            <button type="button" className="btn btn-ghost btn-sm" data-preview-time-before="" onClick={() => jump(-1)}>{L('Just before', 'لحظهٔ قبل')}</button>
            <button type="button" className="btn btn-ghost btn-sm" data-preview-time-exact="" onClick={() => jump(0)}>{L('At this instant', 'همین لحظه')}</button>
          </div>
        </fieldset>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => dialog.current?.close()}>{L('Cancel', 'انصراف')}</button>
      </form>
    </dialog>
  </>
}
