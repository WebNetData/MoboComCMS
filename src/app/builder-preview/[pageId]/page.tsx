import '@/app/ticket-center.css'
import '@/app/celebrities.css'
import '@/app/community.css'
import '@/app/journal-design.css'
import '@/app/journal-post-styles.css'
import '@/app/shipping.css'
import '@/app/journal-liona.css'
import '@/app/store-pro.css'
import '@/app/store-shop.css'
import '@/app/store-cards.css'
import '@/app/marketplace.css'
import type { Metadata } from 'next'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/modules/identity/auth'
import {
  canPreviewBuilder, resolveComparisonDoc, resolvePreviewSnapshot, resolvePreviewTarget, validPreviewPageId,
} from '@/modules/site/server/builder-preview-admin'
import DesignSurface from '@/components/content/builder/DesignSurface'
import BuilderRenderer from '@/components/content/builder/BuilderRenderer'
import { docHasSlotWidget } from '@/modules/site/domain/builder'
import BrowsePreview from './BrowsePreview'
import { BROWSE_PAGES, isHistorySurface, isBrowseSurface, isBusinessSurface, isScopedBrowse, ownerSurfaceDoc } from '@/modules/site/domain/builder-surfaces'
import { MusicHistoryPreview } from '@/app/music/history/HistoryView'
import { CinemaHistoryPreview } from '@/app/cinema/history/HistoryView'
import { businessDesignAvailable, historyDesignAvailable, promptDesignAvailable, publicProfilesAvailable } from '@/modules/site/server/builder-surfaces'
import { CommunityPostPreview } from '@/modules/community/server/pages/feed'
import { PromptTemplatePreview } from '@/app/prompts/templates/[slug]/PromptTemplateView'
import { BusinessProfilePreview } from '@/app/businesses/[slug]/BusinessProfileView'
import { BusinessActivityPreview } from '@/app/businesses/activity/BusinessActivityView'
import SectionThemeScope from '@/components/site/SectionThemeScope'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import businessStyles from '@/components/businesses/BusinessExperience.module.css'
import { THEME_TYPE_LABELS } from '@/modules/site/domain/theme-templates'
import DashboardHome from '@/app/dashboard/OverviewHome'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import DashboardDesign from '@/app/dashboard/DesignView'
import TitlePage from '@/app/cinema/[slug]/detail-view'
import CelebrityPage from '@/app/celebrities/[slug]/detail-view'
import { ProfilePage } from '@/modules/community/server/pages/profile'
import StudioPage from '@/app/studios/[id]/detail-view'
import StudioReviewsPage from '@/app/studios/[id]/reviews/detail-view'
import TrackPage from '@/app/music/track/[slug]/detail-view'
import AlbumPage from '@/app/music/album/[slug]/detail-view'
import GamePage from '@/app/games/[slug]/detail-view'
import SoftwarePage from '@/app/software/[slug]/detail-view'
import HomeView from '@/modules/site/server/pages/home/page'
import NotFoundView from '@/app/NotFoundView'
import SearchView from '@/app/search/SearchView'
import ProductsPage from '@/modules/catalog/server/pages/products/page'
import { availableArchives } from '@/modules/site/server/preview-samples'
import { isDetailTemplate, previewQuery, searchPreviewQuery, selectArchive } from '@/modules/site/domain/preview-samples'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { isModuleEnabled } from '@/extensions/server/modules'
import BlogPage from '@/modules/site/server/pages/blog/page'
import PostPage from '@/modules/site/server/pages/blog/[slug]/page'
import ProductPage from '@/modules/catalog/server/pages/products/[slug]/page'
import CustomPage from '@/modules/site/server/pages/p/[slug]/page'
import { ThemePageView } from '@/modules/site/server/pages/section/page'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import { setPreviewAudience, setPreviewTime } from '@/modules/site/server/builder-audience'
import BuilderPreviewClient from '@/components/content/builder/BuilderPreviewClient'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Builder preview', referrer: 'no-referrer', robots: { index: false, follow: false } }

