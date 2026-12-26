import { notFound, redirect } from 'next/navigation'
import { catalogProfileRoutes } from '@/modules/content/server/translations/catalog-profile'
import { getServerTheme, getTranslatedPublicationLocale } from '@/i18n/server'
import { ThemeFooter, ThemeHeader } from '@/components/content/builder/ThemeChrome'
import { EditionLinks } from '@/i18n/TranslationDocument'
import { catalogDetail } from '@/modules/content/server/translations/catalog'
import { publicationAlternates } from '@/modules/content/domain/publication-locales'
import { pageMeta, siteBase } from '@/modules/site/server/seo'
import { loadRouteAliases } from '@/modules/site/server/routes'
import { toPublicPath } from '@/platform/routing/aliases'
import { languageTag } from '@/i18n/language-direction'
import { translatedPageJsonLd } from '@/shared/seo/json-ld'
import JsonLd from '@/components/site/JsonLd'
import { storeCheckoutLanguagePath } from '@/modules/checkout/domain/language'
import { openProductInStore } from '@/modules/store/domain/product-edition-copy'

type Props={params:Promise<{type:string;id:string}>}
const context={route:'page'} as const
export const dynamic='force-dynamic'

async function read({params}:Props){
  const {type,id}=await params
  if(!/^[1-9]\d{0,9}$/.test(id)) notFound()
  await loadRouteAliases()
  const entry=await catalogDetail(type,Number(id),await getTranslatedPublicationLocale())
  if(!entry) notFound()
  const profile = await catalogProfileRoutes(type, Number(id))
  const alternate = profile?.links[entry.locale]
  if (alternate && alternate !== entry.path) redirect(alternate)
  return { ...entry, ...profile, itemType: type }
}

export async function generateMetadata(props:Props){
  const entry=await read(props)
  return pageMeta({locale:'en',contentLanguage:entry.locale,path:entry.path,languagePaths:publicationAlternates(toPublicPath(entry.defaultPath),entry.links),
    title:entry.title,description:entry.summary,image:entry.cover || undefined,type:'website'})
}

export default async function CatalogPage(props:Props){
  const entry=await read(props)
  const [base, theme] = await Promise.all([siteBase(), getServerTheme()])
  const sourcePath = toPublicPath(entry.defaultPath)
  const structured = translatedPageJsonLd({
    base, path: entry.path, sourcePath, language: languageTag(entry.locale), title: entry.title,
    description: entry.summary, publishedAt: entry.publishedAt, updatedAt: entry.updatedAt,
  })
  return <>
    <EditionLinks links={{...entry.links,fa:sourcePath}}/>
    <ThemeHeader context={context} theme={theme} locale="en"/>
    <main className="container page-main" translate="no">
      <JsonLd data={structured} />
      <article className="prose">
        <h1>{entry.title}</h1>
        <p>{entry.summary}</p>
        {entry.bodyHtml ? <div dangerouslySetInnerHTML={{ __html: entry.bodyHtml }} /> :
          entry.body && <div style={{whiteSpace:'pre-line'}}>{entry.body}</div>}
        <p>{entry.itemType === 'product'
          ? <a href={toPublicPath(storeCheckoutLanguagePath(entry.defaultPath, entry.locale))}>{openProductInStore[entry.locale]}</a>
          : <a lang="fa" dir="rtl" hrefLang="fa" href={sourcePath}>مشاهدهٔ نسخهٔ اصلی در موبوکام</a>}</p>
      </article>
    </main>
    <ThemeFooter context={context} locale="en"/>
  </>
}
