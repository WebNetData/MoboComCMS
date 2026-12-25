import type { Metadata } from 'next'
import { db } from '@/platform/database/prisma'
import { toPublicPath } from '@/platform/routing/aliases'
import { categoryFilter } from '@/modules/site/server/categories'
import { journalListingMeta, livePostWhere } from '@/modules/journal/domain/journal'
import { journalPagination } from '@/modules/journal/domain/pagination'
import { getJournalSettings } from './admin'
import { cache } from 'react'

export async function publicJournalPagination(slug: string, page: string) {
  const [settings, scope] = await Promise.all([getJournalSettings(), categoryFilter(slug)])
  const total = await db.post.count({ where: { ...livePostWhere(), AND: [scope] } })
  return journalPagination(total, settings.pageSize, page)
}

/** The metadata of a magazine listing (category, archive page, search); null for the magazine home. */
export const journalListingMetadata = cache(async function (params: { category?: string; q?: string; page?: string }): Promise<Metadata | null> {
  const base = toPublicPath('/blog')
  const { category: categoryInput, q, page: requestedPage } = params
  if ([categoryInput, q, requestedPage].some(value => value !== undefined && typeof value !== 'string')) {
    return { alternates: { canonical: base }, robots: { index: false, follow: true } }
  }
  const slug = categoryInput?.trim() || ''
  const category = slug ? await db.postCategory.findUnique({ where: { slug }, select: { slug: true, name: true } }) : null
  let page = requestedPage
  let pageIndexable = true
  if (page !== undefined && !q?.trim() && (!slug || category)) {
    const valid = /^[1-9]\d{0,9}$/.test(page) && Number(page) <= 2_147_483_647
    pageIndexable = valid
    if (!valid) page = '1'
    if (Number(page) > 1) {
      const { page: actual } = await publicJournalPagination(slug, page || '1')
      pageIndexable = Number(page) === actual
      page = String(actual)
    }
  }
  const meta = journalListingMeta({ base, categoryAsked: slug || undefined, category, page, query: q })
  if (!meta) return null
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: meta.canonical },
    openGraph: { title: meta.title, description: meta.description, url: meta.canonical },
    ...(meta.index && pageIndexable ? {} : { robots: { index: false, follow: true } }),
  }
})
