import { guestGapTranslation } from '@/modules/content/server/translations/editions'
import { headers } from 'next/headers'
import LandingPage from '@/components/site/LandingPage'
import BuilderRenderer from '@/components/content/builder/BuilderRenderer'
import { ThemeFooter, ThemeHeader } from '@/components/content/builder/ThemeChrome'
import SectionBarSlot from '@/components/site/SectionBarSlot'
import HomeRecommendations from '@/components/site/HomeRecommendations'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import { translate } from '@/modules/site/config/types'
import { faqJsonLd } from '@/modules/site/server/seo'
import { getPublicNavigationPages } from '@/modules/site/server/navigation'
import { getLandingData } from '@/modules/site/server/homepage'
import { englishStoryCards } from '@/modules/content/server/translations/public'
import { englishLabel } from '@/i18n/navigation-labels'
import { editableFor, isPreview, resolveBuilderDoc, type BuilderPreview } from '@/modules/site/server/builder-preview'
import { resolvePlacedPage } from '@/modules/site/server/theme-templates'
import { PluginOutlet } from '@/plugins/registry'
import type { RenderContext } from '@/modules/site/domain/theme-templates'
import { safeJsonLd } from '@/shared/seo/json-ld'
import { codeThemeServers } from '@/themes/generated/server-registry'
import { findUnifiedTheme, resolveCodeThemeId } from '@/themes/runtime'
import { STUDIO_PREVIEW_HEADER, STUDIO_THEME_HEADER } from '@/modules/site/domain/studio-preview'

const CONTEXT: RenderContext = { route: 'home' }

async function defaultLandingData(locale: Awaited<ReturnType<typeof getServerLocale>>, preview?: BuilderPreview) {
  const sourceData = await getLandingData()
  const cards = locale === 'en' ? await englishStoryCards(sourceData.posts.map(post => post.id)) : null
  const onlyPublished = cards && !preview && !(await guestGapTranslation())
  return cards ? { ...sourceData, posts: sourceData.posts.filter(post => !onlyPublished || cards.has(post.id)).map(post => {
    const card = cards.get(post.id)
    return {
      ...post, ...(card && { titleEn: card.title, excerptEn: card.summary, translatedPath: card.path }),
      category: post.category && { ...post.category, nameEn: post.category.nameEn || englishLabel(post.category.name) },
    }
  }) } : sourceData
}

/**
 * Home page. Order: a published theme page placed as "home" → the home builder
 * document → the default landing page.
 */
export default async function HomeView({ preview, editions }: { preview?: BuilderPreview; editions?: React.ReactNode }) {
  const [locale, theme] = await Promise.all([getServerLocale(), getServerTheme()])
  const [siteConfig, navPages, placed, homeDoc, requestHeaders] = await Promise.all([
    getPublicSiteConfig(),
    getPublicNavigationPages(),
    resolvePlacedPage('home'),
    resolveBuilderDoc(preview, 'home'),
    headers(),
  ])
  const studioTheme = requestHeaders.get(STUDIO_PREVIEW_HEADER) === '1'
    ? findUnifiedTheme(siteConfig, requestHeaders.get(STUDIO_THEME_HEADER)) : undefined
  const site = studioTheme ? { ...siteConfig, themeId: studioTheme.id } : siteConfig
  // While the home builder document itself is edited, show it even if a theme page is placed.
  const useHomeDoc = !placed || preview?.pageId === 'home'
  const builderDoc = useHomeDoc ? homeDoc : placed.doc
  const docPageId = useHomeDoc ? 'home' : placed.meta.id
  const nonce = requestHeaders.get('x-nonce') || undefined
  const faq = builderDoc ? [] : site.sections.filter(s => s.enabled && s.kind === 'faq').flatMap(s => s.items.map(i => ({ q: translate(i.title, locale), a: translate(i.text, locale) })))
  const main = builderDoc
    ? <><PluginOutlet slot="home.before-main" site={site} locale={locale}/><main className="br-page-main" data-solution={useHomeDoc ? undefined : placed?.meta.solution}><BuilderRenderer doc={builderDoc} locale={locale} preview={isPreview(preview)} editable={editableFor(preview, docPageId)}/></main><PluginOutlet slot="home.after-main" site={site} locale={locale}/></>
    : <LandingPage site={site} locale={locale} data={await defaultLandingData(locale, preview)}/>
  return <>
    {faq.length > 0 && <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd(faq)) }}/>}
    <ThemeHeader context={CONTEXT} choice={builderDoc?.layout?.header} theme={theme} locale={locale} navPages={navPages} preview={preview}/>
    {(builderDoc || codeThemeServers[resolveCodeThemeId(site)]?.homeSectionBar !== false) && <SectionBarSlot section="home" />}
    {main}
    {!isPreview(preview) && <HomeRecommendations fa={locale === 'fa'} />}
    {editions}
    <ThemeFooter context={CONTEXT} choice={builderDoc?.layout?.footer} locale={locale} navPages={navPages} preview={preview}/>
  </>
}
