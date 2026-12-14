import { notFound } from 'next/navigation'
import { getServerTheme, getTranslatedPublicationLocale } from '@/i18n/server'
import { ThemeFooter, ThemeHeader } from '@/components/content/builder/ThemeChrome'
import { EditionLinks } from '@/i18n/TranslationDocument'
import { catalogDetail } from '@/modules/content/server/translations/catalog'
import { publicationAlternates } from '@/modules/content/domain/publication-locales'
import { pageMeta } from '@/modules/site/server/seo'

type Props={params:Promise<{type:string;id:string}>}
const context={route:'page'} as const
export const dynamic='force-dynamic'

async function read({params}:Props){
  const {type,id}=await params
  if(!/^[1-9]\d{0,9}$/.test(id)) notFound()
  const entry=await catalogDetail(type,Number(id),await getTranslatedPublicationLocale())
  if(!entry) notFound()
  return entry
}

export async function generateMetadata(props:Props){
  const entry=await read(props)
  return pageMeta({locale:'en',contentLanguage:entry.locale,path:entry.path,languagePaths:publicationAlternates(entry.defaultPath,entry.links),
    title:entry.title,description:entry.summary,image:entry.cover || undefined,type:'website'})
}

export default async function CatalogPage(props:Props){
  const entry=await read(props)
  return <>
    <EditionLinks links={{...entry.links,fa:entry.defaultPath}}/>
    <ThemeHeader context={context} theme={await getServerTheme()} locale="en"/>
    <main className="container page-main" translate="no">
      <article className="prose">
        <h1>{entry.title}</h1>
        <p>{entry.summary}</p>
        {entry.body && <div style={{whiteSpace:'pre-line'}}>{entry.body}</div>}
        <p><a lang="fa" dir="rtl" hrefLang="fa" href={entry.defaultPath}>مشاهدهٔ نسخهٔ اصلی در موبوکام</a></p>
      </article>
    </main>
    <ThemeFooter context={context} locale="en"/>
  </>
}
