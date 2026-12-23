import { db } from '@/platform/database/prisma'
import { plainText } from '@/shared/text/plain'
import { contentPath } from '@/shared/routing/aliases'

export type PublicPageLink = { id: number; title: string; href: string }
const select = { id: true, title: true, slug: true } as const
const link = (page: { id: number; title: string; slug: string }): PublicPageLink => ({ id: page.id, title: page.title, href: `/p/${page.slug}` })

export async function publishedPageText(slugs: readonly string[]) {
  if (!slugs.length) return []
  const rows = await db.page.findMany({ where: { status: 'PUBLISHED', slug: { in: [...slugs] } },
    select: { ...select, content: true, updatedAt: true } })
  return rows.map(({ content, updatedAt, ...page }) => ({ ...link(page), slug: page.slug, updatedAt, text: plainText(content, 12000) }))
}

/** Public titles/addresses only. Admin consumers do not gain access to private Page content. */
export async function publishedPageOptions(): Promise<PublicPageLink[]> {
  return (await db.page.findMany({ where: { status: 'PUBLISHED' }, select, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })).map(link)
}

export async function searchPublishedPageLinks(query: string, take: number): Promise<PublicPageLink[]> {
  const mode = /^postgres(?:ql)?:/.test(process.env.DATABASE_URL || '') ? { mode: 'insensitive' as const } : {}
  const match = { contains: query, ...mode }
  const rows = await db.page.findMany({
    where: { status: 'PUBLISHED', OR: [{ title: match }, { slug: match }] },
    select, take, orderBy: { id: 'desc' },
  })
  return rows.map(page => ({ id: page.id, title: page.title, href: contentPath('page', page.slug) }))
}

/** Re-resolve publication and slug on every read; drafts/deleted pages never become links. */
export async function publishedPageLinks(ids: readonly number[]): Promise<PublicPageLink[]> {
  const unique = [...new Set(ids.filter(id => Number.isSafeInteger(id) && id > 0))]
  if (!unique.length) return []
  const rows = await db.page.findMany({ where: { id: { in: unique }, status: 'PUBLISHED' }, select }).catch(() => [])
  const pages = new Map(rows.map(page => [page.id, link(page)]))
  return unique.flatMap(id => pages.has(id) ? [pages.get(id)!] : [])
}
