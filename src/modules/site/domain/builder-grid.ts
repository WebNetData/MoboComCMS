/** Public grid navigation carries no source, visibility, sort, template or permission settings. */
export const GRID_HEADER = 'x-mobocom-grids'
export const MAX_GRID_PAGE = 10000
export type GridRequest = { page: number; term: string; group: number; facets: boolean }
export type GridGroup = { id: number; name: string; nameEn: string }

export function nativeFilterKeys(params: object) {
  return Object.keys(params).filter(key => !/^mbg_[a-zA-Z0-9_-]{1,64}$/.test(key))
}

export function gridHeader(params: URLSearchParams) {
  const clean = new URLSearchParams()
  for (const [key, value] of params) {
    if (!/^mbg_[a-zA-Z0-9_-]{1,64}$/.test(key) || clean.has(key) || value.length > 100) continue
    if (!/^[1-9]\d{0,4}\.\d{1,10}\.[^\u0000-\u001f]*$/u.test(value)) continue
    clean.set(key, value)
    if (clean.size >= 6) break
  }
  return clean.toString()
}

export function gridRequest(params: URLSearchParams, id: string, filter: string): GridRequest {
  const [page, group, ...term] = (params.get('mbg_' + id) || '').split('.')
  const facets = filter === 'both' || filter === 'category'
  return {
    page: Number.isInteger(+page) && +page > 0 && +page <= MAX_GRID_PAGE ? +page : 1,
    group: facets && Number.isInteger(+group) && +group > 0 && +group <= 2147483647 ? +group : 0,
    term: filter === 'search' || filter === 'both' ? term.join('.').trim().slice(0, 80) : '',
    facets,
  }
}

export function gridLocation(current: string, id: string, { page, group, term }: GridRequest) {
  const url = new URL(current)
  const key = 'mbg_' + id
  const params = new URLSearchParams()
  if (page > 1 || group || term.trim()) params.set(key, page + '.' + group + '.' + term.trim().slice(0, 80))
  for (const [name, value] of url.searchParams) {
    if (name.startsWith('mbg_') && name !== key) params.append(name, value)
  }
  for (const name of [...url.searchParams.keys()]) if (name.startsWith('mbg_')) url.searchParams.delete(name)
  for (const [name, value] of new URLSearchParams(gridHeader(params))) url.searchParams.set(name, value)
  return url.pathname.replace(/^\/+/, '/') + url.search + url.hash
}

/** The pattern follows the result sequence across server pages. */
export function alternateCard(index: number, every: string) {
  return every === 'first' ? index === 0 : index % Number(every) === 0
}
