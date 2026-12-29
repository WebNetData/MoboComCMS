import PdfDownload from '@/components/content/PdfDownload'
import { contentRouteParams } from '@/shared/routing/params'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { db } from '@/platform/database/prisma'
import { pageDescription } from '@/modules/site/server/page-description'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import { cleanRichText } from '@/shared/content/sanitize'
import { formShortcodes } from '@/modules/forms/domain/embed'
import { breadcrumbJsonLd, pageMeta, siteBase } from '@/modules/site/server/seo'
import TitleCover from '@/components/content/TitleCover'
import ArticleToc from '@/components/ArticleToc'
import Link from '@/components/AppLink'
import { getPageLayout } from '@/modules/site/server/page-layout'
import { attachedPageForm } from '@/modules/site/server/page-form'
import PublicForm from '@/components/site/PublicForm'
import DesignSurface from '@/components/content/builder/DesignSurface'
import BuilderRenderer from '@/components/content/builder/BuilderRenderer'
import { editableFor, isPreview, resolveBuilderDoc, type BuilderPreview } from '@/modules/site/server/builder-preview'
import { ThemeFooter, ThemeHeader } from '@/components/content/builder/ThemeChrome'
import { safeJsonLd } from '@/shared/seo/json-ld'
import PublicationLanguages from '@/components/site/PublicationLanguages'
import { translationLinks } from '@/modules/content/server/translations/public'
import { publicationAlternates } from '@/modules/content/domain/publication-locales'
import { contentPath } from '@/shared/routing/aliases'
import { loadRouteAliases } from '@/modules/site/server/routes'
import { publicBlocksHtml as pageBlocksHtml } from '@/modules/editor/server/documents'
import { withTextDirections } from '@/modules/editor/domain/rich-text'
import AboutTemplate from '@/components/site/company/AboutTemplate'
import ContactTemplate from '@/components/site/company/ContactTemplate'
import LegalTemplate from '@/components/site/company/LegalTemplate'


/** The other published pages laid out as legal documents (terms, privacy, refunds…), for «اسناد مرتبط». */
async function legalDocuments(id: number) {
  const layouts = await db.setting.findMany({ where: { key: { startsWith: 'page.layout.' }, value: { contains: '"companyPanel":"legal"' } }, select: { key: true } }).catch(() => [])
  const ids = layouts.map((row) => Number(row.key.slice('page.layout.'.length))).filter((other) => Number.isSafeInteger(other) && other !== id)
  if (!ids.length) return []
  return db.page.findMany({ where: { id: { in: ids }, status: 'PUBLISHED' }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { slug: true, title: true }, take: 8 }).catch(() => [])
}

export async function generateMetadata({ params: paramsPromise }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const params = await contentRouteParams(paramsPromise)
  const page = await db.page.findUnique({ where: { slug: params.slug } }).catch(() => null)
  if (!page || page.status !== 'PUBLISHED') return { title: 'Not found', robots: { index: false, follow: false } }
  const locale = await getServerLocale()
  const isFa = locale === 'fa'
  const title = isFa ? page.title : page.titleEn || page.title
  await loadRouteAliases()
  const [layout, translations] = await Promise.all([getPageLayout(page.id), translationLinks('pages', page.id)])
  return pageMeta({
    languagePaths: publicationAlternates(contentPath('page', page.slug), translations),
    title,
    description: await pageDescription(page, locale, layout.companyPanel, layout.cover),
    path: `/p/${page.slug}`,
    locale,
    image: layout.cover || undefined,
  })
}

