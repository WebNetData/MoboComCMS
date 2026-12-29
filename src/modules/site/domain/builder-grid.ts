/** Public grid navigation carries no source, visibility, sort, template or permission settings. */
export const GRID_HEADER = 'x-mobocom-grids'
export const MAX_GRID_PAGE = 10000
export const MAX_GRID_GROUPS = 5
export type GridRequest = { page: number; term: string; group: number; groups?: number[]; facets: boolean }
export type GridGroup = { id: number; name: string; nameEn: string }

export const multiFacet = (mode?: string) => mode === 'any' || mode === 'all'
export function gridGroups(ids: number[]) {
  if (ids.length > MAX_GRID_GROUPS || ids.some(id => !Number.isInteger(id) || id <= 0 || id > 2147483647)) return []
  return [...new Set(ids)].sort((a, b) => a - b)
}

export function nativeFilterKeys(params: object) {
  return Object.keys(params).filter(key => !/^mbg_[a-zA-Z0-9_-]{1,64}$/.test(key))
}

export function gridHeader(params: URLSearchParams) {
  const clean = new URLSearchParams()
  for (const [key, value] of params) {
    if (!/^mbg_[a-zA-Z0-9_-]{1,64}$/.test(key) || clean.has(key) || value.length > 141) continue
    if (!/^[1-9]\d{0,4}\.\d{1,10}(?:,\d{1,10}){0,4}\.[^\u0000-\u001f]{0,80}$/.test(value)) continue
    clean.set(key, value)
    if (clean.size >= 6) break
  }
  return clean.toString()
}

export function gridRequest(params: URLSearchParams, id: string, filter: string, mode?: string): GridRequest {
  const [page, group, ...term] = (params.get('mbg_' + id) || '').split('.')
  const facets = filter === 'both' || filter === 'category'
  const multi = facets && multiFacet(mode)
  const groups = facets && /^\d{1,10}(?:,\d{1,10}){0,4}$/.test(group) && (multi || !group.includes(','))
    ? gridGroups(group.split(',').map(Number)) : []
  return {
    page: /^[1-9]\d{0,4}$/.test(page) && +page <= MAX_GRID_PAGE ? +page : 1,
    group: groups[0] ?? 0,
    ...(multi && { groups }),
    term: filter === 'search' || filter === 'both' ? term.join('.').trim().slice(0, 80) : '',
    facets,
  }
}

export function gridLocation(current: string, id: string, { page, group, groups, term }: GridRequest) {
  const url = new URL(current)
  const key = 'mbg_' + id
  const params = new URLSearchParams()
  const selected = gridGroups(groups ?? [group]).join(',') || '0'
  if (page > 1 || selected !== '0' || term.trim()) params.set(key, page + '.' + selected + '.' + term.trim().slice(0, 80))
  for (const [name, value] of url.searchParams) {
    if (name.startsWith('mbg_') && name !== key) params.append(name, value)
  }
  for (const name of [...url.searchParams.keys()]) if (name.startsWith('mbg_')) url.searchParams.delete(name)
  for (const [name, value] of new URLSearchParams(gridHeader(params))) url.searchParams.set(name, value)
  return url.pathname.replace(/^\/+/, '/') + url.search + url.hash
}

/** Keep both ends reachable without building a button per result page. */
export function gridPageNumbers(page: number, pages: number): (number | 'gap')[] {
  const last = Math.min(MAX_GRID_PAGE, Math.trunc(pages))
  if (!Number.isFinite(last) || last < 1 || !Number.isFinite(page)) return []
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1)
  const current = Math.trunc(page)
  if (current <= 4) return [1, 2, 3, 4, 5, 'gap', last]
  if (current >= last - 3) return [1, 'gap', last - 4, last - 3, last - 2, last - 1, last]
  return [1, 'gap', current - 1, current, current + 1, 'gap', last]
}

/** The pattern follows the result sequence across server pages. */
export function alternateCard(index: number, every: string) {
  return every === 'first' ? index === 0 : index % Number(every) === 0
}
