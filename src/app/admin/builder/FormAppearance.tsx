'use client'

import { THEMES, THEME_LABEL } from '@/modules/forms/domain/forms'
import { formAppearanceValue, formOverrides, type FormAppearance as Appearance } from '@/modules/site/domain/builder-form'

type Props = { value?: string; L: (en: string, fa: string) => string; onChange: (value: string) => void }
const controls = [
  ['layout', 'Layout', 'چیدمان', [['classic', 'Classic', 'کلاسیک'], ['conversational', 'One question at a time', 'هر بار یک پرسش']]],
  ['width', 'Width', 'عرض فرم', [['narrow', 'Narrow', 'باریک'], ['normal', 'Normal', 'معمولی'], ['wide', 'Wide', 'عریض']]],
  ['radius', 'Corners', 'گوشه‌ها', [['sharp', 'Sharp', 'تیز'], ['soft', 'Soft', 'نرم'], ['round', 'Round', 'گرد']]],
  ['density', 'Spacing', 'فاصله‌ها', [['comfortable', 'Comfortable', 'راحت'], ['compact', 'Compact', 'فشرده']]],
  ['progress', 'Progress', 'نمایش مراحل', [['steps', 'Steps', 'شماره و عنوان'], ['bar', 'Bar', 'نوار پیشرفت'], ['dots', 'Dots', 'نقطه‌ها']]],
  ['transition', 'Step transition', 'حرکت بین مراحل', [['none', 'None', 'بدون حرکت'], ['fade', 'Fade', 'محو'], ['rise', 'Rise', 'از پایین'], ['slide', 'Slide in', 'از کنار']]],
  ['inputs', 'Input style', 'کادر ورودی', [['square', 'Square', 'چهارگوش'], ['rounded', 'Rounded', 'گرد'], ['line', 'Underline', 'خط زیرین']]],
  ['labels', 'Label size', 'اندازهٔ برچسب', [['small', 'Small', 'کوچک'], ['medium', 'Medium', 'متوسط'], ['large', 'Large', 'بزرگ']]],
  ['buttons', 'Button shape', 'شکل دکمه‌ها', [['square', 'Square', 'چهارگوش'], ['rounded', 'Rounded', 'گرد'], ['pill', 'Pill', 'کپسولی']]],
  ['actions', 'Button alignment', 'چینش دکمه‌ها', [['start', 'Start', 'ابتدا'], ['center', 'Center', 'وسط'], ['end', 'End', 'انتها'], ['stretch', 'Fill row', 'تمام عرض']]],
] as const

export default function FormAppearance({ value, L, onChange }: Props) {
  const look = formOverrides(value)
  const inherited = L('Use form setting', 'از تنظیمات فرم')
  function change(field: keyof Appearance, next: string) {
    onChange(formAppearanceValue(JSON.stringify({ ...look, [field]: next })))
  }
  return <details className="bld-form-look">
    <summary>{L('Form appearance here', 'ظاهر فرم در این بلوک')}</summary>
    <div className="bld-form-settings">
      <p className="muted text-sm">{L('Other copies keep their own appearance.', 'تغییرات این بلوک روی فرم در صفحه‌های دیگر اثری ندارد.')}</p>
      <label className="bld-field">
        <span>{L('Theme', 'پوسته')}</span>
        <select className="select" data-form-style="theme" value={look.theme ?? ''} onChange={e => change('theme', e.target.value)}>
          <option value="">{inherited}</option>
          {THEMES.map(theme => <option key={theme} value={theme}>{L(theme[0].toUpperCase() + theme.slice(1), THEME_LABEL[theme])}</option>)}
        </select>
      </label>
      <div className="bld-form-actions">
        <label className="bld-field">
          <span>{L('Accent', 'رنگ اصلی')}</span>
          <input type="color" data-form-style="accent" value={look.accent || '#167ce9'} onChange={e => change('accent', e.target.value)} />
        </label>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!look.accent} onClick={() => change('accent', '')}>
          {look.accent ? L('Reset accent', 'بازنشانی رنگ') : inherited}
        </button>
      </div>
      {controls.map(([field, en, fa, options]) => <label key={field} className="bld-field">
        <span>{L(en, fa)}</span>
        <select className="select" data-form-style={field} value={look[field] ?? ''} onChange={e => change(field, e.target.value)}>
          <option value="">{inherited}</option>
          {options.map(([key, english, persian]) => <option key={key} value={key}>{L(english, persian)}</option>)}
        </select>
      </label>)}
      <button type="button" disabled={!value} className="btn btn-ghost btn-sm" onClick={() => onChange('')}>
        {L('Restore shared appearance', 'بازگشت به ظاهر اصلی فرم')}
      </button>
    </div>
  </details>
}
