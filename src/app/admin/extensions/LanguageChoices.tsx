import { translatedLocales } from '@/i18n/publication-languages'
import { offeredTranslationLanguages } from '@/i18n/translation'
import { languageName, languageTag } from '@/i18n/language-direction'
import { LanguageFlag, NATIVE_NAMES } from '@/plugins/google-translate/flags'

export default function LanguageChoices({ value, fa, busy, save }: {
  value: string; fa: boolean; busy: boolean; save: (value: string) => void
}) {
  const selected = offeredTranslationLanguages(value)
  const enabled = new Set(selected)
  const choices = [...new Set([...translatedLocales.map(languageTag), ...selected])]
  return <fieldset className="mc-lang-settings" disabled={busy}>
    <legend>{fa ? 'زبان‌های ترجمهٔ خودکار' : 'Automatic translation languages'}</legend>
    <p>{fa ? 'زبان‌ها را انتخاب کنید. فارسی و نسخه‌های منتشرشده همیشه در دسترس می‌مانند.' :
      'Select languages. Persian and published editions remain available.'}</p>
    <div>{choices.map(code => {
      const checked = enabled.has(code)
      return <label key={code}>
        <input type="checkbox" checked={checked} disabled={checked && selected.length === 1}
          onChange={() => save((checked ? selected.filter(item => item !== code) : [...selected, code]).join(','))}/>
        <LanguageFlag code={code} className="mc-lang-flag" />
        <bdi lang={code}>{NATIVE_NAMES[code] || languageName(code)}</bdi>
      </label>
    })}</div>
  </fieldset>
}
