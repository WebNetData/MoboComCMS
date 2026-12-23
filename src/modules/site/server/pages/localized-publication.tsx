import { editionCopy } from '@/i18n/edition-copy'
import { siteEditions } from '@/modules/content/server/translations/editions'
import { publicationAlternates } from '@/modules/content/domain/publication-locales'
import { toPublicPath } from '@/platform/routing/aliases'
import type { Metadata } from 'next'
import Link from '@/components/AppLink'
import { notFound, permanentRedirect } from 'next/navigation'
import { headers } from 'next/headers'
import PublicationLanguages from '@/components/site/PublicationLanguages'
import PublicForm from '@/components/site/PublicForm'
import { ThemeFooter, ThemeHeader } from '@/components/content/builder/ThemeChrome'
import { getServerTheme } from '@/i18n/server'
import { directionOfLanguage, languageName, languageTag } from '@/i18n/language-direction'
import type { TranslationKind, TranslationLocale } from '@/modules/content/domain/publication-locales'
import { listLocalizedPublications, publishedIndexes, readLocalizedPublication } from '@/modules/content/server/translations/public'
import { EditionLinks } from '@/i18n/TranslationDocument'
import { journalTranslationsOpen } from '@/modules/content/server/translations/source'
import { publicBlocksHtml } from '@/modules/editor/server/documents'
import { formShortcodes } from '@/modules/forms/domain/embed'
import { articleJsonLd, pageMeta, siteBase } from '@/modules/site/server/seo'
import { safeJsonLd, translatedPageJsonLd } from '@/shared/seo/json-ld'
import { loadRouteAliases } from '@/modules/site/server/routes'
import { getPageLayout } from '@/modules/site/server/page-layout'
import { attachedPageForm } from '@/modules/site/server/page-form'

const missing: Metadata = { title: 'Page not found', robots: { index: false, follow: false } }
const context = { route: 'page' } as const

async function entryFor(kind: TranslationKind, locale: TranslationLocale, slug: string) {
  await loadRouteAliases()
  return readLocalizedPublication(kind, locale, slug)
}

export async function localizedMetadata(kind: TranslationKind, locale: TranslationLocale, slug: string): Promise<Metadata> {
  const entry = await entryFor(kind, locale, slug)
  if (!entry) return missing
  return pageMeta({
    locale: 'en', contentLanguage: locale, path: entry.path, languagePaths: entry.alternates,
    title: entry.title, description: entry.summary || undefined, type: kind === 'posts' ? 'article' : 'website',
    image: entry.cover || undefined, publishedTime: entry.publishedAt.toISOString(), modifiedTime: entry.updatedAt.toISOString(),
  })
}

export async function LocalizedPublication({ kind, locale, slug }: { kind: TranslationKind; locale: TranslationLocale; slug: string }) {
  const entry = await entryFor(kind, locale, slug)
  if (!entry) notFound()
  if (entry.redirect) permanentRedirect(entry.path)
  const [theme, html, base, requestHeaders, layout] = await Promise.all([
    getServerTheme(),
    publicBlocksHtml({ id: entry.id, editorFormat: 'blocks-v1', contentDocument: entry.document }),
    siteBase(), headers(),
    entry.kind === 'pages' ? getPageLayout(entry.sourceId) : null,
  ])
  const attachedForm = layout ? await attachedPageForm(layout, locale) : null
  const formLanguage = languageTag(attachedForm?.translationLocale ?? 'fa')
  const structured = kind === 'posts'
    ? articleJsonLd({ base, title: entry.title, description: entry.summary,
      image: entry.cover ? new URL(entry.cover, base).href : undefined, url: new URL(entry.path, base).href,
      published: entry.publishedAt.toISOString(), modified: entry.updatedAt.toISOString(), language: languageTag(locale) })
    : translatedPageJsonLd({
        base, path: entry.path, sourcePath: toPublicPath(entry.defaultPath), language: languageTag(locale),
        title: entry.title, description: entry.summary, publishedAt: entry.publishedAt, updatedAt: entry.updatedAt,
      })
  return <>
    <ThemeHeader context={context} theme={theme} locale="en" />
    <main>
      <header className="container page-main">
        <p><Link href={`/${locale}`}>{editionCopy[locale][0]}</Link>{kind === 'posts' && <> · <Link href={`/${locale}/blog`}>{editionCopy[locale][1]}</Link></>}</p>
        <h1>{entry.title}</h1>
        {entry.summary && <p className="muted">{entry.summary}</p>}
      </header>
      <PublicationLanguages paths={entry.alternates || { fa: entry.defaultPath }} current={locale} />
      <article className="container mcb-document page-main" dangerouslySetInnerHTML={{ __html: formShortcodes(html || '') }} />
      {attachedForm && <div className="container page-main" lang={formLanguage} dir={directionOfLanguage(formLanguage)}><PublicForm {...attachedForm} /></div>}
      {structured && <script nonce={requestHeaders.get('x-nonce') || undefined} suppressHydrationWarning type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(structured) }} />}
    </main>
    <ThemeFooter context={context} locale="en" />
  </>
}

