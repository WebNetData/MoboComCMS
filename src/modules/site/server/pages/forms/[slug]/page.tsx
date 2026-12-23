import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import PublicForm from '@/components/site/PublicForm'
import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'
import { getPublicationLocale, getServerTheme } from '@/i18n/server'
import { isTranslationLocale, publicationAlternates } from '@/modules/content/domain/publication-locales'
import { directionOfLanguage, languageName, languageTag } from '@/i18n/language-direction'
import Link from '@/components/AppLink'
import { cache } from 'react'
import { currentFormPath, formPublication } from '@/modules/forms/server/localization'
import { publicFormBySlug } from '@/modules/forms/server/service'
import { siteBase } from '@/modules/site/server/seo'
import { safeJsonLd } from '@/shared/seo/json-ld'

export const dynamic = 'force-dynamic'

const read = cache(async (slug: string) => {
  const [found, code] = await Promise.all([publicFormBySlug(slug), getPublicationLocale()])
  if (!found) return null
  const locale = isTranslationLocale(code) ? code : null
  const display = await formPublication(found.form, locale)
  return { ...display, state: found.state, slug: found.form.slug, locale }
})

export async function generateMetadata({ params: paramsPromise }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const found = await read((await paramsPromise).slug)
  if (!found || (found.locale && !found.copy)) return {}
  const original = currentFormPath(null, found.slug)
  return {
    title: found.form.title, description: found.form.description || undefined,
    alternates: { canonical: currentFormPath(found.locale, found.slug), languages: publicationAlternates(original, found.translations) },
    ...(found.form.settings?.requireLogin ? { robots: { index: false } } : {}),
  }
}

export default async function FormPage({ params: paramsPromise }: { params: Promise<{ slug: string }> }) {
  const params = await paramsPromise
  const found = await read(params.slug)
  if (!found || (found.locale && !found.copy)) notFound()
  const languages = Object.entries(found.translations)
  const lang = languageTag(found.locale ?? 'fa')
  const [theme, base, requestHeaders] = await Promise.all([
    getServerTheme(), found.form.settings?.requireLogin ? null : siteBase(), headers(),
  ])
  const structured = base ? {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: found.form.title,
    description: found.form.description || undefined,
    url: new URL(currentFormPath(found.locale, found.slug), base).href,
    inLanguage: lang,
    ...(found.locale ? { translationOfWork: {
      '@type': 'WebPage',
      url: new URL(currentFormPath(null, found.slug), base).href,
    } } : {}),
  } : null
  return <><SiteHeader theme={theme}/><main className="container section" lang={lang} dir={directionOfLanguage(lang)}>
    {languages.length > 0 && <nav className="mb-4 flex flex-wrap gap-3" aria-label={found.locale ? 'Form languages' : 'زبان فرم'}>
      {found.locale && <Link href={currentFormPath(null, found.slug)} lang="fa" hrefLang="fa">فارسی</Link>}
      {languages.filter(([code]) => code !== found.locale).map(([code, href]) => <Link key={code} href={href} lang={languageTag(code)} hrefLang={languageTag(code)}>
        {languageName(code, lang)}
      </Link>)}
    </nav>}
    <PublicForm form={found.form} state={found.state} headingLevel={1} translatedCopy={found.copy ?? undefined} translationLocale={found.locale ?? undefined} />
    {structured && <script nonce={requestHeaders.get('x-nonce') || undefined} type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(structured) }} />}
  </main><SiteFooter/></>
}
