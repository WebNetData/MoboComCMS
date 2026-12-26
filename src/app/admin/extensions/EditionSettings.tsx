import { useEffect, useState } from 'react'
import { editionLanguages, translatedLocales } from '@/i18n/publication-languages'
import { languageName, languageTag } from '@/i18n/language-direction'
import { LanguageFlag, NATIVE_NAMES } from '@/plugins/google-translate/flags'
import type { ExtensionRow } from './extension-types'

export default function EditionSettings({ row, previous, fa, busy, onSave }: {
  row: ExtensionRow; previous: unknown; fa: boolean; busy: boolean; onSave: (settings: Record<string, unknown>) => void
}) {
  const [status, setStatus] = useState('')
  const publishing = row.state.settings.background_publish === true
  const active = !publishing && row.state.settings.auto_drafts === true
  const background = row.state.settings.background_drafts === true
  const catalogBackground = row.state.settings.background_catalog_drafts === true
  useEffect(() => {
    if (!active) return
    const report = (event: Event) => setStatus((event as CustomEvent<string>).detail)
    window.addEventListener('mc-edition-drafts', report)
    return () => window.removeEventListener('mc-edition-drafts', report)
  }, [active])
  const messages: Record<string, string> = {
    provider: fa ? 'سرویس رایگان آماده نیست. تنظیمات هوش مصنوعی را بررسی کنید.' : 'Free provider unavailable. Check AI settings.',
    running: fa ? 'در حال ساخت پیش‌نویس…' : 'Preparing draft…',
    ready: fa ? 'پیش‌نویس جدید آمادهٔ بازبینی است.' : 'A new draft is ready for review.',
    error: fa ? 'درخواستی انجام نشد. صف ترجمه و مجوزها را بررسی کنید.' : 'A request failed. Check the queue and permissions.',
  }
  const raw = row.state.settings.languages
  const selected = editionLanguages(raw, previous)
  const chosen = new Set(selected)
  const inherited = raw == null || raw === 'inherit'
  return <fieldset className="mc-lang-settings" disabled={busy}>
    <legend>{fa ? 'زبان‌های مستقل سایت' : 'Site editions'}</legend>
    <p>{fa ? 'فارسی زبان اصلی است. انتخاب هر زبان، مسیر آن را فعال می‌کند. برداشتن تیک زبان، ترجمه‌های منتشرشده را حذف نمی‌کند.' :
      'Persian is the source. Select each language to enable its path. Removing a selection keeps published translations.'}</p>
    {inherited && <p>{fa ? 'انتخاب فعلی از تنظیمات قبلی خوانده شده است. برای نگه داشتن همین فهرست، آن را ذخیره کنید.' :
      'These choices come from your previous settings. Save to keep an independent list.'}</p>}
    <div>{translatedLocales.map(code => {
      const tag = languageTag(code)
      const checked = chosen.has(code)
      return <label key={code}>
        <input type="checkbox" checked={checked} disabled={checked && selected.length === 1}
          onChange={() => onSave({ languages: (checked ? selected.filter(c => c !== code) : [...selected, code]).join(',') })} />
        <LanguageFlag code={tag} className="mc-lang-flag" />
        <bdi lang={tag}>{NATIVE_NAMES[tag] || languageName(tag)}</bdi>
        <small dir="ltr">/{code}</small>
      </label>
    })}</div>
    {inherited && <button type="button" className="btn btn-primary" onClick={() => onSave({ languages: selected.join(',') })}>
      {fa ? 'ذخیرهٔ فهرست مستقل' : 'Save independent list'}
    </button>}
    <p>{publishing
      ? fa ? 'انتشار خودکار روشن است. هر ترجمه برای همهٔ بازدیدکنندگان ذخیره می‌شود. پیش‌نویس‌های قبلی برای بازبینی شما باقی می‌مانند.'
        : 'Automatic publication is on. Visitors share each saved translation. Existing drafts stay available for your review.'
      : background
      ? fa ? 'پیش‌نویس محتوای عمومی بلوکی و HTML سازگار در پس‌زمینه ساخته می‌شود. محتوای قدیمیِ دارای ساختار ناسازگار را در ویرایشگر بازبینی کنید.'
        : 'Public block-editor content and supported legacy HTML are drafted in the background. Review unsupported markup in the editor.'
      : fa ? 'برای تهیهٔ خودکار در زمان باز بودن مدیریت، گزینهٔ مربوط را فعال کنید. پیش از انتشار، پیش‌نویس‌ها را بازبینی کنید.'
        : 'Enable the browser option to prepare drafts while Admin is open. Review each draft before publication.'}</p>
    {!publishing && catalogBackground && <p>{fa ? 'پیش‌نویس عنوان و خلاصهٔ اقلام عمومی کاتالوگ هم هنگام بسته بودن مدیریت آماده می‌شود.'
      : 'Public catalog titles and summaries are also drafted while Admin is closed.'}</p>}
    {active && <p role="status">{messages[status] || (fa ? 'بررسی دوره‌ای صف فعال است.' : 'Periodic queue checks enabled.')}</p>}
  </fieldset>
}
