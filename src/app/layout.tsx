import Link from 'next/link'
import { templateDeadline } from '@/modules/site/server/theme-index'
import type { Metadata, Viewport } from 'next'
import { readableInk, textShade } from '@/shared/color/contrast'
import { LowDataProvider } from '@/components/site/LowDataProvider'
import SiteUtilityControls from '@/components/site/SiteUtilityControls'
import './globals.css'
import './editorial-decorations.css'
import './studio.css'
import './happ-design.css'
import './content-design.css'
import './builder-render.css'
import './editor-blocks.css'
import '@/themes/generated.css'
import '@/themes/code/orbital/homepage.css'
import '@/themes/code/orbital/network.css'
import '@/themes/code/orbital/chrome.css'
import './application-polish.css'
import './fonts.css'
import './editor-fonts.css'
import './subscription-hub.css'
import './store-design.css'
import './language-menu.css'
import './media-design.css'
import './engage.css'
import './megamenu.css'
import './taxonomy.css'
import './software-portal.css'
import './games-portal.css'
import './games-posts.css'
import './store-front.css'
import './account-home.css'
import './paywall.css'
import './livechat.css'
import './promo.css'
import './brand.css'
import Providers from '@/components/Providers'
import { LocaleProvider } from '@/i18n/LocaleProvider'
import LocaleSetter from '@/i18n/LocaleSetter'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import { dirOf } from '@/i18n/config'
import { languageTag } from '@/i18n/language-direction'
import { deviceLocaleBootstrap } from '@/i18n/device-locale'
import { isTranslationLocale, PUBLICATION_LOCALE_HEADER } from '@/modules/content/domain/publication-locales'
import { cookies, headers } from 'next/headers'
import TranslationDocument from '@/i18n/TranslationDocument'
import { listLocalizedPublications } from '@/modules/content/server/translations/public'
import { siteEditions } from '@/modules/content/server/translations/editions'
import { toPublicPath } from '@/platform/routing/aliases'
import { offeredTranslationLanguages, translatedDirection, translationTarget, TRANSLATION_SCOPE_HEADER } from '@/i18n/translation'
import { isNonce } from '@/platform/http/csp'
import { MAINTENANCE_SECTIONS, isMaintenanceSection } from '@/modules/site/domain/maintenance'
import './maintenance/maintenance.css'
import './jdate.css'
import './media-light.css'
import './sections-wide.css'
import './selects.css'
import { siteLocales } from '@/i18n/policy'
import { applyTitleTemplate } from '@/modules/seo/domain/seo'
import { getSiteSeo, organizationJsonLd } from '@/modules/site/server/seo'
import { getPublicSiteConfig, getSiteConfig } from '@/modules/site/config/store'
import { defaultSiteFonts, novaFrame, sectionSpacingScales } from '@/modules/site/config/types'
import { safeCustomCss } from '@/modules/site/config/validation'
import SiteProvider from '@/components/site/SiteProvider'
import ExtensionProvider from '@/extensions/client/ExtensionProvider'
import { getPublicExtensionRuntime } from '@/extensions/server/state'
import { pathDisabled } from '@/platform/extensions/contracts'
import PreviewBridge from '@/components/site/PreviewBridge'
import { siteIcons } from '@/modules/site/domain/site-identity'
import MusicPlayerProvider from '@/components/media/MusicPlayer'
import type { CSSProperties } from 'react'
import { findUnifiedTheme, resolveCodeThemeId, resolveUnifiedTheme } from '@/themes/runtime'
import { getRenderPackageRuntime } from '@/modules/packages/server/runtime'
import PwaClient from '@/components/pwa/PwaClient'
import { CompareTray } from '@/components/engage/CompareControls'
import FormEmbeds from '@/components/site/FormEmbeds'
import SitePopups from '@/components/site/popups/SitePopups'
import SiteCode from '@/components/site/SiteCode'
import { siteCodeForRender } from '@/modules/site/server/site-code'
import RouteAliasProvider from '@/platform/routing/RouteAliasProvider'
import SectionNamesProvider from '@/components/site/SectionNamesProvider'
import { getSectionNames } from '@/modules/site/server/section-names'
import { setRouteAliases } from '@/platform/routing/aliases'
import { cloudEntryLinks } from '@/modules/site/domain/section-hosts'
import { loadSectionHosts, sectionHostsOrigin, loadRoutingState, publicRouteAliases } from '@/modules/site/server/routes'
import { safeJsonLd } from '@/shared/seo/json-ld'
import WebVitals from '@/components/site/WebVitals'
import AppearanceRuntimeProbe from '@/components/site/AppearanceRuntimeProbe'
import AutomaticLinks from '@/components/forwarder/AutomaticLinks'
import { getAutomaticForwarderPolicy } from '@/modules/forwarder/server/forwarder'
import { publicPayNavigation } from '@/modules/billing/domain/pay-navigation'
import { RECOVERY_LOGIN_HEADER } from '@/modules/identity/domain/recovery-login'
import { STUDIO_PREVIEW_HEADER, STUDIO_THEME_HEADER } from '@/modules/site/domain/studio-preview'

