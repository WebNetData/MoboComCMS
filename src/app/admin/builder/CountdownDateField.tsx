'use client'

import { useState } from 'react'
import { COUNTDOWN_OFFSETS, joinCountdownDate, splitCountdownDate } from '@/modules/site/domain/builder-countdown'

type Props = {
  value: string
  L: (en: string, fa: string) => string
  onChange: (value: string) => void
}

export default function CountdownDateField({ value, L, onChange }: Props) {
  const { local, offset, raw } = splitCountdownDate(value)
  const [pendingOffset, setPendingOffset] = useState<{ value: string; offset: string }>()
  const [failedOffsetValue, setFailedOffsetValue] = useState<string>()
  const selectedOffset = !local && pendingOffset?.value === value ? pendingOffset.offset : offset
  const knownOffset = COUNTDOWN_OFFSETS.some(option => option.value === selectedOffset)
  const fraction = local.split('.')[1]
  // The native input represents milliseconds. Keep any extra stored digits
  // when the editor changes a different part of the date.
  const inputValue = local.replace(/(\.\d{3})\d+$/, '$1')

  function commit(next: string) {
    setPendingOffset(undefined)
    setFailedOffsetValue(undefined)
    onChange(next)
  }

  function changeDate(input: HTMLInputElement) {
    if (!input.validity.valid) return
    if (!input.value) {
      if (local) commit('')
      return
    }
    let nextLocal = input.value
    const nextFraction = nextLocal.split('.')[1]
    if (fraction && Number(`0.${fraction.slice(0, 3)}`) === Number(`0.${nextFraction || '0'}`)) {
      const time = nextLocal.length === 16 ? `${nextLocal}:00` : nextLocal.split('.')[0]
      nextLocal = `${time}.${fraction}`
    }
    const next = joinCountdownDate(nextLocal, selectedOffset)
    if (next) commit(next)
  }

  function changeOffset(nextOffset: string) {
    if (!local) {
      setPendingOffset({ value, offset: nextOffset })
      return
    }
    const next = joinCountdownDate(local, nextOffset)
    if (next) commit(next)
    else setFailedOffsetValue(value)
  }

  return <div className="bld-field bld-datetime-field">
    <span>{L('Date, time and timezone', 'تاریخ، ساعت و منطقهٔ زمانی')}</span>
    {raw && <>
      <small className="muted text-sm">{L('Saved countdown date', 'تاریخ ذخیره‌شدهٔ شمارش معکوس')}</small>
      <bdi className="bld-datetime-legacy" dir="ltr">{raw}</bdi>
      <button type="button" className="btn btn-secondary" onClick={() => commit('')}>{L('Clear saved date', 'پاک کردن تاریخ ذخیره‌شده')}</button>
      <small className="muted text-sm">{L('Choose a new date and time to replace it.', 'برای جایگزینی، تاریخ و ساعت تازه‌ای انتخاب کنید.')}</small>
    </>}
    {fraction && fraction.length > 3 && <>
      <small className="muted text-sm">{L('Saved value with extra fractional digits', 'مقدار ذخیره‌شده با رقم‌های اعشاری بیشتر')}</small>
      <bdi className="bld-datetime-legacy" dir="ltr">{value}</bdi>
    </>}
    <input className="input" type="datetime-local" dir="ltr" value={inputValue}
      min="0001-01-01T00:00" max="9999-12-31T23:59:59.999"
      step={fraction ? '0.001' : local.length > 16 ? '1' : '60'}
      aria-label={L('Countdown date and time', 'تاریخ و ساعت شمارش معکوس')}
      onChange={event => changeDate(event.currentTarget)} />
    <select className="select" dir="ltr" value={selectedOffset}
      aria-label={L('Countdown timezone', 'منطقهٔ زمانی شمارش معکوس')}
      onChange={event => changeOffset(event.currentTarget.value)}>
      {COUNTDOWN_OFFSETS.map(option => <option key={option.value} value={option.value}>{L(option.en, option.fa)}</option>)}
      {!knownOffset && <option value={selectedOffset}>UTC{selectedOffset}</option>}
    </select>
    {failedOffsetValue === value && <small className="muted text-sm" role="status">
      {L('This offset makes the saved date too long. The saved value is unchanged.', 'با این اختلاف زمانی، مقدار تاریخ بیش از حد طولانی است. مقدار ذخیره‌شده تغییری نکرد.')}
    </small>}
    <small className="muted text-sm">{L('Fixed UTC offsets stay the same year-round.', 'اختلاف ثابت با UTC در تمام سال یکسان است.')}</small>
  </div>
}
