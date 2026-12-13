import { isTranslationLocale } from '@/i18n/publication-languages'
import { siteEditions } from '@/modules/content/server/translations/editions'
import TranslationBatch from '@/components/admin/TranslationBatch'

export default async function AdminTranslations({ searchParams }: { searchParams: Promise<{ kind?: string; locale?: string; view?: string }> }) {
  const { kind, locale, view } = await searchParams
  const language = isTranslationLocale(locale) ? locale : (await siteEditions()).codes[0] ?? 'en'
  return <TranslationBatch key={[kind, language, view].join('/')} initialLocale={language} initialReview={view === 'review'} initialKind={kind === 'posts' ? 'posts' : 'pages'} />
}
