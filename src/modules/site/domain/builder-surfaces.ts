import type { BuilderDoc } from './builder'
import type { AdvancedStyle } from './builder-style'
import type { Taxonomy } from '@/modules/taxonomy/domain/taxonomy'

export const BROWSE_PAGES = {
  'browse-cinema-category': { section: 'cinema', href: '/cinema/browse', searchable: false },
  'browse-music-category': { section: 'music', href: '/music/browse', searchable: false },
  'browse-music-languages': { section: 'music', href: '/music/language', searchable: false },
  'browse-music-language': { section: 'music', href: '/music/language', searchable: false },
  'browse-games-category': { section: 'games', href: '/games/browse', searchable: false },
  'browse-software-category': { section: 'software', href: '/software/browse', searchable: false },
  'browse-cinema': { section: 'cinema', href: '/cinema/browse', searchable: true },
  'browse-movie': { section: 'cinema', href: '/cinema/browse?kind=MOVIE', searchable: true },
  'browse-series': { section: 'cinema', href: '/cinema/browse?kind=SERIES', searchable: true },
  'browse-games': { section: 'games', href: '/games/browse', searchable: true },
  'browse-music': { section: 'music', href: '/music/browse', searchable: true },
  'browse-software': { section: 'software', href: '/software/browse', searchable: true },
  'browse-music-albums': { section: 'music', href: '/music/albums', searchable: true },
  'browse-music-playlists': { section: 'music', href: '/music/playlists', searchable: true },
  'browse-music-playlist': { section: 'music', href: '/music/playlists', searchable: false },
  'browse-software-releases': { section: 'software', href: '/software/releases', searchable: true },
  'browse-software-release': { section: 'software', href: '/software/releases', searchable: false },
  'browse-games-calendar': { section: 'games', href: '/games/calendar', searchable: false },
  'browse-games-top': { section: 'games', href: '/games/top', searchable: false },
  'browse-games-franchises': { section: 'games', href: '/games/franchises', searchable: false },
  'browse-games-franchise': { section: 'games', href: '/games/franchises', searchable: false },
  'browse-episodes-calendar': { section: 'cinema', href: '/cinema/calendar', searchable: false },
  'browse-films-calendar': { section: 'cinema', href: '/cinema/calendar?kind=films', searchable: false },
  'browse-forum-users': { section: 'forum', href: '/forum/users', searchable: true },
  'browse-forum-categories': { section: 'forum', href: '/forum/categories', searchable: false },
  'browse-forum-leaderboard': { section: 'forum', href: '/forum/leaderboard', searchable: false },
  'browse-forum-badges': { section: 'forum', href: '/forum/badges', searchable: false },
  'browse-forum-clubs': { section: 'forum', href: '/forum/clubs', searchable: false },
  'browse-forum-search': { section: 'forum', href: '/forum/search', searchable: true },
  'browse-forum-activity': { section: 'forum', href: '/forum/activity', searchable: false },
  'browse-forum-groups': { section: 'forum', href: '/forum/g', searchable: false },
  'browse-forum-staff': { section: 'forum', href: '/forum/staff', searchable: false },
  // A directory link remains useful even when no public sample exists.
  'browse-forum-category': { section: 'forum', href: '/forum/categories', searchable: false },
  'browse-forum-tag': { section: 'forum', href: '/forum/latest', searchable: false },
  'browse-forum-badge': { section: 'forum', href: '/forum/badges', searchable: false },
  'browse-forum-group': { section: 'forum', href: '/forum/g', searchable: false },
  'browse-forum-topic': { section: 'forum', href: '/forum/latest', searchable: false },
  'browse-forum-game': { section: 'forum', href: '/forum/latest', searchable: false },
  'browse-forum-software': { section: 'forum', href: '/forum/latest', searchable: false },
  'browse-forum-studio': { section: 'forum', href: '/forum/latest', searchable: false },
  'browse-forum-latest': { section: 'forum', href: '/forum/latest', searchable: false },
  'browse-forum-top': { section: 'forum', href: '/forum/top', searchable: false },
  'browse-forum-unanswered': { section: 'forum', href: '/forum/unanswered', searchable: false },
  'browse-forum-solved': { section: 'forum', href: '/forum/solved', searchable: false },
} as const
export type BrowseSurface = keyof typeof BROWSE_PAGES
export const BROWSE_SURFACES = Object.keys(BROWSE_PAGES) as BrowseSurface[]
export const isBrowseSurface = (value: unknown): value is BrowseSurface =>
  typeof value === 'string' && Object.hasOwn(BROWSE_PAGES, value)

