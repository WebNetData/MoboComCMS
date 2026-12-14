import CatalogEditor from '@/components/admin/CatalogEditor'
import { isTranslationLocale } from '@/i18n/publication-languages'
import { siteEditions } from '@/modules/content/server/translations/editions'
import TranslationBatch from '@/components/admin/TranslationBatch'

export default async function AdminTranslations({ searchParams }: { searchParams: Promise<{ kind?: string; locale?: string; view?: string }> }) {
  const [{ kind, locale, view }, { codes }] = await Promise.all([searchParams, siteEditions()])
  const language = isTranslationLocale(locale) ? locale : codes[0] ?? 'en'
  return <><CatalogEditor enabled={codes} initialLocale={language}/><TranslationBatch key={[kind, language, view].join('/')} enabled={codes} initialPublished={view === 'published'} initialLocale={language} initialReview={view === 'review'} initialKind={kind === 'posts' ? 'posts' : 'pages'} /></>
}
