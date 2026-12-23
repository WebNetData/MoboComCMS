import { db } from '@/platform/database/prisma'
import { publicCatalogPage } from '@/modules/content/server/registry'
import { cleanRichText, renderEditorialText } from '@/shared/content/sanitize'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { nativeCatalogAuditKinds, type NativeCatalogAuditKind } from '@/modules/seo/domain/native-catalog-audit'

const windowSize = 24
const plain = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// Match the primary editorial body shown by each public detail route. A plain
// description is escaped so its literal markup cannot be counted as a link.
async function nativeBodies(kind: NativeCatalogAuditKind, ids: number[]) {
  const where = { id: { in: ids } }
  const live = { ...where, status: 'PUBLISHED', access: 'PUBLIC', audienceGroups: '', publishedAt: { lte: new Date() } }
  switch (kind) {
    case 'software': {
      const rows = await db.softwareTitle.findMany({ where: live, select: { id: true, content: true, summary: true } })
      return rows.map(row => ({ id: row.id, content: row.content || plain(row.summary) }))
    }
    case 'game': {
      const rows = await db.gameTitle.findMany({ where: live, select: { id: true, content: true, summary: true } })
      return rows.map(row => ({ id: row.id, content: row.content || plain(row.summary) }))
    }
    case 'title': {
      const rows = await db.cinemaTitle.findMany({ where: live, select: { id: true, summary: true } })
      return rows.map(row => ({ id: row.id, content: renderEditorialText(row.summary) }))
    }
    case 'album': {
      const rows = await db.musicAlbum.findMany({ where: live, select: { id: true, description: true } })
      return rows.map(row => ({ id: row.id, content: row.description }))
    }
    case 'artist': {
      const { getMusicSettings } = await import('@/modules/music/server/admin')
      if (!(await getMusicSettings(true)).showArtistBiography) return []
      const rows = await db.musicArtist.findMany({ where: { ...where, mergedIntoId: null }, select: { id: true, bio: true } })
      return rows.map(row => ({ id: row.id, content: renderEditorialText(row.bio) }))
    }
    case 'person': {
      const { getCinemaSettings } = await import('@/modules/cinema/server/admin')
      if (!(await getCinemaSettings(true)).showPersonBiography) return []
      const rows = await db.cinemaPerson.findMany({
        where: { ...where, mergedIntoId: null, credits: { some: { title: {
          status: 'PUBLISHED', audienceGroups: '', publishedAt: { lte: new Date() },
        } } } },
        select: { id: true, bio: true },
      })
      return rows.map(row => ({ id: row.id, content: renderEditorialText(row.bio) }))
    }
    case 'product': {
      const rows = await db.product.findMany({ where: { ...where, ...publicProductWhere, access: 'PUBLIC' }, select: { id: true, description: true } })
      return rows.map(row => ({ id: row.id, content: cleanRichText(row.description) }))
    }
    case 'studio': {
      const rows = await db.studio.findMany({ where, select: { id: true, summary: true } })
      return rows.map(row => ({ id: row.id, content: plain(row.summary) }))
    }
    case 'business': {
      const rows = await db.businessProfile.findMany({ where: { ...where, status: 'PUBLISHED', OR: [{ kind: { not: 'SELLER' } }, { seller: { is: { status: 'ACTIVE' } } }] },
        select: { id: true, description: true } })
      return rows.map(row => ({ id: row.id, content: plain(row.description) }))
    }
    case 'prompt': {
      const rows = await db.promptTemplate.findMany({ where: { ...where, status: 'PUBLISHED', audienceGroups: '', publishedAt: { lte: new Date() } },
        select: { id: true, summary: true } })
      return rows.map(row => ({ id: row.id, content: plain(row.summary) }))
    }
  }
}

/** Use the catalog registry's guest visibility and stable ID ordering. */
export async function nativeCatalogAuditWindow(kind: NativeCatalogAuditKind, after: number, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const rows = await publicCatalogPage(kind, after, windowSize + 1)
  if (!rows?.length) return { sources: [], next: null }
  const window = rows.slice(0, windowSize)
  const visible = window.filter(row => row.access === 'PUBLIC')
  signal?.throwIfAborted()
  const bodies = visible.length ? await nativeBodies(kind, visible.map(row => row.id)) : []
  const byId = new Map(bodies.map(row => [row.id, row.content]))
  return { sources: visible.flatMap(row => {
    const content = byId.get(row.id)
    return content ? [{ kind, title: row.title, path: row.url, content }] : []
  }), next: rows.length > windowSize ? window[window.length - 1].id : null }
}

export async function* nativeCatalogAuditBatches(signal?: AbortSignal, includeProduct = true) {
  for (const kind of nativeCatalogAuditKinds) {
    if (!includeProduct && kind === 'product') continue
    let after: number | null = 0
    while (after !== null) {
      const window = await nativeCatalogAuditWindow(kind, after, signal)
      yield window.sources
      after = window.next
    }
  }
}
