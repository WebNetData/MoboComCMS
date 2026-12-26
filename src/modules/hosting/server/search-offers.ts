import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { HOSTING_KINDS, hostingOfferPath, kindMeta, publicHostingPrices } from '../domain/catalog'

type OfferQuery = {
  id?: { in?: number[]; gt?: number }
  slug?: string
  text?: string
  take: number
  index: boolean
}

/** Public plans shared by discovery and editions. Customer services are outside this projection. */
export async function hostingSearchOffers(
  input: OfferQuery | { ids: number[] } | { afterId: number; take: number },
  client: Prisma.TransactionClient = db,
) {
  const query: OfferQuery = 'index' in input ? input : {
    id: 'ids' in input ? { in: input.ids } : { gt: input.afterId },
    take: 'ids' in input ? input.ids.length : input.take,
    index: true,
  }
  const { id, slug, text, take, index } = query
  const contains = text ? { contains: text, mode: 'insensitive' as const } : undefined
  let cursor: number | undefined
  const offers = []
  while (offers.length < take) {
    const remaining: number = take - offers.length
    const rows = await client.hostingProduct.findMany({
      where: {
        active: true,
        kind: { in: HOSTING_KINDS.map(kind => kind.id) },
        id: cursor === undefined ? id : { ...id, ...(index ? { gt: cursor } : { lt: cursor }) },
        slug,
        ...(contains ? { OR: [{ name: contains }, { tagline: contains }] } : {}),
        prices: { some: {} },
      },
      select: {
        id: true, slug: true, name: true, tagline: true, description: true, kind: true, location: true,
        currency: true, featured: true, createdAt: true, updatedAt: true,
        prices: { select: { cycle: true, currency: true } },
      },
      orderBy: { id: index ? 'asc' : 'desc' },
      take: remaining,
    })
    for (const row of rows) {
      const kind = kindMeta(row.kind)
      if (!kind || !publicHostingPrices(row).length) continue
      offers.push({
        id: row.id, slug: row.slug, title: row.name, subtitle: kind.label, summary: row.description, tagline: row.tagline,
        keywords: [row.tagline, row.location].join(' '), url: hostingOfferPath(kind.group, row.slug),
        publishedAt: row.createdAt, updatedAt: row.updatedAt, popularity: row.featured ? 10 : 0,
      })
    }
    if (rows.length < remaining) break
    cursor = rows[rows.length - 1].id
  }
  return offers
}
