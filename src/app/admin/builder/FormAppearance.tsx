'use client'

import { THEMES, THEME_LABEL } from '@/modules/forms/domain/forms'
import { controls } from './formAppearanceOptions'
import { formAppearanceValue, formOverrides, type FormAppearance as Appearance } from '@/modules/site/domain/builder-form'

type Props = { value?: string; hasFields: boolean; L: (en: string, fa: string) => string; onChange: (value: string, reset?: boolean) => void }

export default function FormAppearance({ value, hasFields, L, onChange }: Props) {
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
      <button type="button" disabled={!value && !hasFields} className="btn btn-ghost btn-sm" onClick={() => onChange('', true)}>
        {L('Restore shared appearance', 'بازگشت به ظاهر اصلی فرم')}
      </button>
    </div>
  </details>
}
