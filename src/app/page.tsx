import { publicationAlternates } from '@/modules/content/domain/publication-locales'
import type { Metadata } from 'next'
import HomeView from '@/modules/site/server/pages/home/page'
import { getSiteSeo, shareCard } from '@/modules/site/server/seo'
import { getServerLocale } from '@/i18n/server'
import { publishedIndexes } from '@/modules/content/server/translations/public'
import { EditionLinks } from '@/i18n/TranslationDocument'
import JsonLd from '@/components/site/JsonLd'

export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  const [seo, indexes] = await Promise.all([getSiteSeo(locale), publishedIndexes()])
  const canonical = new URL('/', seo.base).href
  const languages = publicationAlternates(canonical, Object.fromEntries(Object.entries(indexes).map(([code, path]) => [code, new URL(path, seo.base).href])))
  return shareCard({ alternates: { canonical, languages }, openGraph: { title: `${seo.name} — ${seo.tagline}`, description: seo.description } }, locale)
}

export default async function HomePage() {
  const locale = await getServerLocale()
  const [seo, links] = await Promise.all([getSiteSeo(locale), publishedIndexes()])
  return <><JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebPage', url: new URL('/', seo.base).href,
    name: `${seo.name} — ${seo.tagline}`, description: seo.description, inLanguage: locale }} />
    <EditionLinks links={links} /><HomeView /></>
}
