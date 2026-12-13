import { publicationAlternates } from '@/modules/content/domain/publication-locales'
import type { Metadata } from 'next'
import HomeView from '@/modules/site/server/pages/home/page'
import { getSiteSeo, shareCard } from '@/modules/site/server/seo'
import { getServerLocale } from '@/i18n/server'
import { publishedIndexes } from '@/modules/content/server/translations/public'
import { EditionLinks } from '@/i18n/TranslationDocument'

export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  const [seo, indexes] = await Promise.all([getSiteSeo(locale), publishedIndexes()])
  const languages = publicationAlternates(seo.base, Object.fromEntries(Object.entries(indexes).map(([code, path]) => [code, seo.base + path])))
  return shareCard({ alternates: { canonical: seo.base, languages }, openGraph: { title: `${seo.name} — ${seo.tagline}`, description: seo.description } }, locale)
}

export default async function HomePage() {
  return <><EditionLinks links={await publishedIndexes()} /><HomeView /></>
}