export function isForumBrowse(value: unknown): value is Extract<BrowseSurface, `browse-forum-${string}`> {
  return isBrowseSurface(value) && BROWSE_PAGES[value].section === 'forum'
}

export const MEDIA_TERM_TAXONOMIES = {
  'browse-cinema-category': 'cinema', 'browse-music-category': 'music',
  'browse-games-category': 'games', 'browse-software-category': 'software',
  'browse-music-language': 'music-language',
} as const satisfies Partial<Record<BrowseSurface, Taxonomy>>
export type MediaTermScope = keyof typeof MEDIA_TERM_TAXONOMIES

export function isMediaTerm(value: unknown): value is MediaTermScope {
  return typeof value === 'string' && Object.hasOwn(MEDIA_TERM_TAXONOMIES, value)
}

export const FORUM_SCOPE_PATHS = {
  'browse-forum-category': '/forum/c/',
  'browse-forum-tag': '/forum/tag/',
  'browse-forum-badge': '/forum/badges/',
  'browse-forum-group': '/forum/g/',
  'browse-forum-topic': '/forum/t/',
  'browse-forum-game': '/forum/related/game/',
  'browse-forum-software': '/forum/related/software/',
  'browse-forum-studio': '/forum/related/studio/',
} as const satisfies Partial<Record<BrowseSurface, string>>
export type ForumScope = keyof typeof FORUM_SCOPE_PATHS
export function isForumScope(value: unknown): value is ForumScope {
  return typeof value === 'string' && Object.hasOwn(FORUM_SCOPE_PATHS, value)
}

export const COLLECTION_PATHS = {
  'browse-games-franchise': '/games/franchise/',
  'browse-music-playlist': '/music/playlist/',
} as const satisfies Partial<Record<BrowseSurface, string>>
export type CollectionScope = keyof typeof COLLECTION_PATHS
export function isCollectionScope(value: unknown): value is CollectionScope {
  return typeof value === 'string' && Object.hasOwn(COLLECTION_PATHS, value)
}

export type ScopedBrowse = ForumScope | MediaTermScope | CollectionScope | 'browse-software-release'
export function isScopedBrowse(value: unknown): value is ScopedBrowse {
  return isForumScope(value) || isMediaTerm(value) || isCollectionScope(value) || value === 'browse-software-release'
}

/** Searchable entry rules include public detail records as well as scoped listings. */
export type StudioSurface = 'studio' | 'studio-reviews'
export type ProfileSurface = 'celebrity' | 'member-profile' | 'business-profile' | StudioSurface
export function isBusinessSurface(value: unknown): value is 'business-profile' | 'business-activity' {
  return value === 'business-profile' || value === 'business-activity'
}
export const HISTORY_SECTIONS = { 'music-history': 'music', 'cinema-history': 'cinema' } as const
export type HistorySurface = keyof typeof HISTORY_SECTIONS
export function isHistorySurface(value: unknown): value is HistorySurface {
  return typeof value === 'string' && Object.hasOwn(HISTORY_SECTIONS, value)
}
export type PersonalSurface = 'dashboard' | 'account' | 'business-activity' | HistorySurface
export function isPersonalSurface(value: unknown): value is PersonalSurface {
  return value === 'dashboard' || value === 'account' || value === 'business-activity' || isHistorySurface(value)
}
export function isStudioSurface(value: unknown): value is StudioSurface {
  return value === 'studio' || value === 'studio-reviews'
}
export function isProfileSurface(value: unknown): value is ProfileSurface {
  return value === 'celebrity' || value === 'member-profile' || value === 'business-profile' || isStudioSurface(value)
}
export type PublicDetailSurface = ProfileSurface | 'community-post' | 'prompt-template'
export function isPublicDetailSurface(value: unknown): value is PublicDetailSurface {
  return isProfileSurface(value) || value === 'community-post' || value === 'prompt-template'
}
export type SampleScope = ScopedBrowse | PublicDetailSurface
export function isSampleScope(value: unknown): value is SampleScope {
  return isPublicDetailSurface(value) || isScopedBrowse(value)
}

