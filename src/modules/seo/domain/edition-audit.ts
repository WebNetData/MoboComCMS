import { ITEM_LABEL, ITEM_TYPES } from '@/modules/content/domain/items'
import { isCelebrityDirectoryTab } from '@/modules/celebrities/domain/celebrities'
import { isCommunityTagPath } from '@/modules/community/domain/community'
import { isRepositoryProductSlug } from '@/modules/repository/domain/repository'
import { isTranslationLocale, type TranslationLocale } from '@/modules/content/domain/publication-locales'
import { toPublicPath } from '@/shared/routing/aliases'
import type { AuditIssue } from './seo'

export const editionAuditSections = ['page', 'form', ...ITEM_TYPES] as const
export const editionAuditSampleSize = 100
export type EditionAuditSection = typeof editionAuditSections[number]
export const sitemapDirectorySections = ['taxonomy', 'forum-category', 'directory', 'media-home', 'section-directory', 'studio-section', 'site-index', 'magazine-index', 'membership-index', 'public-service', 'software-release', 'music-playlist', 'studio-reviews', 'forum-tag', 'forum-profile', 'forum-related', 'community-tag', 'repository-index', 'repository-package', 'magazine-category', 'store-listing', 'package-page', 'seller-shop', 'community-profile'] as const
export type SitemapDirectorySection = typeof sitemapDirectorySections[number]
export const isSitemapDirectorySection = (section: string): section is SitemapDirectorySection =>
  sitemapDirectorySections.some(value => value === section)
export const localizedIndexSections = ['site-index', 'magazine-index', 'membership-index'] as const
export type LocalizedIndexSection = typeof localizedIndexSections[number]
export const isLocalizedIndexSection = (section: string): section is LocalizedIndexSection =>
  localizedIndexSections.some(value => value === section)
export const localizedLinkSections = [...editionAuditSections, ...localizedIndexSections] as const
export const scheduledMarkupSections = [...editionAuditSections, 'collection', ...sitemapDirectorySections, 'franchise', 'cloud-entry'] as const
export const forumLinkSections = ['forum-posts', 'forum-groups'] as const
export const editorialLinkSections = ['music-lyrics', 'music-playlist-description', 'series-episode-summary'] as const
export const nativeLinkSections = [...scheduledMarkupSections, ...editorialLinkSections, ...forumLinkSections] as const
export type ForumLinkSection = typeof forumLinkSections[number]
export type EditorialLinkSection = typeof editorialLinkSections[number]
export const forumLinkSectionLabels = { 'forum-posts': 'نوشته‌های انجمن', 'forum-groups': 'گروه‌های عمومی انجمن' } satisfies Record<ForumLinkSection, string>
export const forumLinkSectionUnits = { 'forum-posts': 'نوشته', 'forum-groups': 'گروه' } satisfies Record<ForumLinkSection, string>
export const editorialLinkSectionLabels = {
  'music-lyrics': 'متن آهنگ‌ها', 'music-playlist-description': 'شرح پلی‌لیست‌ها', 'series-episode-summary': 'خلاصهٔ قسمت‌های سریال',
} satisfies Record<EditorialLinkSection, string>
export function isForumLinkSection(section: string): section is ForumLinkSection {
  return forumLinkSections.some(value => value === section)
}
export function isEditorialLinkSection(section: string): section is EditorialLinkSection {
  return editorialLinkSections.some(value => value === section)
}
export type ScheduledMarkupSection = typeof scheduledMarkupSections[number]
export type EditionMarkupSample = {
  section: ScheduledMarkupSection
  title: string
  path: string
  alternatePaths: Record<string, string> | null
}

