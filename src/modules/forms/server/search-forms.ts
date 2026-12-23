import { db } from '@/platform/database/prisma'
import { FORM_SLUG } from '../domain/embed'
import { normalizeSettings } from '../domain/forms'
import { formsAvailable } from './availability'

export function publiclySearchableForm(settings: string) {
  try {
    const stored: unknown = JSON.parse(settings)
    return !!stored && typeof stored === 'object' && !Array.isArray(stored)
      && !normalizeSettings(stored).requireLogin
  } catch {
    return false
  }
}

export async function searchForms(input: { ids: number[] } | { afterId: number; take: number }) {
  const batch = 'afterId' in input
  if ((!batch && !input.ids.length) || !await formsAvailable()) return { cards: [], next: null }
  const rows = await db.siteForm.findMany({
    where: { published: true, id: batch ? { gt: input.afterId } : { in: input.ids } },
    select: { id: true, slug: true, title: true, description: true, createdAt: true, updatedAt: true, settings: true },
    orderBy: { id: 'asc' },
    ...(batch ? { take: input.take } : {}),
  })
  return {
    cards: rows.filter(row => FORM_SLUG.test(row.slug) && publiclySearchableForm(row.settings))
      .map(({ settings, description, createdAt, ...row }) => ({
        ...row,
        url: `/forms/${row.slug}`,
        summary: description,
        publishedAt: createdAt,
      })),
    next: batch && rows.length === input.take ? rows[rows.length - 1].id : null,
  }
}
