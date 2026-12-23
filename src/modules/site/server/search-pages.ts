import { db } from '@/platform/database/prisma'
import { richTextToPlain } from '@/shared/content/sanitize'
import { permalinkPath } from '@/shared/routing/permalinks'
import { loadRoutingState, publicRouteAliases } from './routes'

export async function searchPages(input: { ids: number[] } | { afterId: number; take: number }) {
  const batch = 'afterId' in input
  const rows = !batch && !input.ids.length ? [] : await db.page.findMany({
    where: { status: 'PUBLISHED', id: batch ? { gt: input.afterId } : { in: input.ids } },
    select: { id: true, slug: true, title: true, content: true, createdAt: true, updatedAt: true },
    orderBy: { id: 'asc' },
    ...(batch ? { take: input.take } : {}),
  })
  if (!rows.length) return { cards: [], next: null }
  const { aliases, permalinks } = await loadRoutingState()
  const routes = publicRouteAliases(aliases)
  return {
    cards: rows.map(({ content, createdAt, ...row }) => ({
      ...row,
      url: permalinkPath('page', row.slug, {}, permalinks, routes),
      summary: richTextToPlain(content.replace(/<\/(?:p|li|h[1-6])>|<br\s*\/?>/gi, '$& '), 3700),
      publishedAt: createdAt,
    })),
    next: batch && rows.length === input.take ? rows[rows.length - 1].id : null,
  }
}