export const dynamic = 'force-dynamic'

const defaultViewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0e1017' },
  ],
}

export async function generateViewport(): Promise<Viewport> {
  if ((await headers()).get(RECOVERY_LOGIN_HEADER) === '1') return defaultViewport
  const { identity } = await getSiteConfig()
  return { ...defaultViewport, ...(identity?.themeColor ? { themeColor: identity.themeColor } : {}) }
}

export async function generateMetadata(): Promise<Metadata> {
  if ((await headers()).get(RECOVERY_LOGIN_HEADER) === '1') return { title: 'ورود برای بازیابی', robots: { index: false, follow: false } }
  const locale = await getServerLocale()
  const seo = await getSiteSeo(locale)

  return {
    metadataBase: new URL(seo.base),
    title: {
      default: seo.config.homeTitle || `${seo.name} — ${seo.tagline}`,
      template: applyTitleTemplate(seo.config.titleTemplate, seo.name),
    },
    description: seo.description,
    applicationName: seo.name,
    generator: 'Next.js',
    keywords: seo.config.keywords.length ? seo.config.keywords : undefined,
    category: 'shopping',
    alternates: { types: { 'application/rss+xml': `${seo.base}/feed.xml` } },
    icons: siteIcons(seo.identity),
    appleWebApp: { capable: true, title: seo.identity.shortName || seo.name, statusBarStyle: 'default' },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 },
    },
    verification: {
      ...(seo.config.verification.google ? { google: seo.config.verification.google } : {}),
      ...(seo.config.verification.yandex ? { yandex: seo.config.verification.yandex } : {}),
      ...(seo.config.verification.bing ? { other: { 'msvalidate.01': seo.config.verification.bing } } : {}),
    },
    openGraph: {
      type: 'website',
      siteName: seo.name,
      title: `${seo.name} — ${seo.tagline}`,
      description: seo.description,
      locale: locale === 'fa' ? 'fa_IR' : 'en_US',
      images: [{ url: seo.ogImage, width: 1200, height: 630, alt: seo.name }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${seo.name} — ${seo.tagline}`,
      description: seo.description,
      images: [seo.ogImage],
    },
    other: {
      'format-detection': 'telephone=no',
    },
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers()
  if (requestHeaders.get(RECOVERY_LOGIN_HEADER) === '1') {
    return <html lang="fa" dir="rtl" data-theme="dark" data-core-recovery="" translate="no"><body><LocaleProvider locale="fa">{children}</LocaleProvider></body></html>
  }
  const page = await layoutData(requestHeaders)
  const { locale, theme, scope, direction, lowDataEnabled, documentLanguage, extensions,
    studioPreview, studioTheme, packages, site,
    jsonLd, forwarderPolicy, entries, routeAliases, routing, sectionNames, target, storedLanguage, languageLinks,
    editionsConfig, musicOn, siteCode } = page
  return (
    <html lang={documentLanguage} {...documentAttributes(page)} suppressHydrationWarning>
      <head>{documentHead(page, requestHeaders)}</head>
      <body data-mc-page-until={page.templateUntil}>
        <MaintenanceNotices page={page} />
        <script
          type="application/ld+json"
          // structured data for search engines (Organization + WebSite)
          dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
        />
        <PreviewBridge />
        {!studioPreview && <WebVitals />}
        {!studioPreview && packages?.css && <AppearanceRuntimeProbe scope="package-layer" />}
        <AutomaticLinks initialPolicy={forwarderPolicy} />
      <RouteAliasProvider entries={entries} map={routeAliases} permalinks={routing.permalinks}><SectionNamesProvider names={sectionNames}><LocaleProvider locale={locale} direction={direction}><TranslationDocument scope={scope} target={target} edition={storedLanguage || ''} links={languageLinks} codes={studioPreview ? [] : editionsConfig.codes}>
        <LocaleSetter locale={locale} theme={theme} documentLanguage={documentLanguage} />
          <LowDataProvider initialEnabled={lowDataEnabled}><Providers><SiteProvider config={site}><ExtensionProvider runtime={extensions} packageSlots={packages?.slots}>
            {studioTheme ? <div inert style={{ display: 'contents' }}>{children}</div> : musicOn ? <MusicPlayerProvider>{children}</MusicPlayerProvider> : children}
            {!studioPreview && <><SiteUtilityControls /><PwaClient /><CompareTray /><FormEmbeds /><SitePopups />{siteCode.length > 0 && <SiteCode snippets={siteCode} />}</>}
          </ExtensionProvider></SiteProvider></Providers></LowDataProvider>
        </TranslationDocument></LocaleProvider></SectionNamesProvider></RouteAliasProvider>
      </body>
    </html>
  )
}

async function layoutData(requestHeaders: Awaited<ReturnType<typeof headers>>) {
  const [locale, theme] = await Promise.all([getServerLocale(), getServerTheme()])
  // The nonce of this response (set by the middleware); the one inline script written here carries it.
  const sent = requestHeaders.get('x-nonce')
  const nonce = isNonce(sent) ? sent : undefined
  const studioPreview = requestHeaders.get(STUDIO_PREVIEW_HEADER) === '1'
  // Set by the middleware for the people who run a section that is in maintenance: they see it as it is, and are told.
  const previewed = requestHeaders.get('x-maintenance-preview')
  const siteClosed = requestHeaders.get('x-site-maintenance') === '1'
  const previewSection = isMaintenanceSection(previewed) ? MAINTENANCE_SECTIONS.find((item) => item.id === previewed) : null
  const [jsonLd, siteConfig, extensions, packages, routing, forwarderPolicy, entryHosts, siteCode, sectionNames, cookieStore, templateUntil] = await Promise.all([
    organizationJsonLd(locale), getPublicSiteConfig(), getPublicExtensionRuntime(), getRenderPackageRuntime(locale),
    loadRoutingState(), getAutomaticForwarderPolicy(), loadSectionHosts().catch(() => null),
    studioPreview ? [] : siteCodeForRender(), getSectionNames().catch(() => ({})), cookies(), templateDeadline(),
  ])
  const lowDataEnabled = cookieStore.get('mobocom-low-data')?.value === '1'
  const routeAliases = publicRouteAliases(routing.aliases)
  setRouteAliases(routeAliases)
  // Menus never link into disabled feature modules (e.g. /blog while the journal is off) — for every theme.
  // Pages of enabled uploaded packages that ask for it join the main menu.
  const locales = siteLocales()
  const studioTheme = studioPreview ? findUnifiedTheme(siteConfig, requestHeaders.get(STUDIO_THEME_HEADER)) : undefined
  const site = { ...siteConfig, themeId: studioTheme?.id ?? siteConfig.themeId, locales, footerYear: new Date().getUTCFullYear().toLocaleString(locale, { useGrouping: false }), navigation: publicPayNavigation([...siteConfig.navigation.filter(link => !pathDisabled(link.href, extensions)), ...(packages?.nav || [])], process.env.NEXTAUTH_URL), footer: publicPayNavigation(siteConfig.footer.filter(link => !pathDisabled(link.href, extensions)), process.env.NEXTAUTH_URL) }
  const entries = entryHosts && !studioPreview && !pathDisabled('/cloud', extensions)
    ? cloudEntryLinks(entryHosts.hosts, routing.aliases, sectionHostsOrigin(), requestHeaders.get('host')) : undefined
  // The site-wide music player keeps playing across page navigations while the music module is on.
  const musicOn = !studioPreview && !pathDisabled('/music', extensions)
  const translation = extensions['google-translate']
  const publicationLanguage = requestHeaders.get(PUBLICATION_LOCALE_HEADER)
  const storedLanguage = isTranslationLocale(publicationLanguage) ? publicationLanguage : null
  const editions = storedLanguage ? await listLocalizedPublications(storedLanguage) : []
  const languageLinks = Object.fromEntries(editions.map(item => [item.defaultPath, item.path]))
  const editionsConfig = await siteEditions()
  if (storedLanguage && (storedLanguage === 'en' || editionsConfig.codes.includes(storedLanguage) || editions.some(item => item.kind === 'posts'))) {
    languageLinks[toPublicPath('/blog')] = '/' + storedLanguage + '/blog'
  }
  const scope = !studioPreview && editionsConfig.widget && translation?.enabled ? requestHeaders.get(TRANSLATION_SCOPE_HEADER) : null
  const translationCookie = scope === 'public' || scope === 'guest' ? cookieStore.get('googtrans')?.value : undefined
  const requestedTarget = translationTarget(translationCookie)
  const allowWidget = !storedLanguage || (storedLanguage === requestedTarget && translation?.settings.translate_gaps !== false)
  const target = allowWidget && offeredTranslationLanguages(translation?.settings.languages).includes(requestedTarget) ? requestedTarget : ''
  const translated = scope === 'public' && target ? translatedDirection(translationCookie) : null
  const documentLanguage = languageTag(storedLanguage || (translated && target) || locale)
  const direction = dirOf(documentLanguage)
  const design = resolveUnifiedTheme(site)
  const fonts = { ...defaultSiteFonts(locale), ...(site.fonts || {}) }
  const light = design.lightColors
  // Readable derivatives of the owner's accent: ink on it, and the shade of it that reads as text on the page.
  const inks = {
    '--site-on-accent': readableInk(design.colors.accent), '--site-accent-ink': textShade(design.colors.accent, [design.colors.background, design.colors.surface]),
    ...(light ? { '--site-light-on-accent': readableInk(light.accent), '--site-light-accent-ink': textShade(light.accent, [light.background, light.surface]) } : {}),
  }
  const designId = resolveCodeThemeId(site)
  const tokens = {
    ...inks,
    ...(designId === 'mobocom-nova' ? { '--nv-max': (site.novaWidth ?? novaFrame.initial) + 'px' } : {}),
    '--site-section-spacing': sectionSpacingScales[site.sectionSpacing ?? 'standard'],
    '--site-bg': design.colors.background, '--site-surface': design.colors.surface, '--site-accent': design.colors.accent, '--site-text': design.colors.text, '--site-muted': design.colors.muted, '--site-border': design.colors.border, '--site-radius': `${design.radius}px`,
    '--site-font-body': fonts.body, '--site-font-heading': fonts.heading,
    '--site-font-body-choice': site.fonts?.body?.trim() || 'initial',
    ...(light ? {
      '--site-light-bg': light.background, '--site-light-surface': light.surface, '--site-light-accent': light.accent, '--site-light-text': light.text, '--site-light-muted': light.muted, '--site-light-border': light.border,
    } : {}),
  } as CSSProperties
  if (design.extends === 'orbital') Object.assign(tokens, { '--orbital-blue': design.colors.accent, '--hp-radius': `${design.radius}px`, ...(theme === 'dark' ? { '--orbital-bg': design.colors.background, '--orbital-surface': design.colors.surface, '--orbital-text': design.colors.text, '--orbital-muted': design.colors.muted, '--orbital-border': design.colors.border } : {}) })
  return { documentLanguage, scope, direction, translated, locale, theme, designId, extensions, lowDataEnabled,
    studioPreview, studioTheme, tokens, fonts, locales, nonce, packages, site, siteClosed, previewSection,
    jsonLd, forwarderPolicy, entries, routeAliases, routing, sectionNames, target, storedLanguage, languageLinks,
    editionsConfig, musicOn, siteCode, templateUntil }
}

type LayoutData = Awaited<ReturnType<typeof layoutData>>

function documentHead(page: LayoutData, requestHeaders: Awaited<ReturnType<typeof headers>>) {
  const { locale, fonts, studioTheme, locales, nonce, packages, site } = page
  return <>
        {locale === 'fa' && fonts.body === defaultSiteFonts('fa').body && <link rel="preload" as="font" href="/fonts/1abbc144918f74fd-s.p.woff2" type="font/woff2" crossOrigin="anonymous" />}
        {!studioTheme && locales.length > 1 && !requestHeaders.has(PUBLICATION_LOCALE_HEADER) && <script nonce={nonce} dangerouslySetInnerHTML={{ __html: deviceLocaleBootstrap }} />}
        {packages?.css ? <style data-packages dangerouslySetInnerHTML={{ __html: packages.css }} /> : null}
        {site.customCss?.trim() ? <style data-site-custom dangerouslySetInnerHTML={{ __html: safeCustomCss(site.customCss) }} /> : null}
  </>
}

function MaintenanceNotices({ page: { siteClosed, previewSection } }: { page: LayoutData }) {
  return <>
        {siteClosed ? <div className="mnt-preview" role="status">سایت در حالت تعمیر است و فقط شما و افراد مجاز آن را می‌بینید. <Link href="/admin/maintenance" prefetch={false}>مدیریت</Link></div> : null}
        {previewSection ? <div className="mnt-preview" role="status">بخش «{previewSection.label}» در حالت تعمیر است؛ بازدیدکنندگان اعلان به‌روزرسانی را می‌بینند و فقط شما و مدیران این بخش آن را می‌بینید.<Link href="/admin/maintenance" prefetch={false}>تنظیم</Link></div> : null}
  </>
}

function documentAttributes(page: LayoutData) {
  const { scope, direction, translated, locale, theme, designId, extensions, lowDataEnabled, studioPreview, studioTheme, tokens } = page
  return {
    'data-scroll-behavior': 'smooth', translate: scope === 'public' ? undefined : 'no' as const,
    dir: direction, 'data-source-language': translated ? locale : undefined, 'data-translated': translated || undefined,
    'data-theme': theme, 'data-design': designId, 'data-vip': pathDisabled('/vip', extensions) ? 'off' : undefined,
    'data-low-data': lowDataEnabled ? 'on' : undefined, 'data-studio-preview': studioPreview ? 'on' : undefined,
    'data-studio-theme': studioTheme?.id, style: tokens,
  }
}
