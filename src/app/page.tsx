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
  return shareCard({ alternates: indexes.en ? { canonical: seo.base, languages: { fa: seo.base, en: seo.base + '/en', 'x-default': seo.base } } : { canonical: seo.base }, openGraph: { title: `${seo.name} — ${seo.tagline}`, description: seo.description } }, locale)
}

export default async function HomePage() {
  return <><EditionLinks links={await publishedIndexes()} /><HomeView /></>
}
