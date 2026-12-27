import { MEDIA_OPTION_PAGE_SIZE, type MediaOption, type MediaOptionPage, type MediaOptionSource } from '@/modules/media/domain/admin-options'

export async function fetchMediaOptions(
  type: MediaOptionSource,
  query: { q: string; page: number } | { ids: string[] } | { autofill: true },
  signal?: AbortSignal,
): Promise<MediaOptionPage> {
  const params = 'ids' in query
    ? new URLSearchParams({ type, options: 'selected', ids: query.ids.join(',') })
    : 'autofill' in query ? new URLSearchParams({ type, options: 'autofill' })
    : new URLSearchParams({ type, options: 'search', q: query.q, page: String(query.page) })
  const response = await fetch('/api/admin/media-library?' + params, { signal, cache: 'no-store' })
  if (!response.ok) throw new Error('Media options unavailable')
  return response.json()
}

export async function hydrateMediaOptions(type: MediaOptionSource, ids: string[], signal: AbortSignal) {
  const rows: MediaOption[] = []
  for (let offset = 0; offset < ids.length && !signal.aborted; offset += MEDIA_OPTION_PAGE_SIZE) {
    const result = await fetchMediaOptions(type, { ids: ids.slice(offset, offset + MEDIA_OPTION_PAGE_SIZE) }, signal)
    rows.push(...result.rows)
  }
  return rows
}

export async function loadLinkedMedia(type: string, id: number, signal: AbortSignal) {
  const response = await fetch(`/api/admin/media-library?type=${encodeURIComponent(type)}&id=${id}`, { signal })
  if (!response.ok) return null
  const data = await response.json()
  return (Array.isArray(data) ? data : data?.rows || []).find((item: any) => item.id === id)
}

export type TermOption = { id: number; name: string; slug?: string; facet?: string; depth: number; parentId: number | null; count: number }

export async function loadTermOptions(taxonomy: string, signal: AbortSignal) {
  const response = await fetch(`/api/admin/taxonomy?tax=${encodeURIComponent(taxonomy)}&options=1`, { cache: 'no-store', signal })
  if (!response.ok) throw new Error('Taxonomy options failed to load')
  const { options } = await response.json() as { options: TermOption[] }
  return options
}
