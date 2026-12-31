import type { WeeklyDisplay } from '@/modules/site/domain/builder-weekly'
import './weekly-display.css'

type Props = {
  value?: WeeklyDisplay
  onChange: (value?: WeeklyDisplay) => void
  L: (en: string, fa: string) => string
}

const days = [
  ['Sunday', 'یکشنبه'], ['Monday', 'دوشنبه'], ['Tuesday', 'سه‌شنبه'], ['Wednesday', 'چهارشنبه'],
  ['Thursday', 'پنج‌شنبه'], ['Friday', 'جمعه'], ['Saturday', 'شنبه'],
] as const
const offsets = Array.from({ length: 105 }, (_, index) => index * 15 - 720)
const digits = (number: number) => String(number).padStart(2, '0')
const clock = (minutes: number) => digits(Math.floor(minutes / 60)) + ':' + digits(minutes % 60)

export default function WeeklyDisplayFields({ value, onChange, L }: Props) {
  const order = L('en', 'fa') === 'fa' ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6]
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
            const selected = value.days.includes(day)
            return <label key={day}>
              <input type="checkbox" data-weekday={day} checked={selected} disabled={selected && value.days.length === 1}
                onChange={() => onChange({ ...value, days: selected
                  ? value.days.filter(item => item !== day) : [...value.days, day].sort((a, b) => a - b) })} />
              {L(days[day][0], days[day][1])}
            </label>
          })}
        </div>
      </fieldset>
      <div className="bld-weekly-grid">
        {(['from', 'until'] as const).map(key => <label key={key} className="bld-field">
          <span>{key === 'from' ? L('From', 'از ساعت') : L('Until', 'تا ساعت')}</span>
          <input className="input" type="time" dir="ltr" data-weekly-time={key} value={clock(value[key])}
            onChange={event => {
              const ms = event.currentTarget.valueAsNumber
              if (Number.isFinite(ms)) onChange({ ...value, [key]: Math.floor(ms / 60000) })
            }} />
        </label>)}
      </div>
      {value.until <= value.from && <p role="status">{value.until === value.from
        ? L('Each run lasts 24 hours.', 'هر نوبت ۲۴ ساعت طول می‌کشد.')
        : L('Ends the next day.', 'پایان در روز بعد است.')}</p>}
      <label className="bld-field">
        <span>{L('Fixed UTC offset', 'اختلاف ثابت با ساعت جهانی')}</span>
        <select className="select" dir="ltr" data-weekly-offset="" value={value.offset}
          onChange={event => onChange({ ...value, offset: Number(event.currentTarget.value) })}>
          {offsets.map(offset => <option key={offset} value={offset}>UTC{offset < 0 ? '−' : '+'}{clock(Math.abs(offset))}</option>)}
        </select>
      </label>
      <p>{L('Only within the dates above. Does not adjust for daylight saving.',
        'تکرار در محدودهٔ تاریخ‌های بالا است. ساعت به‌طور خودکار با تغییر فصل عوض نمی‌شود.')}</p>
    </>}
  </div>
}