export default async function CustomPage({ params: paramsPromise, preview, samplePageId }: { params: Promise<{ slug: string }>; preview?: BuilderPreview; samplePageId?: number }) {
  const [page, locale, theme, requestHeaders, navPages] = await Promise.all([
    contentRouteParams(paramsPromise).then(({ slug }) => db.page.findUnique({ where: { slug } })),
    getServerLocale(), getServerTheme(), headers(),
    db.page.findMany({ where: { status: 'PUBLISHED', showInNav: true }, orderBy: { sortOrder: 'asc' }, select: { slug: true, title: true, titleEn: true } }).catch(() => []),
  ])
  const isFa = locale === 'fa'
  // A template preview may only use the published page selected in its sample list.
  if (!page || (preview?.template && page.id !== samplePageId)) notFound()
  if (page.status !== 'PUBLISHED' && (preview?.template || preview?.pageId !== String(page.id))) notFound()
  const [layout, builderDoc, written, base, translations] = await Promise.all([
    getPageLayout(page.id), resolveBuilderDoc(preview, String(page.id)), pageBlocksHtml(page), siteBase(),
    isPreview(preview) ? {} : translationLinks('pages', page.id),
  ])
  const [attachedForm, related] = await Promise.all([
    attachedPageForm(layout), layout.companyPanel === 'legal' ? legalDocuments(page.id) : [],
  ])

  const title = isFa ? page.title : page.titleEn || page.title
  // A page written in blocks is rendered from its document; the HTML built there has every value escaped and is not passed through the HTML cleaner.
  // A form shortcode in the text becomes a placeholder the page mounts the live form into.
  const blocks = written === null ? null : formShortcodes(written)
  const content = blocks === null ? formShortcodes(cleanRichText(isFa ? page.content : page.contentEn || page.content)) : ''
  const crumbsLd = breadcrumbJsonLd(base, [
    { name: isFa ? 'خانه' : 'Home', path: '/' },
    { name: title, path: `/p/${page.slug}` },
  ])

  const chromeContext = { route: 'page' } as const
  // A design template (about, contact or legal; chosen in Pages admin) lays out the page's own text and form itself.
  const values = { title, url: `/p/${page.slug}`, cover: layout.cover }
  const template = layout.companyPanel
  const templateBody = blocks ?? (content ? withTextDirections(content) : '')
  const hasLegacy = template === 'none' && (!!content || !!attachedForm)
  return (
    <>
      <ThemeHeader context={chromeContext} choice={builderDoc?.layout?.header} theme={theme} locale={locale} navPages={navPages} breadcrumbs={[{ label: isFa ? 'خانه' : 'Home', href: '/' }, { label: title }]} preview={preview} />
      {/* Browsers hide the nonce attribute after parsing; its .nonce property still matches CSP. */}
      <script nonce={requestHeaders.get('x-nonce') || undefined} suppressHydrationWarning type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(crumbsLd) }} />
      <main>
        <PublicationLanguages paths={translations} current="fa" />
        <DesignSurface design={{ surface: 'content-page', entryId: page.id, values, preview }} locale={locale}>
          {template === 'about' && <AboutTemplate title={title} body={templateBody} />}
          {template === 'contact' && <ContactTemplate title={title} body={templateBody} form={attachedForm} />}
          {template === 'legal' && <LegalTemplate title={title} body={templateBody} updatedAt={page.updatedAt} related={related} />}
          {template !== 'none' ? null : layout.pageTitle === 'show' ? <TitleCover cover={layout.cover} eyebrow={<span>{isFa ? 'راهنما و اطلاعات' : 'Resources & information'}</span>} title={title} /> : <h1 className="sr-only">{title}</h1>}
          {builderDoc && <BuilderRenderer doc={builderDoc} entryValues={values} locale={locale} preview={isPreview(preview)} editable={editableFor(preview, String(page.id))} />}
          {template === 'none' && blocks !== null && <div className="mcb-document container page-main" dangerouslySetInnerHTML={{ __html: blocks }} />}
          {hasLegacy && (
            <div className={`container page-main content-surface managed-page managed-page-${layout.pageLayout} covered-page-body`}>
              <div className={layout.pageLayout === 'sidebar' ? 'article-layout' : 'managed-page-body'}>
                <div>{content && <article id="article-body" className={`content-reading prose ${layout.pageFrame === 'plain' ? 'content-unframed' : ''}`} dangerouslySetInnerHTML={{ __html: withTextDirections(content) }} />}{attachedForm && <div className="mt-8"><PublicForm {...attachedForm} /></div>}</div>
                {layout.pageLayout === 'sidebar' && <div className="content-sidebar"><ArticleToc />{navPages.length > 0 && <aside className="toc"><h2 className="toc-title">{isFa ? 'بیشتر بخوانید' : 'Explore more'}</h2>{navPages.filter(p => p.slug !== page.slug).map(p => <Link className="content-sidebar-link" key={p.slug} href={`/p/${p.slug}`}>{isFa ? p.title : p.titleEn || p.title}</Link>)}</aside>}</div>}
              </div>
            </div>
          )}
        </DesignSurface>
      </main>
      <div className="container content-pdf-actions"><PdfDownload item={`page:${page.id}`}/></div>
      <ThemeFooter context={chromeContext} choice={builderDoc?.layout?.footer} locale={locale} navPages={navPages} preview={preview} />
    </>
  )
}