/**
 * Live preview for the page builder. It lives OUTSIDE /admin on purpose: the admin
 * layout is a client component that renders a loading screen until the session is
 * known, so a preview nested there never reached the browser as server HTML and
 * its editor bridge never ran. Access is still limited to admins who may edit the
 * page (checked server-side below).
 */
const PREVIEW_CSS = `
body{cursor:default}
[data-sid]{outline:1px dashed transparent;outline-offset:-2px;transition:outline-color .12s ease}
[data-sid]:hover{outline-color:#48b8ff}
[data-cid]:hover{outline:1px dashed #f5b942;outline-offset:-1px}
[data-bid]{position:relative}
[data-bid]:hover{outline:2px dashed #34bfa0;outline-offset:3px}
.is-bld-selected{outline:2px solid #48b8ff!important;outline-offset:2px}
[data-bid][draggable=true],[data-sid][draggable=true]{cursor:grab}
body.bld-dragging,body.bld-dragging *{cursor:grabbing!important}
.bld-dline{position:absolute;left:0;right:0;height:3px;background:#48b8ff;border-radius:2px;pointer-events:none;z-index:60;box-shadow:0 0 0 1px #0d1d2e88}
.bld-section-over{outline:3px solid #f5b942!important;outline-offset:-3px}
.bld-section-before{box-shadow:inset 0 4px 0 #48b8ff}
.bld-section-after{box-shadow:inset 0 -4px 0 #48b8ff}
.bld-empty-drop{position:fixed;inset:1rem;z-index:80;display:grid;place-items:center;border:3px dashed #48b8ff;border-radius:22px;background:#0d1d2ee6;color:#cfe4f7;font:600 18px/1.8 system-ui,sans-serif;pointer-events:none}
.bp-note{max-width:42rem;margin:4rem auto;padding:1.5rem;border:1px solid #29445f;border-radius:16px;background:#0d1d2e;color:#cfe4f7;font:15px/1.8 system-ui,sans-serif;text-align:center}
`

type PreviewParams = {
  audience?: string | string[]
  displayAt?: string | string[]
  savedOnly?: string; sample?: string | string[]
  compare?: string; baseRevision?: string; draftVersion?: string; historyVersion?: string
}

export default async function BuilderPreviewRoute({ params, searchParams }: { params: Promise<{ pageId: string }>; searchParams: Promise<PreviewParams> }) {
  const [{ pageId }, session] = await Promise.all([params, getServerSession(authOptions)])
  const userId = Number((session?.user as { id?: string | number } | undefined)?.id)
  const allowed = validPreviewPageId(pageId) && await canPreviewBuilder(pageId, userId)

  let body
  if (!allowed) {
    body = <div className="bp-note">پیش‌نمایش در دسترس نیست — با حساب مدیر مجاز وارد شوید.<br />Preview unavailable — sign in with an authorized admin account.</div>
  } else {
    const query = await searchParams
    const audience = setPreviewAudience(query.audience)
    const displayAt = setPreviewTime(query.displayAt)
    if (query.compare !== undefined) {
      const snapshot = await resolveComparisonDoc(pageId, userId, query.compare, query.baseRevision, query.draftVersion, query.historyVersion)
      if (!snapshot) return <p>نسخه تغییر کرده یا در دسترس نیست. / Version changed or unavailable.</p>
      const target = await resolvePreviewTarget(pageId, query.sample)
      if (target.kind === 'missing') return <p>صفحه در دسترس نیست. / Page unavailable.</p>
      return <>
        <span hidden data-builder-comparison={snapshot.side} data-preview-audience={audience ?? ''} data-preview-time={displayAt} />
        <style dangerouslySetInnerHTML={{ __html: PREVIEW_CSS }} />
        {await renderPreview(pageId, snapshot.doc, target, query.sample)}
      </>
    }
    const [snapshot, target] = await Promise.all([
      resolvePreviewSnapshot(pageId, userId, query.savedOnly === '1'), resolvePreviewTarget(pageId, query.sample),
    ])
    body = <>
      {await renderPreview(pageId, snapshot.doc, target, query.sample)}
      <span hidden data-preview-page={pageId} data-preview-audience={audience ?? ''} data-preview-time={displayAt} data-preview-revision={snapshot.revision} data-preview-version={snapshot.version} />
    </>
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PREVIEW_CSS }} />
      {body}
      {allowed && <BuilderPreviewClient pageId={pageId} empty={{ fa: 'اینجا رها کنید تا اولین بخش ساخته شود', en: 'Drop here to create the first section' }} />}
    </>
  )
}

