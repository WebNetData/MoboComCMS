import { publicationAlternates } from '@/modules/content/domain/publication-locales'
import { PublicationIndex, publicationIndexMetadata } from '@/modules/site/server/pages/localized-publication'
import { getTranslatedPublicationLocale } from '@/i18n/server'
import { listLocalizedPublications, publishedIndexes } from '@/modules/content/server/translations/public'
import { EditionLinks } from '@/i18n/TranslationDocument'
import HomeView from '@/modules/site/server/pages/home/page'
import { getSiteSeo, shareCard } from '@/modules/site/server/seo'
import Link from '@/components/AppLink'
import JsonLd from '@/components/site/JsonLd'

export const dynamic = 'force-dynamic'
export async function generateMetadata() {
  const locale = await getTranslatedPublicationLocale()
  if (locale !== 'en') return publicationIndexMetadata(locale)
  const [seo, entries] = await Promise.all([getSiteSeo('en'), listLocalizedPublications('en')])
  const canonical = seo.base + '/en'
  const indexes = await publishedIndexes()
  const languages = publicationAlternates(new URL('/', seo.base).href, Object.fromEntries(Object.entries(indexes).map(([code, path]) => [code, new URL(path, seo.base).href])))
  return shareCard({
    title: { absolute: [seo.name, seo.tagline].filter(Boolean).join(' — ') },
    description: seo.description,
    alternates: { canonical, languages: entries.length ? languages : undefined },
    ...(!entries.length && { robots: { index: false, follow: true } }),
  }, 'en')
}

export default async function TranslatedHome() {
  const locale = await getTranslatedPublicationLocale()
  if (locale !== 'en') return <PublicationIndex locale={locale} />
  const [entries, seo, links] = await Promise.all([listLocalizedPublications('en'), getSiteSeo('en'), publishedIndexes()])
  return <>{entries.length > 0 && <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebPage', url: new URL('/en', seo.base).href,
    name: `${seo.name} — ${seo.tagline}`, description: seo.description, inLanguage: 'en' }} />}
    <EditionLinks links={links} /><HomeView editions={entries.length ? <section translate="no" className="container mc-editions" aria-labelledby="edition-title">
    <h2 id="edition-title">Published in English</h2>
    <ul>{entries.map(entry => <li key={entry.path}>
      <Link href={entry.path}>{entry.title}</Link>
      {entry.summary && <p>{entry.summary}</p>}
    </li>)}</ul>
  </section> : null} /></>
}