export type ScheduledMarkupReport = {
  startedAt: string
  translatedLocale: TranslationLocale | null
  rows: { section: ScheduledMarkupSection; path: string; issues: number }[]
}
export type ScheduledMarkupLanguage = TranslationLocale | 'fa'
export type ScheduledMarkupHistory = Partial<Record<ScheduledMarkupLanguage, ScheduledMarkupReport>>
export function editionAuditSectionLabel(section: ScheduledMarkupSection) {
  if (section === 'page') return 'برگه‌ها'
  if (section === 'form') return 'فرم‌ها'
  if (section === 'collection') return 'مجموعه‌ها'
  if (section === 'taxonomy') return 'رده‌بندی‌ها'
  if (section === 'forum-category') return 'دسته‌های انجمن'
  if (section === 'franchise') return 'مجموعه‌های بازی'
  if (section === 'directory') return 'فهرست‌های عمومی'
  if (section === 'media-home') return 'صفحه‌های اصلی رسانه'
  if (section === 'section-directory') return 'فهرست‌های اصلی بخش‌ها'
  if (section === 'site-index') return 'صفحهٔ اصلی سایت'
  if (section === 'magazine-index') return 'صفحهٔ اصلی مجله'
  if (section === 'magazine-category') return 'دسته‌های مجله'
  if (section === 'store-listing') return 'فهرست‌های دسته‌بندی‌شدهٔ فروشگاه'
  if (section === 'membership-index') return 'صفحهٔ عضویت ویژه'
  if (section === 'cloud-entry') return 'ورودی‌های عمومی ابر'
  if (section === 'public-service') return 'صفحه‌های معرفی خدمات'
  if (section === 'package-page') return 'صفحه‌های عمومی افزونه و قالب'
  if (section === 'seller-shop') return 'فروشگاه‌های فروشندگان'
  if (section === 'community-profile') return 'پروفایل‌های عمومی جامعه'
  if (section === 'studio-section') return 'بخش‌های ساخته‌شده در استودیو'
  if (section === 'software-release') return 'جزئیات نسخه‌های نرم‌افزار'
  if (section === 'repository-index') return 'فهرست مخزن افزونه و قالب'
  if (section === 'repository-package') return 'بسته‌های عمومی مخزن'
  if (section === 'music-playlist') return 'پلی‌لیست‌های عمومی'
  if (section === 'studio-reviews') return 'دیدگاه‌های عمومی استودیوها'
  if (section === 'forum-tag') return 'برچسب‌های عمومی تالار'
  if (section === 'community-tag') return 'برچسب‌های عمومی فید'
  if (section === 'forum-profile') return 'پروفایل‌های عمومی تالار'
  if (section === 'forum-related') return 'بایگانی گفت‌وگو دربارهٔ آثار'
  return ITEM_LABEL[section].many
}

export type EditionAudit = {
  locales: TranslationLocale[]
  locale: TranslationLocale | 'fa' | null
  publicOrigin: string
  markupSamples: EditionMarkupSample[]
  summaries: {
    section: EditionAuditSection
    indexable: number
    issues: number
    next: number | null
  }[]
  findings: (AuditIssue & { kind: EditionAuditSection })[]
  page: number
  pages: number
  total: number
}

