import { englishLabel } from '@/i18n/navigation-labels'
import Link from '@/components/AppLink'
import { sectionName } from '@/modules/site/server/section-seo'
import SiteHeader from '@/components/SiteHeader'
import LionaHome, { LionaGrid, type LionaCategory, type LionaData, type LionaStory } from '@/components/journal/LionaHome'
import { db } from '@/platform/database/prisma'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import { dict } from '@/i18n/config'
import { categoryFilter } from '@/modules/site/server/categories'
import { categoryDescendants, categoryLineage, postCategories } from '@/modules/site/domain/categories'
import { richTextToPlain } from '@/shared/content/sanitize'
import BuilderRenderer from '@/components/content/builder/BuilderRenderer'
import ThemeFrame from '@/components/content/builder/ThemeFrame'
import { ThemeFooter, ThemeHeader } from '@/components/content/builder/ThemeChrome'
import { editableFor, isPreview, resolveBuilderDoc, type BuilderPreview } from '@/modules/site/server/builder-preview'
import { resolvePlacedPage } from '@/modules/site/server/theme-templates'
import { requireModule } from '@/extensions/server/modules'
import SectionBarSlot from '@/components/site/SectionBarSlot'
import { getJournalSettings } from '@/modules/journal/server/admin'
import { livePostWhere } from '@/modules/journal/domain/journal'
import { railOrder } from '@/shared/section-layout'
import LiveSearchInput from '@/components/search/LiveSearchInput'
import { getPublicSiteConfig } from '@/modules/site/config/store'
import { resolveCodeThemeId } from '@/themes/runtime'
import { resolveJournalLayout } from '@/themes/section-compositions'
import { Icon } from '@/components/media/PortalIcons'
import JournalPagination from '@/components/journal/JournalPagination'
import JournalThemeScope from '@/components/journal/JournalThemeScope'
import { journalBrowseUrl, journalPagination } from '@/modules/journal/domain/pagination'
import { pictureOf } from '@/modules/identity/domain/picture'
import { audienceClause } from '@/modules/account/server/item-audience'

const FALLBACK = '/images/journal-editorial-fallback.webp'
/** Badge colours for the journal's main categories (Liona palette). */
const CATEGORY_COLORS = ['#22b8cf', '#7c3aed', '#e11d48', '#16a34a', '#2563eb', '#d97706', '#c026d3', '#0891b2']

function readingMinutes(text: string | null | undefined) {
  return Math.max(1, Math.round(richTextToPlain(text).split(/\s+/).filter(Boolean).length / 200))
}