export function cinemaBrowseSurface(kind?: string) {
  return kind === 'MOVIE' ? 'browse-movie' : kind === 'SERIES' ? 'browse-series' : 'browse-cinema'
}

/** Closed presentation contexts. Owners still supply authorized content/actions. */
export const BUILDER_SURFACES = ['dashboard', 'account', 'music-history', 'cinema-history', 'content-page', 'member-profile', 'community-post', 'prompt-template', 'business-profile', 'business-activity', 'celebrity', 'studio', 'studio-reviews', 'movie', 'series', 'track', 'album', 'game', 'software', ...BROWSE_SURFACES] as const
export type BuilderSurface = typeof BUILDER_SURFACES[number]
export function surfacePreset(surface: BuilderSurface) {
  if (surface === 'dashboard') return 'surface-dashboard'
  if (surface === 'account') return 'surface-account'
  if (surface === 'content-page') return 'surface-content-page'
  if (surface === 'member-profile') return 'surface-member-profile'
  if (surface === 'community-post' || surface === 'prompt-template') return 'surface-' + surface
  if (isBusinessSurface(surface) || isHistorySurface(surface)) return 'surface-' + surface
  if (surface === 'celebrity') return 'surface-profile'
  if (isStudioSurface(surface)) return 'surface-' + surface
  if (isBrowseSurface(surface)) return 'surface-browse'
  return 'surface-entry'
}

function unsafeOwnerLayer(adv: AdvancedStyle | undefined, scope: true | 'listing' | 'detail' = 'listing') {
  if (!adv) return false
  if (adv.opacity === 0) return true
  // Visible media details retain their authored effects.
  if (scope === 'detail') return false
  return !!(adv.customCss || adv.scrollFx || adv.motionPath || (scope === 'listing' && (adv.hiddenT || adv.widthVisibility)))
}

/** Place the actual page once. Device-hidden or duplicate placeholders must not hide or repeat account forms.
 * The owner falls back to its normal body when no usable placement remains. Stored designs stay intact. */
export function ownerSurfaceDoc(doc: BuilderDoc, protectedOwner: boolean | 'listing' | 'detail' = false): BuilderDoc {
  let placed = false
  return { ...doc, sections: doc.sections.map(section => ({
    ...section, columns: section.columns.map(column => ({
      ...column, widgets: column.widgets.filter(widget => {
        if (widget.type !== 'surface-content') return true
        if (placed || doc.mode !== 'builder' || section.style.hideOn !== 'none' || widget.style.hideOn !== 'none') return false
        const layers = [section.adv, column.adv, widget.adv]
        if (protectedOwner === 'listing' && widget.containerId) return false
        if (protectedOwner && layers.some(adv => unsafeOwnerLayer(adv, protectedOwner))) return false
        placed = true
        return true
      }),
    })),
  })) }
}