async function renderPreview(
  pageId: string, doc: BuilderPreview['doc'], target: Awaited<ReturnType<typeof resolvePreviewTarget>>, sample: PreviewParams['sample'],
) {
  let body

  const preview: BuilderPreview = { pageId, doc }
  switch (target.kind) {
    case 'template': return renderTemplate(pageId, doc, target, sample)
    case 'home':
      body = <HomeView preview={preview} />
      break
    case 'blog':
      body = <BlogPage searchParams={Promise.resolve({})} preview={preview} />
      break
    case 'post':
      body = <PostPage params={Promise.resolve({ slug: target.slug })} preview={preview} />
      break
    case 'product':
      body = <ProductPage params={Promise.resolve({ slug: target.slug })} preview={preview} />
      break
    case 'page':
      body = <CustomPage params={Promise.resolve({ slug: target.slug })} preview={preview} />
      break
    default:
      body = <div className="bp-note">این صفحه پیدا نشد — ابتدا محتوا را ذخیره کنید.<br />Page not found — save the entry first.</div>
  }
  return body
}

async function renderTemplate(pageId: string, doc: BuilderPreview['doc'], target: Extract<Awaited<ReturnType<typeof resolvePreviewTarget>>, {kind: 'template'}>, choice: PreviewParams['sample']) {
  const preview: BuilderPreview = { pageId, doc }
  let body
  const { meta, sample } = target
  const withTemplate: BuilderPreview = { pageId, doc, template: { id: meta.id, type: meta.type, doc } }
  const none = (fa: string, en: string) => <div className="bp-note">{fa}<br />{en}</div>
  if (meta.type === 'not-found') return <NotFoundView preview={withTemplate} />
  if (meta.type === 'search' && !(await closedSectionPlugins()).has('search') && await isModuleEnabled('search')) {
    return <SearchView preview={withTemplate} searchParams={Promise.resolve({ q: searchPreviewQuery(choice) })} />
  }
  if (meta.type === 'archive') {
    const current = selectArchive(await availableArchives(meta), choice)
    if (current?.section === 'blog') {
      return <BlogPage preview={withTemplate} searchParams={Promise.resolve({ page: '1', category: current.slug })} />
    }
    if (current?.section === 'shop') {
      return <ProductsPage preview={withTemplate} searchParams={Promise.resolve({ sort: 'cheap', category: current.slug })} />
    }
  }
  if (meta.type === 'surface' && isBrowseSurface(meta.surface)) {
    const { section } = BROWSE_PAGES[meta.surface]
    if ((!isScopedBrowse(meta.surface) || sample) && !(await closedSectionPlugins()).has(section) && await isModuleEnabled(section)) {
      const q = typeof choice === 'string' && choice.trim() ? previewQuery(choice) : undefined
      return <BrowsePreview surface={meta.surface} preview={withTemplate} q={q} sample={sample ?? undefined} />
    }
  }
  if (meta.type === 'surface' && isHistorySurface(meta.surface)) {
    if (!await historyDesignAvailable(meta.surface)) return none('بخش رسانه در دسترس نیست.', 'This media section is unavailable.')
    return meta.surface === 'music-history'
      ? <MusicHistoryPreview preview={withTemplate} />
      : <CinemaHistoryPreview preview={withTemplate} />
  }
  const business = meta.type === 'surface' && isBusinessSurface(meta.surface)
  if (business && await businessDesignAvailable()) {
    const view = meta.surface === 'business-activity'
      ? <BusinessActivityPreview preview={withTemplate} />
      // A listing can disappear between selecting the sample and reading its guest view.
      : sample && target.businessId && await BusinessProfilePreview({ slug: sample, businessId: target.businessId, preview: withTemplate })
    if (view) {
      const [site, appearance] = await Promise.all([getPublicSiteConfig(), getServerTheme()])
      return <SectionThemeScope target="businesses" site={site} appearance={appearance} className={businessStyles.themeScope}>
        {view}
      </SectionThemeScope>
    }
  }
  const post = meta.type === 'surface' && meta.surface === 'community-post'
  const prompt = meta.type === 'surface' && meta.surface === 'prompt-template'
  if (sample && target.entryId) {
    if (post && await publicProfilesAvailable()) {
      const view = await CommunityPostPreview({ id: target.entryId, preview: withTemplate })
      if (view) return view
    }
    if (prompt && await promptDesignAvailable()) {
      const view = await PromptTemplatePreview({ slug: sample, templateId: target.entryId, preview: withTemplate })
      if (view) return <div data-public-section="prompts">{view}</div>
    }
  }
  const missingEntry = business || post || prompt || (!sample && isDetailTemplate(meta.type) && meta.surface !== 'dashboard' && meta.surface !== 'account')
  if (missingEntry || meta.type === 'archive' || meta.type === 'search') {
    // Keep an editable canvas even without a public sample. Avoid querying an unrelated item.
    const locale = await getServerLocale()
    const title = THEME_TYPE_LABELS[meta.type][locale]
    const content = missingEntry
      ? none('نمونه‌ای با شرایط این قالب در دسترس نیست. انتخاب نمونه، شرط‌های نمایش و وضعیت انتشار را بررسی کنید.', 'No public sample matches this design. Check your selection, display rules and publication status.')
      : none('در حال حاضر نمونه‌ای از این بخش برای نمایش در دسترس نیست.', 'No public listing is currently available for this design.')
    if (!doc) return content
    const design = ownerSurfaceDoc(doc)
    return <div className="br-surface" data-frame-preview={meta.type}>
      <BuilderRenderer doc={design} locale={locale} preview values={{ title }} slots={{ 'surface-content': content }} />
      {!docHasSlotWidget(design, 'surface-content') && content}
    </div>
  }
  if (meta.type === 'surface') {
    const props = { params: Promise.resolve({slug: sample || ''}), preview: withTemplate }
    body = meta.surface === 'account' ? <DesignSurface design={{surface:'account',entryId:0,preview:withTemplate}} locale={await getServerLocale()}><DashboardHome /></DesignSurface>
      : meta.surface === 'dashboard' ? <DashboardDesign preview={withTemplate} />
      : meta.surface === 'content-page' ? <CustomPage {...props} samplePageId={target.contentPageId} />
      : meta.surface === 'member-profile' ? target.memberId && <ProfilePage username={sample || ''} memberId={target.memberId} preview={withTemplate} />
      : meta.surface === 'celebrity' ? <CelebrityPage {...props} />
      : meta.surface === 'studio' ? <StudioPage params={Promise.resolve({ id: sample || '' })} preview={withTemplate} />
      : meta.surface === 'studio-reviews' ? <StudioReviewsPage params={Promise.resolve({ id: sample || '' })} searchParams={Promise.resolve({})} preview={withTemplate} />
      : meta.surface === 'movie' || meta.surface === 'series' ? <TitlePage {...props} />
      : meta.surface === 'track' ? <TrackPage {...props} />
      : meta.surface === 'album' ? <AlbumPage {...props} />
      : meta.surface === 'game' ? <GamePage {...props} /> : <SoftwarePage {...props} />
  }
  else if (meta.type === 'page') body = <ThemePageView meta={meta} doc={doc} preview={preview} />
  else if (meta.type === 'header' || meta.type === 'footer') body = <HomeView preview={withTemplate} />
  else if (sample && meta.type === 'single-post') body = <PostPage params={Promise.resolve({ slug: sample })} preview={withTemplate} />
  else if (sample && meta.type === 'single-product') body = <ProductPage params={Promise.resolve({ slug: sample })} preview={withTemplate} />
  return body
}