export default async function BlogPage({ searchParams: searchParamsPromise, preview }: { searchParams: Promise<{ category?: string; q?: string; page?: string }>; preview?: BuilderPreview }) {
  const searchParams = await searchParamsPromise
  await requireModule('journal')
  const [locale, theme, settings] = await Promise.all([getServerLocale(), getServerTheme(), getJournalSettings()])
  const navPages = await db.page.findMany({ where: { status: 'PUBLISHED', showInNav: true }, orderBy: { sortOrder: 'asc' }, select: { slug: true, title: true, titleEn: true } }).catch(() => [])
  const t = dict(locale)
  const isFa = locale === 'fa'
  // The section's own name (Admin › sections › مجله), not a fixed word: a renamed section reads the same everywhere.
  const section = await sectionName('journal', isFa, { fa: 'مجله', en: 'Magazine' })
  const query = typeof searchParams.q === 'string' ? searchParams.q.trim().slice(0, 120) : ''
  const category = typeof searchParams.category === 'string' ? searchParams.category : ''
  const pageSize = settings.pageSize
  const now = new Date()
  const where = { ...livePostWhere(now), ...(await audienceClause('post')), AND: [await categoryFilter(category)], ...(query ? { OR: [{ title: { contains: query } }, { titleEn: { contains: query } }, { excerpt: { contains: query } }, { excerptEn: { contains: query } }] } : {}) }
  const total = await db.post.count({ where })
  const pagination = journalPagination(total, pageSize, searchParams.page)
  const { skip } = pagination
  const archive = typeof searchParams.page === 'string'
  const isLanding = !category && !query && !archive
  const chromeContext = { route: 'blog' } as const
  if (isLanding) {
    // A theme page placed as the journal landing wins, unless the blog document itself is edited.
    const [placed, blogDoc] = await Promise.all([resolvePlacedPage('blog'), resolveBuilderDoc(preview, 'blog')])
    const useBlogDoc = !placed || preview?.pageId === 'blog'
    const builderDoc = useBlogDoc ? blogDoc : placed.doc
    const docPageId = useBlogDoc ? 'blog' : placed.meta.id
    if (builderDoc) {
      return (
        <>
          <ThemeHeader
            context={chromeContext} choice={builderDoc.layout?.header} theme={theme} locale={locale} navPages={navPages} preview={preview}
            fallback={<div className="journal-header-shell"><SiteHeader theme={theme} navPages={navPages} /></div>}
          />
          <SectionBarSlot section="blog" />
          <JournalThemeScope appearance={theme}>
            <main className="journal-page journal-liona">
              <BuilderRenderer doc={builderDoc} locale={locale} preview={isPreview(preview)} editable={editableFor(preview, docPageId)} />
            </main>
          </JournalThemeScope>
          <ThemeFooter context={chromeContext} choice={builderDoc.layout?.footer} locale={locale} navPages={navPages} preview={preview} />
        </>
      )
    }
  }
  const browseUrl = (cat = category, page = 1) => journalBrowseUrl({ category: cat, query, page, archive: true })
  const include = { category: true, categories: { include: { category: true } }, author: { select: { name: true, telegramPhoto: true, userProfile: { select: { avatar: true } } } } } as const
  const [cats, listed, pool, Journal] = await Promise.all([
    db.postCategory.findMany({ orderBy: { name: 'asc' } }),
    isLanding ? Promise.resolve([]) : db.post.findMany({ where, take: pageSize, skip, orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }], include }),
    isLanding ? db.post.findMany({ where: livePostWhere(now), take: 60, orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }], include }) : Promise.resolve([]),
    getPublicSiteConfig().then(site => resolveJournalLayout(resolveCodeThemeId(site))),
  ])
  type Story = typeof pool[number]

  // Root categories carry a colour (by position) used for their badges, circles and chips.
  const byId = new Map(cats.map((c) => [c.id, c]))
  const rootOf = (id: number) => {
    let node = byId.get(id)
    for (let guard = 0; node?.parentId && byId.has(node.parentId) && guard < 30; guard++) node = byId.get(node.parentId)
    return node
  }
  const roots = cats.filter((c) => !c.parentId)
  const rootCounts = new Map<number, number>()
  await Promise.all(roots.map(async (root) => {
    const ids = categoryDescendants(cats, root.id)
    rootCounts.set(root.id, await db.post.count({ where: { ...livePostWhere(now), OR: [{ categoryId: { in: ids } }, { categories: { some: { categoryId: { in: ids } } } }] } }))
  }))
  const ordered = [...roots].sort((a, b) => (rootCounts.get(b.id) || 0) - (rootCounts.get(a.id) || 0))
  const categoryOf = (c: { id: number; name: string; nameEn: string; slug: string }): LionaCategory => {
    const root = rootOf(c.id) || c
    const index = Math.max(0, ordered.findIndex((r) => r.id === root.id))
    return { id: c.id, name: isFa ? c.name : c.nameEn || englishLabel(c.name), slug: c.slug, color: CATEGORY_COLORS[index % CATEGORY_COLORS.length], count: rootCounts.get(c.id) || 0, href: browseUrl(c.slug, 1) }
  }
  const fmt = (d: Date) => new Date(d).toLocaleDateString(isFa ? 'fa-IR' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  const story = (post: Story): LionaStory => {
    const first = postCategories(post)[0]
    return {
      id: post.id, slug: post.slug, title: isFa ? post.title : post.titleEn || post.title,
      excerpt: richTextToPlain(isFa ? post.excerpt : post.excerptEn || post.excerpt, 160), cover: post.cover || FALLBACK,
      date: fmt(post.publishedAt), minutes: readingMinutes(isFa ? post.content : post.contentEn || post.content), views: post.views,
      author: post.author?.name || '', authorAvatar: pictureOf(post.author), category: first ? categoryOf(first) : null,
    }
  }
  const currentCategory = cats.find((c) => c.slug === category)
  const searchForm = <form action="/blog" className="lh-search" role="search">
    {!isLanding && <input type="hidden" name="page" value="1" />}
    {category && <input type="hidden" name="category" value={category} />}
    <LiveSearchInput key={query} action="/blog" defaultValue={query} placeholder={isFa ? 'جست‌وجو در مجله…' : 'Search the journal…'} />
    <button type="submit" aria-label={isFa ? 'جست‌وجو' : 'Search'}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg></button>
  </form>

  const journalProps = {
    fa: isFa, section, total, search: searchForm, empty: t.noPosts, order: railOrder(settings.rails),
    topics: [
      { href: browseUrl('', 1), label: t.allCategories, active: !category },
      ...ordered.map(c => ({ href: browseUrl(c.slug, 1), label: isFa ? c.name : c.nameEn || englishLabel(c.name), active: c.slug === category })),
    ],
  }
  let body: React.ReactNode
  if (isLanding) {
    const stories = pool.map(story)
    // Hand out stories section by section; a small journal wraps around rather than leaving holes.
    let cursor = 0
    const take = (count: number) => {
      if (!stories.length) return []
      const out: LionaStory[] = []
      for (let i = 0; i < count && i < stories.length; i++) out.push(stories[(cursor + i) % stories.length])
      cursor += out.length
      return out
    }
    const categoriesUi = ordered.filter((c) => (rootCounts.get(c.id) || 0) > 0).map(categoryOf).slice(0, 12)
    const storiesIn = async (rootId: number, count: number) => (await db.post.findMany({
      where: { ...livePostWhere(now), OR: [{ categoryId: { in: categoryDescendants(cats, rootId) } }, { categories: { some: { categoryId: { in: categoryDescendants(cats, rootId) } } } }] },
      take: count, orderBy: [{ views: 'desc' }, { publishedAt: 'desc' }], include,
    })).map(story)
    // Editors can pin the block categories; otherwise the busiest ones are used.
    const pinned = settings.blockCategoryIds.map((id) => ordered.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c).map(categoryOf)
    const busiest = pinned.length ? pinned : categoriesUi.slice(0, 3)
    const picks = async (ids: number[]) => {
      if (!ids.length) return []
      const rows = await db.post.findMany({ where: { id: { in: ids }, ...livePostWhere(now) }, include })
      const byPost = new Map(rows.map((row) => [row.id, row]))
      return ids.map((id) => byPost.get(id)).filter((row): row is Story => !!row).map(story)
    }
    const [heroPicks, editorPicks] = await Promise.all([picks(settings.heroIds), picks(settings.editorIds)])
    const [blockA, blockB, panelStories] = await Promise.all([
      busiest[0] ? storiesIn(busiest[0].id, 6) : Promise.resolve([]),
      busiest[1] ? storiesIn(busiest[1].id, 6) : Promise.resolve([]),
      busiest[2] ? storiesIn(busiest[2].id, 6) : Promise.resolve([]),
    ])
    const byViews = [...stories].sort((a, b) => b.views - a.views)
    const data: LionaData = {
      hero: heroPicks[0] || take(1)[0], heroList: heroPicks.length ? [...heroPicks.slice(1), ...take(Math.max(0, 5 - heroPicks.length))].slice(0, 4) : take(4), trending: take(4), latestLead: take(1)[0], latestStrip: take(7), latestRound: take(4),
      news: take(3), newsRows: take(6),
      weekly: [
        { key: 'all', label: isFa ? 'همه مطالب' : 'All', stories: stories.slice(0, 6) },
        { key: 'popular', label: isFa ? 'محبوب‌ترین‌ها' : 'Popular', stories: byViews.slice(0, 6) },
        { key: 'old', label: isFa ? 'قدیمی‌ترین‌ها' : 'Oldest', stories: stories.slice(-6).reverse() },
      ],
      archive: take(3),
      categories: categoriesUi,
      blocks: [busiest[0] && { category: busiest[0], stories: blockA }, busiest[1] && { category: busiest[1], stories: blockB }].filter((entry): entry is { category: LionaCategory; stories: LionaStory[] } => !!entry),
      panel: busiest[2] ? { category: busiest[2], stories: panelStories } : null,
      social: editorPicks.length >= 4 ? editorPicks : [...editorPicks, ...(pool.filter((post) => post.featured).length >= 4 ? pool.filter((post) => post.featured).map(story) : byViews).filter((entry) => !editorPicks.some((pick) => pick.id === entry.id))].slice(0, 4),
    }
    body = Journal ? <Journal {...journalProps} title={section} stories={stories} home={data} /> : stories.length ? <><LionaHome data={data} search={searchForm} order={railOrder(settings.rails)} /><section className="container lh-section"><div className="lh-archive-entry"><div><span className="lh-eyebrow">{isFa ? 'ادامهٔ خواندن' : 'Keep reading'}</span><h2>{isFa ? 'همهٔ نوشته‌ها، یک‌جا' : 'Every story, in one place'}</h2><p>{isFa ? `${total.toLocaleString('fa-IR')} مطلب در آرشیو مجله؛ از تازه‌ترین‌ها تا نوشته‌های قدیمی‌تر.` : `${total.toLocaleString('en-US')} stories in the journal archive.`}</p></div><Link href="/blog?page=1" className="lh-btn">{isFa ? 'مشاهدهٔ همهٔ مطالب' : 'Browse all stories'}<Icon name="arrow" size={18} /></Link></div></section></> : <div className="container lh-section"><div className="journal-empty"><p>{t.noPosts}</p></div></div>
  } else {
    const listingTitle = currentCategory ? (isFa ? currentCategory.name : currentCategory.nameEn || englishLabel(currentCategory.name)) : query ? (isFa ? `نتایج جست‌وجوی «${query}»` : `Results for “${query}”`) : (isFa ? 'همهٔ مطالب مجله' : 'All stories')
    body = Journal ? <Journal {...journalProps} title={listingTitle} stories={listed.map(story)}
      pagination={total > 0 && <JournalPagination {...pagination} total={total} category={category} query={query} isFa={isFa} />} />
      : <div className="container lh-section lh-listing" id="journal-results">
      <header className="lh-list-head">
        <nav className="lh-crumbs" aria-label={isFa ? 'مسیر صفحه' : 'Breadcrumb'}>
          <ol>
            <li><Link href="/blog"><Icon name="grid" size={16}/><span>{section}</span></Link></li>
            {currentCategory && <><li className="lh-crumb-separator" aria-hidden="true"><Icon name="arrow" size={13}/></li><li><span aria-current="page">{isFa ? currentCategory.name : currentCategory.nameEn || englishLabel(currentCategory.name)}</span></li></>}
          </ol>
        </nav>
        <h1>{listingTitle}</h1>
        <span>{total.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'مطلب' : 'stories'}</span>
      </header>
      <div className="lh-toolbar is-inline">
        <nav className="lh-chips is-small" aria-label={isFa ? 'موضوعات مجله' : 'Journal topics'}>
          <Link href={browseUrl('', 1)} className={!category ? 'is-active' : ''}>{t.allCategories}</Link>
          {ordered.map((c) => <Link key={c.id} href={browseUrl(c.slug, 1)} className={category === c.slug ? 'is-active' : ''} style={{ '--lh-c': categoryOf(c).color } as React.CSSProperties}>{isFa ? c.name : c.nameEn || englishLabel(c.name)}</Link>)}
        </nav>
        {searchForm}
      </div>
      {listed.length ? <LionaGrid stories={listed.map(story)} /> : <div className="journal-empty"><p>{t.noPosts}</p>{(query || category) && <Link href="/blog">{isFa ? 'بازگشت به همه نوشته‌ها' : 'View all stories'} ↗</Link>}</div>}
      {total > 0 && <JournalPagination {...pagination} total={total} category={category} query={query} isFa={isFa} />}
    </div>
    const lineage = categoryLineage(currentCategory, byId)
    const ancestry = lineage.map(item => item.id)
    const categoryPath = lineage.map(item => isFa ? item.name : item.nameEn || englishLabel(item.name)).reverse().join(' / ')
    const heading = currentCategory ? (isFa ? currentCategory.name : currentCategory.nameEn || englishLabel(currentCategory.name)) : query ? (isFa ? `نتایج جست‌وجوی «${query}»` : `Results for “${query}”`) : section
    body = <ThemeFrame preview={preview} type="archive" locale={isFa ? 'fa' : 'en'} context={{ route: 'archive', archiveOf: 'posts', archiveCategoryIds: ancestry }} values={{
      title: heading, excerpt: `${total.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'مطلب' : 'stories'}`, url: browseUrl(category, 1),
      category: currentCategory ? heading : '', categoryPath, categoryUrl: currentCategory ? `/blog?category=${encodeURIComponent(currentCategory.slug)}` : '',
    }}>{body}</ThemeFrame>
  }

  return (
    <>
      <ThemeHeader
        context={chromeContext} theme={theme} locale={locale} navPages={navPages} preview={preview}
        fallback={<div className="journal-header-shell"><SiteHeader theme={theme} navPages={navPages} /></div>}
      />
      <SectionBarSlot section="blog" />
      <JournalThemeScope appearance={theme}>
        <main className={Journal ? 'journal-page' : 'journal-page journal-lh'}>{body}</main>
      </JournalThemeScope>
      <ThemeFooter context={chromeContext} locale={locale} navPages={navPages} preview={preview} />
    </>
  )
}