/** Mobile then desktop. A usable whole slot takes precedence on both devices. */
export function dashboardPartChoices(doc: BuilderDoc): Array<Array<DashboardPart | 'all'>> {
  if (doc.mode !== 'builder') return [[], []]
  const mobile = new Set<DashboardPart>(), desktop = new Set<DashboardPart>()
  for (const section of doc.sections) {
    if (unsafeOwnerLayer(section.adv)) continue
    for (const column of section.columns) {
      if (unsafeOwnerLayer(column.adv)) continue
      for (const widget of column.widgets) {
        if (widget.containerId || unsafeOwnerLayer(widget.adv)) continue
        const outer = section.style.hideOn, inner = widget.style.hideOn
        if (widget.type === 'surface-content' && outer === 'none' && inner === 'none') return [['all'], ['all']]
        if (widget.type !== 'dashboard-part') continue
        const part = DASHBOARD_PARTS.find(key => key === widget.props.part) || 'profile'
        if (outer !== 'mobile' && inner !== 'mobile') mobile.add(part)
        if (outer !== 'desktop' && inner !== 'desktop') desktop.add(part)
      }
    }
  }
  return [[...mobile], [...desktop]]
}

/** Require at least one usable owner block on each device, including split desktop/mobile designs. */
export function hasDashboardContent(doc: BuilderDoc) {
  return dashboardPartChoices(doc).every(parts => parts.length > 0)
}

/** The whole dashboard already contains all individual parts. */
export function dashboardSurfaceDoc(doc: BuilderDoc): BuilderDoc {
  const design = ownerSurfaceDoc(doc, 'listing')
  const all = design.sections.some(s => s.columns.some(c => c.widgets.some(w => w.type === 'surface-content')))
  if (!all) return design
  return { ...design, sections: design.sections.map(section => ({
    ...section, columns: section.columns.map(column => ({
      ...column, widgets: column.widgets.filter(widget => widget.type !== 'dashboard-part'),
    })),
  })) }
}
export const SURFACE_LABELS: Record<BuilderSurface, string> = { account: 'صفحات حساب کاربری', dashboard: 'پیشخوان کاربر', 'content-page': 'صفحه‌های سفارشی', celebrity: 'پروفایل چهره‌ها', studio: 'پروفایل سازندگان', 'studio-reviews': 'دیدگاه‌های محصولات سازندگان', movie: 'فیلم', series: 'سریال', track: 'تک‌آهنگ', album: 'آلبوم', game: 'بازی', software: 'نرم‌افزار',
  'member-profile': 'پروفایل عمومی اعضا',
  'community-post': 'پست‌های عمومی جامعه',
  'prompt-template': 'صفحهٔ الگوهای پرامپت',
  'business-profile': 'پروفایل کسب‌وکارها',
  'business-activity': 'فعالیت‌های من در تجربهٔ خرید',
  'music-history': 'تاریخچهٔ پخش موسیقی',
  'cinema-history': 'تاریخچهٔ تماشای فیلم و سریال',
  'browse-cinema': 'مرور فیلم و سریال', 'browse-movie': 'مرور فیلم‌ها', 'browse-series': 'مرور سریال‌ها',
  'browse-games': 'مرور بازی‌ها', 'browse-music': 'مرور موسیقی', 'browse-software': 'مرور نرم‌افزارها',
  'browse-music-albums': 'آلبوم‌های موسیقی',
  'browse-cinema-category': 'دسته‌های فیلم و سریال',
  'browse-music-category': 'دسته‌های موسیقی',
  'browse-music-languages': 'فهرست زبان‌ها و گویش‌های موسیقی',
  'browse-music-language': 'آهنگ‌های هر زبان یا گویش',
  'browse-games-category': 'دسته‌های بازی',
  'browse-software-category': 'دسته‌های نرم‌افزار',
  'browse-music-playlists': 'پلی‌لیست‌های عمومی',
  'browse-music-playlist': 'صفحهٔ هر پلی‌لیست عمومی',
  'browse-software-releases': 'نسخه‌های نرم‌افزار',
  'browse-software-release': 'صفحهٔ هر نسخهٔ نرم‌افزار',
  'browse-games-calendar': 'تقویم انتشار بازی‌ها',
  'browse-games-top': 'برترین بازی‌ها',
  'browse-games-franchises': 'مجموعه‌های بازی',
  'browse-games-franchise': 'صفحهٔ هر مجموعهٔ بازی',
  'browse-episodes-calendar': 'تقویم پخش قسمت‌ها',
  'browse-films-calendar': 'تقویم اکران فیلم‌ها',
  'browse-forum-users': 'اعضای انجمن',
  'browse-forum-categories': 'دسته‌بندی‌های انجمن',
  'browse-forum-leaderboard': 'جدول برترین‌های انجمن',
  'browse-forum-badges': 'نشان‌های انجمن',
  'browse-forum-clubs': 'کلوب‌های انجمن',
  'browse-forum-search': 'جست‌وجوی انجمن',
  'browse-forum-activity': 'فعالیت‌های انجمن',
  'browse-forum-groups': 'گروه‌های کاربری انجمن',
  'browse-forum-staff': 'تیم انجمن',
  'browse-forum-category': 'موضوع‌های هر دستهٔ انجمن',
  'browse-forum-tag': 'موضوع‌های هر برچسب انجمن',
  'browse-forum-badge': 'صفحهٔ هر نشان انجمن',
  'browse-forum-group': 'صفحهٔ هر گروه عمومی انجمن',
  'browse-forum-topic': 'صفحهٔ هر موضوع عمومی انجمن',
  'browse-forum-game': 'پرسش و گفت‌وگو دربارهٔ هر بازی',
  'browse-forum-software': 'پرسش و گفت‌وگو دربارهٔ هر نرم‌افزار',
  'browse-forum-studio': 'پرسش و گفت‌وگو دربارهٔ هر سازنده',
  'browse-forum-latest': 'همهٔ موضوع‌ها',
  'browse-forum-top': 'برترین موضوع‌ها',
  'browse-forum-unanswered': 'موضوع‌های بی‌پاسخ',
  'browse-forum-solved': 'موضوع‌های حل‌شده',
}
export const isBuilderSurface = (value: unknown): value is BuilderSurface => (BUILDER_SURFACES as readonly unknown[]).includes(value)

