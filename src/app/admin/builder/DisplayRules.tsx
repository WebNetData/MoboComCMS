import { DISPLAY_AUDIENCES, DISPLAY_MODULES, type DisplayRule } from '@/modules/site/domain/builder-visibility'
import { ENTRY_FIELDS } from '@/modules/site/domain/builder-surfaces'
import DynamicFieldOptions from './DynamicFieldOptions'
import ProductSpecField from './ProductSpecField'
import WeeklyDisplayFields from './WeeklyDisplayFields'

type L = (en: string, fa: string) => string
const names = ['مجله','فروشگاه','موسیقی','فیلم و سریال','بازی','نرم‌افزار','انجمن','جامعه','عضویت ویژه','کسب‌وکارها','پرامپت']

function local(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,16)
}

export default function DisplayRules({ value = {}, onChange, L }: { value?: DisplayRule; onChange: (value?: DisplayRule) => void; L: L }) {
  const invalid = !!value.startsAt && !!value.endsAt && value.endsAt <= value.startsAt
  const entry = value.entry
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
    <label className="bld-field"><span>{L('Show to', 'نمایش برای')}</span>
      <select className="select" data-display-audience="" value={value.audience ?? ''} onChange={event => {
        const audience = DISPLAY_AUDIENCES.find(id => id === event.currentTarget.value)
        onChange({ ...value, audience })
      }}>
        <option value="">{L('All visitors', 'همهٔ بازدیدکنندگان')}</option>
        <option value="guests">{L('Guests only', 'فقط مهمانان')}</option>
        <option value="logged-in">{L('All signed-in users', 'همهٔ کاربران واردشده')}</option>
        <option value="members">{L('VIP members only', 'فقط اعضای ویژه')}</option>
      </select>
    </label>
    <label className="bld-field"><span>{L('Content field', 'فیلد محتوا')}</span>
      <select className="select" data-entry-field="" value={entry?.field ?? ''} onChange={event => {
        const field = ENTRY_FIELDS.find(id => id === event.currentTarget.value)
        onChange({ ...value, entry: field ? { field, test: entry?.test ?? 'present' } : undefined })
      }}>
        <option value="">{L('No content field condition', 'بدون شرط فیلد محتوا')}</option>
        <DynamicFieldOptions choices={ENTRY_FIELDS} L={L} />
      </select>
    </label>
    {entry && <>
      {entry.field === 'productSpec' && <ProductSpecField target="entry" value={entry.specKey ?? ''} L={L} condition
        onChange={specKey => onChange({ ...value, entry: { ...entry, specKey: specKey || undefined } })} />}
      <label className="bld-field"><span>{L('Show when the field is', 'نمایش وقتی فیلد')}</span>
        <select className="select" data-entry-test="" value={entry.test} onChange={event =>
          onChange({ ...value, entry: { ...entry, test: event.currentTarget.value === 'missing' ? 'missing' : 'present' } })}>
          <option value="present">{L('Filled', 'پُر است')}</option>
          <option value="missing">{L('Empty', 'خالی است')}</option>
        </select>
      </label>
      <p className="muted">{L(
        'This condition checks the displayed entry on its detail page, including custom pages. It ignores fallback values. Choose a content sample in preview. Without an entry, neither option matches. Loop cards do not support this condition.',
        'این شرط فیلد محتوای در حال نمایش را در صفحهٔ جزئیات، از جمله برگه‌های سفارشی، بررسی می‌کند. مقدار جایگزین در بررسی دخالت ندارد. برای پیش‌نمایش، یک نمونهٔ محتوا انتخاب کنید. بدون محتوا هیچ‌یک از دو حالت برقرار نمی‌شود. این شرط در کارت‌های فهرست پشتیبانی نمی‌شود.',
      )}</p>
    </>}
    {(['startsAt','endsAt'] as const).map(key => <label key={key} className="bld-field">
      <span>{key === 'startsAt' ? L('Start','شروع نمایش') : L('End','پایان نمایش')}</span>
      <input className="input" type="datetime-local" dir="ltr" aria-invalid={invalid} value={local(value[key])}
        onChange={event => {
          const raw = event.target.value
          if (!raw || Number.isFinite(Date.parse(raw))) onChange({ ...value, [key]: raw ? new Date(raw).toISOString() : undefined })
        }} />
    </label>)}
    {invalid && <p role="alert">{L('End must follow start.', 'پایان باید پس از شروع باشد.')}</p>}
    <WeeklyDisplayFields value={value.weekly} L={L} onChange={weekly => onChange({ ...value, weekly })} />
    <button className="btn btn-ghost btn-sm" type="button" onClick={() => onChange()}>{L('Clear conditions', 'پاک‌کردن شرط‌ها')}</button>
  </details>
}
