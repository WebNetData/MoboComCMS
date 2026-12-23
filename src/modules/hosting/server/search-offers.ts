import { db } from '@/platform/database/prisma'
import { HOSTING_KINDS, hostingOfferPath, kindMeta, publicHostingPrices } from '../domain/catalog'

/** Search consumes the public catalogue projection. Customer services have no search representation. */
export async function hostingSearchOffers(input: { ids: number[] } | { afterId: number; take: number }) {
  const ids = 'ids' in input ? input.ids : null
  const take = 'take' in input ? input.take : input.ids.length
  let afterId = 'afterId' in input ? input.afterId : 0
  const offers = []
  while (offers.length < take) {
    const rows = await db.hostingProduct.findMany({
      where: {
        active: true,
        kind: { in: HOSTING_KINDS.map(kind => kind.id) },
        id: ids ? { in: ids } : { gt: afterId },
        prices: { some: {} },
      },
      select: {
        id: true, slug: true, name: true, tagline: true, description: true, kind: true, location: true,
        currency: true, featured: true, createdAt: true, updatedAt: true,
        prices: { select: { cycle: true, currency: true } },
      },
      orderBy: { id: 'asc' },
      take,
    })
    for (const row of rows) {
      const kind = kindMeta(row.kind)
      if (!kind || !publicHostingPrices(row).length) continue
      offers.push({
        id: row.id, slug: row.slug, title: row.name, subtitle: kind.label, summary: row.description,
        keywords: [row.tagline, row.location].join(' '), url: hostingOfferPath(kind.group, row.slug),
        publishedAt: row.createdAt, updatedAt: row.updatedAt, popularity: row.featured ? 10 : 0,
      })
      if (offers.length === take) break
    }
    if (ids || rows.length < take) break
    afterId = rows[rows.length - 1].id
  }
  return offers
}