/** Only surfaces whose owner can supply public records for a preview. */
export type RecordSurface = Exclude<BuilderSurface, BrowseSurface | PersonalSurface> | ScopedBrowse
export function hasSurfaceSamples(value: unknown): value is RecordSurface {
  return isBuilderSurface(value) && !isPersonalSurface(value)
    && (!isBrowseSurface(value) || isScopedBrowse(value))
}

export const DASHBOARD_PARTS = ['profile', 'shortcuts', 'metrics', 'activity', 'community', 'orders', 'inbox', 'games', 'favorites', 'prompts', 'services'] as const
export type DashboardPart = typeof DASHBOARD_PARTS[number]
export const DASHBOARD_LABELS: Record<DashboardPart, string> = { profile: 'پروفایل و خوشامد', shortcuts: 'دسترسی سریع', metrics: 'آمار و کیف پول', activity: 'فعالیت‌ها', community: 'جامعه و دنبال‌شده‌ها', orders: 'سفارش‌های اخیر', inbox: 'اعلان‌ها و پشتیبانی', games: 'کتابخانهٔ بازی', favorites: 'علاقه‌مندی‌ها', prompts: 'پرامپت‌ها', services: 'سرویس‌های فعال' }

export const BASE_DYNAMIC_FIELDS = ['title', 'excerpt', 'cover', 'url', 'author', 'date', 'price', 'kind', 'category'] as const
export const MEDIA_DYNAMIC_FIELDS = [
  'genre', 'duration', 'year', 'originalTitle', 'director', 'producer', 'country', 'language',
  'artist', 'album', 'trackCount', 'developer', 'publisher', 'platforms', 'version',
] as const
export const PROFILE_DYNAMIC_FIELDS = [
  'profileTitles', 'profileAlbums', 'profileSongs', 'gamesDeveloped', 'gamesPublished',
  'softwareDeveloped', 'softwarePublished', 'studioReviews',
] as const
export const ENTRY_FIELDS = [...BASE_DYNAMIC_FIELDS, ...MEDIA_DYNAMIC_FIELDS, ...PROFILE_DYNAMIC_FIELDS, 'brand', 'tags', 'readingTime', 'productSpec', 'categoryPath', 'categoryUrl'] as const
// Search frames supply text bindings without an individual entry for visibility rules.
export const DYNAMIC_FIELDS = [...ENTRY_FIELDS, 'searchQuery', 'searchCount'] as const
export type DynamicField = typeof DYNAMIC_FIELDS[number]
export const LINK_FIELDS = ['url', 'categoryUrl'] as const satisfies readonly DynamicField[]
export function isLinkField(field: DynamicField) {
  return LINK_FIELDS.some(key => key === field)
}
export type BuilderValues = Partial<Record<Exclude<DynamicField, 'productSpec'>, string>> & {
  specifications?: Readonly<Record<string, string>>
}

