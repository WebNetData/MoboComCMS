import { db } from '@/platform/database/prisma'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { livePostWhere } from '@/modules/journal/domain/journal'
import { getSettings } from '@/modules/settings/server'
import { auditContent, metaDescription, wordCount, type AuditIssue, type AuditItem } from '@/modules/seo/domain/seo'
import { normalizePersian } from '@/shared/text/persian'
import { getSeoConfig } from './config'
import { indexNowLog } from './indexnow'

export type SiteCheck = { id: string; ok: boolean; severity: 'error' | 'warning' | 'info'; fa: string; hint: string }

const CONTENT_LIMIT = 2000
const PAGE_LIMIT = 500
const ISSUE_PAGE_SIZE = 50

/** Site-wide readiness plus a filterable list of findings within the bounded public content coverage. */
export async function runSeoAudit(filters: URLSearchParams = new URLSearchParams(), now = new Date()) {
  const [settings, config, log] = await Promise.all([getSettings().catch(() => ({} as Record<string, string>)), getSeoConfig(), indexNowLog()])
  const base = String(settings.siteUrl || process.env.NEXTAUTH_URL || '').replace(/\/+$/, '')
  const live = livePostWhere(now)
  const bounded = { take: CONTENT_LIMIT + 1, orderBy: { id: 'asc' as const } }
  const [posts, products, software, pages, games, titles] = await Promise.all([
    db.post.findMany({ ...bounded, where: { ...live, access: 'PUBLIC' }, select: { slug: true, title: true, excerpt: true, content: true, cover: true } }),
    db.product.findMany({ ...bounded, where: publicProductWhere, select: { slug: true, name: true, description: true, image: true } }),
    db.softwareTitle.findMany({ ...bounded, where: live, select: { slug: true, title: true, summary: true, icon: true, cover: true } }),
    db.page.findMany({ ...bounded, take: PAGE_LIMIT + 1, where: { status: 'PUBLISHED' }, select: { slug: true, title: true, content: true } }),
    db.gameTitle.findMany({ ...bounded, where: live, select: { slug: true, title: true, summary: true, cover: true } }),
    db.cinemaTitle.findMany({ ...bounded, where: live, select: { slug: true, title: true, summary: true, poster: true } }),
  ])
  const limitedSections = Object.entries({ post: posts, product: products, software, page: pages, game: games, cinema: titles })
    .filter(([kind, rows]) => rows.length > (kind === 'page' ? PAGE_LIMIT : CONTENT_LIMIT))
    .map(([kind]) => kind)
  const items: AuditItem[] = [
    ...posts.slice(0, CONTENT_LIMIT).map((row) => ({ kind: 'post', title: row.title, path: `/blog/${encodeURIComponent(row.slug)}`, description: row.excerpt || metaDescription(row.content), image: row.cover, words: wordCount(row.content) })),
    ...products.slice(0, CONTENT_LIMIT).map((row) => ({ kind: 'product', title: row.name, path: `/products/${encodeURIComponent(row.slug)}`, description: metaDescription(row.description), image: row.image, words: wordCount(row.description) })),
    ...software.slice(0, CONTENT_LIMIT).map((row) => ({ kind: 'software', title: row.title, path: `/software/${encodeURIComponent(row.slug)}`, description: row.summary, image: row.icon || row.cover, words: 0 })),
    ...pages.slice(0, PAGE_LIMIT).map((row) => ({ kind: 'page', title: row.title, path: `/p/${encodeURIComponent(row.slug)}`, description: metaDescription(row.content), image: 'n/a', words: wordCount(row.content) })),
    ...games.slice(0, CONTENT_LIMIT).map((row) => ({ kind: 'game', title: row.title, path: `/games/${encodeURIComponent(row.slug)}`, description: row.summary, image: row.cover, words: 0 })),
    ...titles.slice(0, CONTENT_LIMIT).map((row) => ({ kind: 'cinema', title: row.title, path: `/cinema/${encodeURIComponent(row.slug)}`, description: row.summary, image: row.poster, words: 0 })),
  ]
  const issues: AuditIssue[] = auditContent(items)
  const https = /^https:\/\//.test(base) && !/localhost|127\.0\.0\.1/.test(base)
  const lastSubmit = log[0]
  const checks: SiteCheck[] = [
    { id: 'https', ok: https, severity: 'error', fa: 'نشانی سایت با https و دامنهٔ واقعی تنظیم شده است', hint: 'در تنظیمات عمومی، «نشانی سایت» را مثل https://mobocom.ir وارد کنید.' },
    { id: 'description', ok: config.description.length >= 70, severity: 'warning', fa: 'توضیح اصلی سایت (۷۰ تا ۱۶۰ حرف) نوشته شده است', hint: 'در همین صفحه «توضیحات سایت» را کامل کنید.' },
    { id: 'google', ok: !!config.verification.google, severity: 'warning', fa: 'مالکیت در Google Search Console تأیید شده است', hint: 'در search.google.com/search-console روش «HTML tag» را انتخاب و کد را اینجا وارد کنید، سپس sitemap.xml را ثبت کنید.' },
    { id: 'bing', ok: !!config.verification.bing, severity: 'warning', fa: 'مالکیت در Bing Webmaster تأیید شده است (Bing منبع ChatGPT و Copilot است)', hint: 'در bing.com/webmasters سایت را اضافه کنید؛ می‌توانید از Search Console وارد کنید.' },
    { id: 'logo', ok: !!config.logo, severity: 'info', fa: 'لوگوی سازمان برای نتایج گوگل تعیین شده است', hint: 'یک تصویر مربعی (حداقل ۱۱۲×۱۱۲ پیکسل) آپلود و نشانی آن را وارد کنید.' },
    { id: 'social', ok: config.sameAs.length > 0, severity: 'info', fa: 'صفحه‌های رسمی شبکه‌های اجتماعی معرفی شده‌اند', hint: 'نشانی اینستاگرام، تلگرام، لینکدین و… را وارد کنید تا گوگل برند را بشناسد.' },
    { id: 'indexnow', ok: config.indexNow.enabled && (!lastSubmit || (lastSubmit.status >= 200 && lastSubmit.status < 300)), severity: 'warning', fa: 'IndexNow فعال است و آخرین ارسال موفق بوده', hint: 'اگر خطا دارد، مطمئن شوید سایت روی https در دسترس است.' },
    { id: 'ai', ok: config.allowAiCrawlers, severity: 'info', fa: 'دستیارهای هوش مصنوعی اجازهٔ خواندن صفحه‌های عمومی را دارند', hint: 'برای دیده‌شدن در پاسخ‌های ChatGPT، Claude، Perplexity و Gemini این گزینه را روشن نگه دارید.' },
  ]
  const errors = issues.filter((issue) => issue.severity === 'error').length
  const warnings = issues.length - errors
  const score = Math.max(0, Math.round(100 - checks.filter((c) => !c.ok).reduce((sum, c) => sum + (c.severity === 'error' ? 20 : c.severity === 'warning' ? 8 : 3), 0) - Math.min(30, errors * 2 + warnings * 0.5)))
  const code = filters.get('code')
  const kind = filters.get('kind')
  const severity = filters.get('severity')
  const rawSearch = (filters.get('q') || '').trim().slice(0, 120)
  const search = normalizePersian(rawSearch) || rawSearch.toLowerCase()
  const matches = issues.filter((issue) => (
    (!code || issue.code === code) &&
    (!kind || issue.kind === kind) &&
    (!severity || issue.severity === severity) &&
    (!search || normalizePersian(issue.title).includes(search) || normalizePersian(decodeURIComponent(issue.path)).includes(search) || issue.path.toLowerCase().includes(rawSearch.toLowerCase()))
  ))
  const issuePages = Math.max(1, Math.ceil(matches.length / ISSUE_PAGE_SIZE))
  const issuePage = Math.min(issuePages, Math.max(1, Math.floor(Number(filters.get('page')) || 1)))
  return {
    base, score, checks, log: log.slice(0, 10), totals: { items: items.length, errors, warnings },
    issues: matches.slice((issuePage - 1) * ISSUE_PAGE_SIZE, issuePage * ISSUE_PAGE_SIZE),
    issuePage, issuePages, issueTotal: matches.length, limitedSections,
  }
}
