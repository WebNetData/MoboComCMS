import { guestGapTranslation } from '@/modules/content/server/translations/editions'
import { PublicationIndex, publicationIndexMetadata } from '@/modules/site/server/pages/localized-publication'
import { getTranslatedPublicationLocale } from '@/i18n/server'
import { listLocalizedPublications, publishedIndexes } from '@/modules/content/server/translations/public'
import { EditionLinks } from '@/i18n/TranslationDocument'
import BlogView from '@/modules/site/server/pages/blog/page'
import { journalTranslationsOpen } from '@/modules/content/server/translations/source'
import { notFound } from 'next/navigation'
import { loadRouteAliases } from '@/modules/site/server/routes'
import { toPublicPath } from '@/platform/routing/aliases'

export const dynamic = 'force-dynamic'
export async function generateMetadata() {
  const locale = await getTranslatedPublicationLocale()
  if (locale === 'en' && await guestGapTranslation() && !(await listLocalizedPublications('en', 'posts')).length) {
    await loadRouteAliases()
    return { title: 'Magazine', alternates: { canonical: toPublicPath('/blog') }, robots: { index: false, follow: true } }
  }
  return publicationIndexMetadata(locale, true)
}
export default async function TranslatedMagazine({ searchParams }: { searchParams: Promise<{ category?: string; q?: string; page?: string }> }) {
  if (!await journalTranslationsOpen()) notFound()
  const locale = await getTranslatedPublicationLocale()
  if (locale === 'en' && await guestGapTranslation() && !(await listLocalizedPublications('en', 'posts')).length) {
    return <><EditionLinks links={await publishedIndexes(true)} /><BlogView searchParams={searchParams} /></>
  }
  return <PublicationIndex locale={locale} postsOnly />
}
