import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { TRASHED } from '@/modules/content/domain/trash'
import { adminPageParams, adminPageSlice } from '@/modules/content/domain/admin-pagination'
import { artistProfileFilter } from '@/modules/music/domain/artist-profile'
import { assignmentsFor } from '@/modules/taxonomy/server/taxonomy'
import { latinDigits } from '@/shared/text/digits'
import { live, liveTrack } from '@/modules/media/server/queries/core'
import { isMediaOptionSource } from '@/modules/media/domain/admin-options'
import { mediaOptions } from './admin-options'
import type { Resource } from './admin-resource'

/** Only reached through the resource's module and section permission guards. */
export async function readMedia(
  req: NextRequest, type: string, resource: Resource, caller: { authorId: number | null },
  canTrash: boolean, failure: (error: unknown) => Response,
) {
  const params = req.nextUrl.searchParams
  if (params.has('options')) {
    if (!isMediaOptionSource(type)) return err('Options unavailable for this resource', 404)
    return mediaOptions(type, params, caller.authorId)
  }
  // An author's list, counts and single reads are the items they created; artists are shared names and read by all.
  const own = caller.authorId && canTrash ? { createdById: caller.authorId } : null
  const one = Number(req.nextUrl.searchParams.get('id'))
  const offset = Number(req.nextUrl.searchParams.get('skip') || 0)
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100_000) return err('invalid offset', 400)
  const paged = req.nextUrl.searchParams.get('paged') === '1' && !(Number.isSafeInteger(one) && one > 0)
  let pageInfo: ReturnType<typeof adminPageParams> | null = null
  if (paged) {
    try { pageInfo = adminPageParams(req.nextUrl.searchParams) } catch (error) { return err(error instanceof Error ? error.message : 'invalid page', 400) }
  }
  const searchFields: Record<string, string[]> = {
    'music-artists': ['name', 'nameEn', 'slug'],
    'music-albums': ['title', 'titleEn', 'slug'],
    'music-tracks': ['title', 'titleEn', 'slug'],
    'music-playlists': ['title', 'titleEn', 'slug'],
    'cinema-titles': ['title', 'titleEn', 'originalTitle', 'slug'],
    games: ['title', 'titleEn', 'slug'],
    software: ['title', 'titleEn', 'slug'],
    'vip-plans': ['name', 'nameEn', 'slug'],
  }
  const artistPage = type === 'music-artists' && pageInfo
  const rawArtistId = artistPage ? latinDigits(artistPage.query).replace(/^#/, '') : ''
  const artistId = /^\d+$/.test(rawArtistId) && Number(rawArtistId) > 0 && Number(rawArtistId) <= 2_147_483_647 ? Number(rawArtistId) : null
  const asked = Number.isSafeInteger(one) && one > 0 ? { id: one }
    : artistId ? { id: artistId }
    : pageInfo?.query ? { OR: searchFields[type].map(field => ({ [field]: { contains: artistPage ? pageInfo.query.replace(/[\\%_]/g, '\\$&') : pageInfo.query, mode: 'insensitive' } })) } : undefined
  let artistFilter:Record<string,unknown> = {}
  if(type==='music-artists')try{artistFilter=artistProfileFilter(req.nextUrl.searchParams.get('profileFilter')||'')}catch(error){return failure(error)}
  const works = artistPage ? req.nextUrl.searchParams.get('works') : null
  const track = { ...liveTrack(), access: 'PUBLIC' }, album = { ...live(), access: 'PUBLIC' }
  const directWorks = [{ tracks: { some: track } }, { albums: { some: album } }]
  const workFilter = works === 'direct' ? { OR: directWorks }
    : works === 'contributor' ? { credits: { some: { track } }, NOT: directWorks } : undefined
  const where = own ? { ...(asked || {}), ...own }
    : type === 'music-artists' ? { ...asked, ...artistFilter, ...(workFilter && { AND: [workFilter] }), ...(one > 0 ? {} : { mergedIntoId: null }) }
      : asked
  const total = pageInfo ? await resource.delegate(db).count({ where }) as number : 0
  const slice = pageInfo ? adminPageSlice(total, pageInfo.page, pageInfo.size) : null
  const orderBy = artistPage && req.nextUrl.searchParams.get('sort') === 'updated' ? [{ updatedAt: 'desc' }, { id: 'desc' }]
    : Array.isArray(resource.orderBy) || 'id' in resource.orderBy ? resource.orderBy : [resource.orderBy, { id: 'desc' as const }]
  // Authors may read shared artist names, but not other authors' unpublished work titles.
  const related = type==='music-artists' && Number.isSafeInteger(one) && one>0 ? {tracks:{where:caller.authorId?{createdById:caller.authorId}:undefined,take:30,orderBy:{id:'desc'},select:{id:true,title:true,slug:true,status:true}},albums:{where:caller.authorId?{createdById:caller.authorId}:undefined,take:30,orderBy:{id:'desc'},select:{id:true,title:true,slug:true,status:true}}} : {}
  const rows = await resource.delegate(db).findMany({ ...(where ? { where } : {}), orderBy, include: {...resource.include,...related}, skip: slice?.skip ?? offset, ...(slice ? slice.take ? { take: slice.take } : {} : { take: 1000 }) })
  const expanded = resource.expand ? await resource.expand(rows) : rows
  const terms = resource.taxonomy ? await assignmentsFor(resource.taxonomy, expanded.map((row: { id: number }) => row.id)) : null
  const result = type==='music-artists'?expanded.map((row:Record<string,unknown>)=>({...row,profileCanEdit:!row.mergedIntoId&&(!caller.authorId||row.createdById===caller.authorId),profileCanMerge:!row.mergedIntoId&&!caller.authorId})):terms ? expanded.map((row: { id: number }) => ({ ...row, terms: terms.get(row.id) || { ids: [], primary: null } })) : expanded
  if (!pageInfo || !slice) return ok(result)
  const overall = await resource.delegate(db).count(type === 'music-artists' ? { where: { mergedIntoId: null } } : own ? { where: own } : undefined) as number
  const vip = type !== 'music-artists' && type !== 'vip-plans' ? await resource.delegate(db).count({ where: { access: 'MEMBERS', ...(own || {}) } }) as number : null
  const trashed = canTrash ? await resource.delegate(db).count({ where: { status: TRASHED, ...(own || {}) } }) as number : 0
  return ok({ rows: result, total, overall, vip, trashed, mine: !!caller.authorId, page: slice.page, pages: slice.pages })
}