export function validEditionAuditPath(path: string) {
  if (!path.startsWith('/') || path === '/' || /[?#]/.test(path)) return false
  try {
    return path.slice(1).split('/').every(part => {
      const segment = decodeURIComponent(part)
      return segment && segment !== '.' && segment !== '..' && !/[\/\\\s\x00-\x1f\x7f]/.test(segment)
    })
  } catch {
    return false
  }
}

/** Query-bearing canonical directories must use their exact public route. */
export function isCanonicalListingPath(path: string, section?: 'magazine-category' | 'store-listing') {
  const [pathname, query, ...extra] = path.split('?')
  if (!query || extra.length) return false
  const magazine = section !== 'store-listing' && pathname === toPublicPath('/blog')
  const store = section !== 'magazine-category' && pathname === toPublicPath('/products')
  if (!magazine && !store) return false
  if (store && ['kind=VIRTUAL', 'kind=PHYSICAL', 'files=1'].includes(query)) return true
  const [param, page, ...remaining] = query.split('&')
  const canonicalPage = (value: string) => /^page=[1-9]\d{0,9}$/.test(value) && Number(value.slice(5)) <= 2_147_483_647
  if (magazine && page === undefined && canonicalPage(param)) return true
  if (remaining.length || (page !== undefined && (!magazine || !canonicalPage(page) || page === 'page=1'))) return false
  if (!param.startsWith('category=') || param.length > 720) return false
  try {
    const slug = decodeURIComponent(param.slice('category='.length))
    return slug.length <= 200 && !!slug.trim() && !/[\x00-\x1f\x7f]/.test(slug) && param === `category=${encodeURIComponent(slug)}`
  } catch { return false }
}

/** A plan links to a fragment of a cloud directory, never a separate document to fetch. */
export function isHostingPlanReference(path: string) {
  const [base, suffix, ...extra] = path.split('?')
  if (extra.length || !suffix || ![toPublicPath('/hosting'), toPublicPath('/servers')].includes(base)) return false
  const match = /^plan=([^#&]+)#plan-\1$/.exec(suffix)
  if (!match || match[1].length > 720) return false
  try {
    const slug = decodeURIComponent(match[1])
    return encodeURIComponent(slug) === match[1] && validEditionAuditPath('/' + match[1]) && !/[?#%]/.test(slug)
  } catch { return false }
}

export function validMarkupPath(path: string, section: ScheduledMarkupSection) {
  if (section === 'magazine-category' || section === 'store-listing') return isCanonicalListingPath(path, section)
  if (section === 'community-tag') return isCommunityTagPath(path)
  if (section === 'repository-index') return path === '/repository'
  if (section === 'repository-package') {
    const locale = path.split('/')[1]
    return isTranslationLocale(locale) ? isEditionPath(path, locale, section)
      : path.startsWith('/repository/') && isRepositoryProductSlug(path.slice('/repository/'.length))
  }
  return section === 'site-index' && path === '/' ||
    section === 'section-directory' && isCelebrityDirectoryTab(path) || validEditionAuditPath(path)
}

function isEditionPath(path: string, locale: string, section: EditionAuditSection) {
  if (!validEditionAuditPath(path)) return false
  const [, prefix, group, item, id, ...extra] = path.split('/')
  if (prefix !== locale || extra.length) return false
  if (section === 'page') return group === 'p' && !!item && id === undefined
  if (section === 'post') return group === 'blog' && !!item && id === undefined
  if (section === 'form') return group === 'forms' && !!item && id === undefined
  return group === 'catalog' && item === section && /^[1-9]\d{0,9}$/.test(id || '') && Number(id) <= 2_147_483_647
}

export function auditEditionPaths(
  entry: { path: string; defaultPath: string; links: Record<string, string>; title: string },
  section: EditionAuditSection,
  locale: TranslationLocale,
  enabled: readonly TranslationLocale[],
): AuditIssue[] {
  const findings: AuditIssue[] = []
  const issue = (code: string) => findings.push({ severity: 'error', code, kind: section, title: entry.title, path: entry.path })
  if (!isEditionPath(entry.path, locale, section)) issue('edition-canonical-invalid')
  const validSource = section === 'hosting-plan' ? isHostingPlanReference(entry.defaultPath) : validEditionAuditPath(entry.defaultPath)
  if (!validSource || isTranslationLocale(entry.defaultPath.split('/')[1])) {
    issue('edition-source-invalid')
  }
  if (entry.links[locale] !== entry.path) issue('edition-alternate-self-mismatch')
  const matchSourceSuffix = section !== 'page' && section !== 'post'
  if (Object.entries(entry.links).some(([code, path]) =>
    !isTranslationLocale(code) || !enabled.includes(code) || !isEditionPath(path, code, section)
    || (matchSourceSuffix && path.slice(code.length + 1) !== entry.path.slice(locale.length + 1)),
  )) issue('edition-alternate-invalid')
  return findings
}
