import type { WeeklyDisplay, WeeklyWindow } from '@/modules/site/domain/builder-weekly'
import { weeklyClock, weeklyDays, weeklyWindows } from './weekly-display'
import './weekly-display.css'

type Props = {
  value?: WeeklyDisplay
  onChange: (value?: WeeklyDisplay) => void
  L: (en: string, fa: string) => string
}

const offsets = Array.from({ length: 105 }, (_, index) => index * 15 - 720)
const timeZones = ['', 'UTC', 'Asia/Tehran', 'Asia/Tokyo', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles']
const intervalSlots = [
  ['First interval', 'بازهٔ اول'], ['Second interval', 'بازهٔ دوم'],
  ['Third interval', 'بازهٔ سوم'], ['Fourth interval', 'بازهٔ چهارم'],
] as const
const withWindows = (value: WeeklyDisplay, windows: WeeklyWindow[]): WeeklyDisplay => ({
  ...value, from: windows[0].from, until: windows[0].until, ...(windows.length > 1 ? { windows } : { windows: undefined }),
})
const nextWindow = (windows: WeeklyWindow[]) => {
  for (let from = 0; from < 1440; from += 30) {
    const candidate = { from, until: (from + 30) % 1440 }
    if (!windows.some(window => window.from === candidate.from && window.until === candidate.until)) return candidate
  }
  return { from: 0, until: 30 }
}

export default function WeeklyDisplayFields({ value, onChange, L }: Props) {
  const order = L('en', 'fa') === 'fa' ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6]
  const selectedDays = value ? new Set(value.days) : new Set<number>()
  return <div className="bld-weekly" data-weekly-display="">
    <label>
      <input type="checkbox" data-weekly-enable="" checked={!!value} onChange={event => {
        const offset = -new Date().getTimezoneOffset()
        onChange(event.currentTarget.checked
          ? { days: [0, 1, 2, 3, 4, 5, 6], from: 540, until: 1020, offset: offsets.includes(offset) ? offset : 0 }
          : undefined)
      }} />
      {L('Repeat weekly', 'تکرار هفتگی')}
    </label>
    {value && <>
      <fieldset>
        <legend>{L('Start days', 'روزهای شروع')}</legend>
        <div className="bld-weekly-grid">
          {order.map(day => {
            const selected = selectedDays.has(day)
            return <label key={day}>
              <input type="checkbox" data-weekday={day} checked={selected} disabled={selected && value.days.length === 1}
                onChange={() => onChange({ ...value, days: selected
                  ? value.days.filter(item => item !== day) : [...value.days, day].sort((a, b) => a - b) })} />
              {L(weeklyDays[day][0], weeklyDays[day][1])}
            </label>
          })}
        </div>
      </fieldset>
      {weeklyWindows(value).map((window, index) => <fieldset className="bld-weekly-grid" key={intervalSlots[index][0]} data-weekly-window={index}>
        <legend>{L(intervalSlots[index][0], intervalSlots[index][1])}</legend>
        {(['from', 'until'] as const).map(key => <label key={key} className="bld-field">
          <span>{key === 'from' ? L('From', 'از ساعت') : L('Until', 'تا ساعت')}</span>
          <input className="input" type="time" dir="ltr" data-weekly-time={key} value={weeklyClock(window[key])}
            onChange={event => {
              const ms = event.currentTarget.valueAsNumber
              if (!Number.isFinite(ms)) return
              const next = weeklyWindows(value).map((item, itemIndex) => itemIndex === index ? { ...item, [key]: Math.floor(ms / 60000) } : item)
              onChange(withWindows(value, next))
            }} />
        </label>)}
        {weeklyWindows(value).length > 1 && <button type="button" className="btn btn-ghost btn-sm"
          data-weekly-remove={index} onClick={() => onChange(withWindows(value, weeklyWindows(value).filter((_, itemIndex) => itemIndex !== index)))}>
          {L('Remove interval', 'حذف بازه')}</button>}
        {window.until <= window.from && <p role="status">{window.until === window.from
          ? L('Ends at the same local time tomorrow.', 'پایان در همین ساعت از روز بعد است.')
          : L('Ends the next day.', 'پایان در روز بعد است.')}</p>}
      </fieldset>)}
      {weeklyWindows(value).length < intervalSlots.length && <button type="button" className="btn btn-ghost btn-sm" data-weekly-add=""
        onClick={() => onChange(withWindows(value, [...weeklyWindows(value), nextWindow(weeklyWindows(value))]))}>
        {L('Add another interval', 'افزودن بازهٔ دیگر')}</button>}
      <label className="bld-field">
        <span>{L('Fixed UTC offset', 'اختلاف ثابت با ساعت جهانی')}</span>
        <select className="select" dir="ltr" data-weekly-offset="" value={value.offset} disabled={!!value.timeZone}
          onChange={event => onChange({ ...value, offset: Number(event.currentTarget.value) })}>
          {offsets.map(offset => <option key={offset} value={offset}>UTC{offset < 0 ? '−' : '+'}{weeklyClock(Math.abs(offset))}</option>)}
        </select>
      </label>
      <label className="bld-field">
        <span>{L('Time zone with daylight saving', 'منطقهٔ زمانی با تغییر فصل')}</span>
        <select className="select" dir="ltr" data-weekly-time-zone="" value={value.timeZone ?? ''}
          onChange={event => onChange({ ...value, timeZone: event.currentTarget.value || undefined })}>
          <option value="">{L('Use fixed UTC offset', 'استفاده از اختلاف ثابت')}</option>
          {timeZones.filter(Boolean).map(zone => <option key={zone} value={zone}>{zone}</option>)}
          {value.timeZone && !timeZones.includes(value.timeZone) && <option value={value.timeZone}>{value.timeZone}</option>}
        </select>
      </label>
      <p>{L('Named zones apply daylight-saving rules. Fixed offset stays unchanged year round.',
        'منطقهٔ نام‌دار تغییر ساعت فصل را اعمال می‌کند. اختلاف ثابت در تمام سال تغییر نمی‌کند.')}</p>
      <p>{L('Weekly times apply within any start and end dates you set.',
        'ساعت‌های هفتگی در محدودهٔ تاریخ‌های شروع و پایان تعیین‌شده اعمال می‌شوند.')}</p>
    </>}
  </div>
}