export const validSpecKey = (key: unknown): key is string =>
  typeof key === 'string' && /^[a-z][a-z0-9_]{0,39}$/.test(key)

/** A specification key addresses only the public map projected by the product owner. */
export function entryText(values: BuilderValues | undefined, field: DynamicField, key?: string) {
  if (field !== 'productSpec') return values?.[field]
  const specs = values?.specifications
  return specs && validSpecKey(key) && Object.hasOwn(specs, key) ? specs[key] : undefined
}

export const DYNAMIC_LABELS: Record<DynamicField, string> = { title: 'عنوان همین محتوا', excerpt: 'توضیح کوتاه', cover: 'تصویر شاخص', url: 'نشانی محتوا', author: 'نویسنده یا سازنده', date: 'تاریخ', price: 'قیمت عمومی', kind: 'نوع محتوا', category: 'دسته‌بندی',
  brand: 'برند', tags: 'برچسب‌های مجله', readingTime: 'زمان مطالعه', productSpec: 'مشخصهٔ محصول',
  genre: 'ژانر', duration: 'مدت پخش', year: 'سال انتشار', originalTitle: 'عنوان اصلی', director: 'کارگردان',
  producer: 'تهیه‌کننده', country: 'کشور', language: 'زبان', artist: 'هنرمند', album: 'نام آلبوم',
  trackCount: 'تعداد قطعه‌ها', developer: 'سازنده', publisher: 'ناشر', platforms: 'پلتفرم‌ها', version: 'نسخه',
  profileTitles: 'تعداد فیلم و سریال', profileAlbums: 'تعداد آلبوم‌ها', profileSongs: 'تعداد آهنگ‌ها',
  gamesDeveloped: 'تعداد بازی‌های ساخته‌شده', gamesPublished: 'تعداد بازی‌های منتشرشده',
  softwareDeveloped: 'تعداد نرم‌افزارهای ساخته‌شده', softwarePublished: 'تعداد نرم‌افزارهای منتشرشده',
  studioReviews: 'تعداد دیدگاه‌های تأییدشدهٔ محصولات',
  categoryPath: 'مسیر دسته‌بندی', categoryUrl: 'پیوند دسته‌بندی',
  searchQuery: 'عبارت جست‌وجو', searchCount: 'تعداد نتایج فیلترشده',
}

export function surfaceCondition(target: string) { return target === 'all' || /^entry:[1-9]\d{0,8}$/.test(target) }
export function currentSurfaceScore(target: string, entryId?: number) { return target === 'all' ? 1 : /^entry:[1-9]\d{0,8}$/.test(target) && Number(target.slice(6)) === entryId ? 6 : 0 }
