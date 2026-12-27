import { DISPLAY_MODULES, type DisplayRule } from '@/modules/site/domain/builder-visibility'

type L = (en: string, fa: string) => string
const names = ['مجله','فروشگاه','موسیقی','فیلم و سریال','بازی','نرم‌افزار','انجمن','جامعه','عضویت ویژه','کسب‌وکارها','پرامپت']

function local(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,16)
}

export default function DisplayRules({ value = {}, onChange, L }: { value?: DisplayRule; onChange: (value?: DisplayRule) => void; L: L }) {
  const invalid = !!value.startsAt && !!value.endsAt && value.endsAt <= value.startsAt
  return <details className="bld-style">
    <summary>{L('Display conditions', 'شرط‌های نمایش')}{Object.values(value).some(Boolean) && ' •'}</summary>
    <p className="muted">{L('All conditions must match. Times follow this device. These rules do not restrict access or hide native content slots.', 'همهٔ شرط‌ها باید برقرار باشند. ساعت بر اساس این دستگاه است. دسترسی و جایگاه محتوای اصلی تغییر نمی‌کنند.')}</p>
    <label className="bld-field"><span>{L('Language', 'زبان نمایش')}</span>
      <select className="select" value={value.locale || ''} onChange={event => onChange({ ...value, locale: event.target.value as DisplayRule['locale'] || undefined })}>
        <option value="">{L('All languages','همهٔ زبان‌ها')}</option><option value="fa">فارسی</option><option value="en">English</option>
      </select>
    </label>
    <label className="bld-field"><span>{L('When enabled', 'وقتی این بخش فعال است')}</span>
      <select className="select" value={value.module || ''} onChange={event => onChange({ ...value, module: DISPLAY_MODULES.find(id => id === event.target.value) })}>
        <option value="">{L('Any','بدون شرط')}</option>
        {DISPLAY_MODULES.map((id,i) => <option value={id} key={id}>{L(id, names[i])}</option>)}
      </select>
    </label>
    {(['startsAt','endsAt'] as const).map(key => <label key={key} className="bld-field">
      <span>{key === 'startsAt' ? L('Start','شروع نمایش') : L('End','پایان نمایش')}</span>
      <input className="input" type="datetime-local" dir="ltr" aria-invalid={invalid} value={local(value[key])}
        onChange={event => {
          const raw = event.target.value
          if (!raw || Number.isFinite(Date.parse(raw))) onChange({ ...value, [key]: raw ? new Date(raw).toISOString() : undefined })
        }} />
    </label>)}
    {invalid && <p role="alert">{L('End must follow start.', 'پایان باید پس از شروع باشد.')}</p>}
    <button className="btn btn-ghost btn-sm" type="button" onClick={() => onChange()}>{L('Clear conditions', 'پاک‌کردن شرط‌ها')}</button>
  </details>
}