export async function publicationIndexMetadata(locale: TranslationLocale, postsOnly = false): Promise<Metadata> {
  const entries = await listLocalizedPublications(locale, postsOnly ? 'posts' : undefined)
  if (!entries.length) return (await siteEditions()).codes.includes(locale)
    ? { title: indexTitle(locale, postsOnly), robots: { index: false, follow: true } } : missing
  await loadRouteAliases()
  return pageMeta({
    locale: 'en', contentLanguage: locale, path: postsOnly ? `/${locale}/blog` : `/${locale}`,
    languagePaths: publicationAlternates(postsOnly ? toPublicPath('/blog') : '/', await publishedIndexes(postsOnly)),
    title: indexTitle(locale, postsOnly),
    description: entries[0].summary || undefined,
  })
}

export async function PublicationIndex({ locale, postsOnly = false }: { locale: TranslationLocale; postsOnly?: boolean }) {
  if (postsOnly && !await journalTranslationsOpen()) notFound()
  const [theme, entries] = await Promise.all([getServerTheme(), listLocalizedPublications(locale, postsOnly ? 'posts' : undefined)])
  if (!entries.length && !(await siteEditions()).codes.includes(locale)) notFound()
  await loadRouteAliases()
  const [base, requestHeaders] = await Promise.all([siteBase(), headers()])
  const collection = {
    '@context': 'https://schema.org', '@type': 'CollectionPage',
    url: new URL('/' + locale + (postsOnly ? '/blog' : ''), base).href,
    name: indexTitle(locale, postsOnly), inLanguage: languageTag(locale),
    mainEntity: {
      '@type': 'ItemList', numberOfItems: entries.length,
      itemListElement: entries.map((entry,index) => ({
        '@type': 'ListItem', position: index + 1, name: entry.title, url: new URL(entry.path, base).href,
      })),
    },
  }
  return <>
    {entries.length > 0 && <script nonce={requestHeaders.get('x-nonce') || undefined} type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(collection) }} />}
    <EditionLinks links={await publishedIndexes(postsOnly)} />
    <ThemeHeader context={context} theme={theme} locale="en" />
    <main className="container page-main">
      <header>
        <h1>{indexTitle(locale, postsOnly)}</h1>
        <p>{postsOnly ? <Link href={`/${locale}`}>{languageName(locale)}</Link> : <a href="/" lang="fa" hrefLang="fa">فارسی</a>}</p>
      </header>
      {!entries.length ? <section className="prose">
        <p>{editionCopy[locale][2]}</p>
        <a href={postsOnly ? toPublicPath('/blog') : '/'} lang="fa" dir="rtl" hrefLang="fa">مشاهدهٔ محتوای اصلی به فارسی</a>
      </section> : <ul className="prose">
        {entries.map(entry => <li key={entry.path}><Link href={entry.path}>{entry.title}</Link>{entry.summary && <p>{entry.summary}</p>}</li>)}
      </ul>}
    </main>
    <ThemeFooter context={context} locale="en" />
  </>
}

function indexTitle(locale: TranslationLocale, postsOnly: boolean) {
  const name = postsOnly ? 'MoboCom ' + editionCopy[locale][1] : 'MoboCom'
  return `${name} · ${languageName(locale)}`
}
