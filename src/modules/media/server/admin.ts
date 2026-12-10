import { NextRequest } from 'next/server'
import { recordRevision, type RestoreCommit } from '@/modules/content/server/revisions'
import { mediaRevisionState, restoreMediaRelations } from '@/modules/media/server/revision-state'
import { syncCredits } from '@/modules/cinema/server/people'
import { resolveTitleFormat } from '@/modules/cinema/server/formats'
import { MEDIA_RESOURCE_TYPE, contentChanged } from '@/modules/content/server/events'
import { db } from '@/platform/database/prisma'
import { mediaPublicationIssues } from '@/modules/media/domain/publication'
import { assertCanonicalSourceSlugAvailable } from '@/modules/content/server/canonical-alias'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import { TRASHED, isTrashed, restoreData, trashData } from '@/modules/content/domain/trash'
import { tellTrashDecision } from '@/modules/content/server/trash-notice'
import { completeTrashCase, reopenTrashCase } from '@/modules/moderation/server/cases'
import { auditAdmin, auditAdminStrict } from '@/platform/audit/server'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject } from '@/platform/http/read-json'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { ArtistProfileError, artistProfilePatch, artistExpectedUpdate, artistProfileFilter } from '@/modules/music/domain/artist-profile'
import { moduleGuard } from '@/extensions/server/modules'
import { validateCover } from '@/shared/content/cover'
import { cleanRichText } from '@/shared/content/sanitize'
import { legacyNumber, normalizeCurrency, toMinor, BASE_CURRENCY } from '@/shared/money'
import { cleanLinks, cleanRecords, cleanRequirements, joinList, normalizeLicense, slugOf, splitList, type LinkOwner } from '@/modules/media/domain/media'
import { PRICED_LINK_OWNERS, normalizeLinkPrice } from '@/modules/paywall/domain/paywall'
import { cleanCodes, cleanReleases, cleanStoreLinks, codesOf } from '@/modules/games/domain/games'
import { knownCodes, knownLinkAudio, knownNames } from '@/modules/vocabulary/server/vocabulary'
import { normalizeAccess, parsePerks } from '@/modules/membership/domain/membership'
import { assignTerms, assignmentsFor, projectedTermFields, recountAfterWrite, removeOwner } from '@/modules/taxonomy/server/taxonomy'
import { imdbIdentifier } from '@/modules/cinema/domain/metadata'
import type { Taxonomy } from '@/modules/taxonomy/domain/taxonomy'
import { bulkSameOrigin, readBulkInput } from '@/modules/content/server/bulk'
import { publicPathFor, queueIndexNow } from '@/modules/seo/server/indexnow'
import { adminPageParams, adminPageSlice } from '@/modules/content/domain/admin-pagination'
import { latinDigits } from '@/shared/text/digits'
import { live, liveTrack } from '@/modules/media/server/queries/core'
import { scheduleTrackRelease } from '@/modules/music/server/release-notifications'
import { schedulePeoplePublication } from '@/modules/cinema/server/people-notifications'
import { scheduleEpisodeAirings, type AiringEpisode } from '@/modules/cinema/server/episode-notifications'
import { currentSoftwareVersions, projectSoftwareVersion } from '@/modules/software/server/current-version'
import { resolveStudioId } from '@/modules/studios/server/identity'
import { cleanAppStores, cleanMinOs, cleanPackageId } from '@/modules/software/domain/app'
import { saveMusicCredits } from '@/modules/music/server/credits'
import { listedPerks } from '@/modules/membership/server/perks'
import { scheduleStudioPublication } from '@/modules/studios/server/publication-notifications'
import { normalizeBilling } from '@/modules/membership/domain/plans'

/**
 * One admin CRUD endpoint for every media/VIP resource:
 *   /api/admin/media-library?type=music-tracks | music-albums | music-artists | music-playlists | cinema-titles | games | software | vip-plans
 * Each resource declares its module, permissions and how a request body becomes row data.
 */

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0]
type Input = Record<string, unknown>
type Resource = {
  module: string
  perms: string[]
  delegate: (tx: Tx | typeof db) => any
  orderBy: Record<string, 'asc' | 'desc'>[] | Record<string, 'asc' | 'desc'>
  include?: Record<string, unknown>
  parse: (body: Input, existing: Record<string, any> | null) => Promise<Input> | Input
  /** Nested data saved in the same transaction (links, seasons…). */
  afterSave?: (tx: Tx, id: number, body: Input) => Promise<void>
  /** Extra fields for the admin form (links, seasons…). */
  expand?: (rows: any[]) => Promise<any[]>
  onDelete?: (tx: Tx, id: number) => Promise<void>
  label: (row: Record<string, any>) => string
  /** Section taxonomy the items are filed under (`terms` in the form). */
  taxonomy?: Taxonomy
  /** Other taxonomies a save of this resource can change the counts of (an album files its songs' language). */
  alsoCounts?: Taxonomy[]
}

const text = (value: unknown, max = 300) => String(value ?? '').trim().slice(0, max)
const int = (value: unknown, min: number, max: number, fallback: number | null = null) => {
  if (value === '' || value === null || value === undefined) return fallback
  const n = Math.round(Number(value))
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`عدد نامعتبر / Invalid number: ${value}`)
  return n
}
const float = (value: unknown, min: number, max: number) => {
  if (value === '' || value === null || value === undefined) return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`عدد نامعتبر / Invalid number: ${value}`)
  return Math.round(n * 10) / 10
}
const bool = (value: unknown) => value === true || value === 'true' || value === 'on'
const status = (value: unknown) => (value === 'DRAFT' ? 'DRAFT' : 'PUBLISHED')
const date = (value: unknown) => {
  if (!value) return null
  const d = new Date(String(value))
  if (!Number.isFinite(d.getTime())) throw new Error('تاریخ نامعتبر / Invalid date')
  return d
}
/** Audio/image/file URL: site path or http(s). */
const mediaUrl = (value: unknown) => {
  const url = text(value, 2000)
  if (!url) return ''
  if (/^\/(?!\/)[^\s<>\\]*$/.test(url)) return url
  try { if (['http:', 'https:'].includes(new URL(url).protocol) && !/[\s<>\\]/.test(url)) return url } catch { /* invalid */ }
  throw new Error(`نشانی نامعتبر / Invalid URL: ${url.slice(0, 60)}`)
}
const html = (value: unknown, max = 60000) => cleanRichText(String(value ?? '').slice(0, max))

/** Only keys present in the body are updated (PATCH semantics). */
function pickDefined(input: Input): Input {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined))
}
const has = (body: Input, key: string) => Object.prototype.hasOwnProperty.call(body, key)
/** Stored term counts follow what was just saved, in the resource's own taxonomy and any it files into. */
const recountFor = async (resource: Resource, context: { type: string; operation: string; id?: number | string }) => {
  for (const taxonomy of [resource.taxonomy, ...(resource.alsoCounts || [])]) if (taxonomy) await recountAfterWrite(taxonomy, { operation: context.operation, resource: context.type, id: context.id })
}
const when = <T>(body: Input, key: string, fn: (value: unknown) => T): T | undefined => (has(body, key) ? fn(body[key]) : undefined)

/**
 * Reconciles links by URL instead of replacing them, so an edited item keeps
 * its link ids — and with them click counts, broken-link reports and the
 * disabled flag set by link or copyright moderation.
 */
async function saveLinks(tx: Tx, ownerType: LinkOwner, ownerId: number, input: unknown) {
  const links = await knownLinkAudio(tx, cleanLinks(input))
  const prices = linkPriceInputs(input, ownerType)
  const existing = await tx.mediaLink.findMany({ where: { ownerType, ownerId }, orderBy: { id: 'asc' } })
  const unused = [...existing]
  for (const link of links) {
    const index = unused.findIndex((row) => row.url === link.url)
    let id: number
    if (index >= 0) {
      const [row] = unused.splice(index, 1)
      await tx.mediaLink.update({ where: { id: row.id }, data: link })
      id = row.id
    } else {
      id = (await tx.mediaLink.create({ data: { ...link, ownerType, ownerId } })).id
    }
    if (prices.has(link.url)) await saveLinkPrice(tx, id, prices.get(link.url) || null)
  }
  if (unused.length) {
    await tx.mediaLink.deleteMany({ where: { id: { in: unused.map((row) => row.id) } } })
    await tx.paidItem.deleteMany({ where: { ownerType: 'link', ownerId: { in: unused.map((row) => row.id) } } })
  }
}

/** Import appends only new URLs through the same link owner; existing moderation and counters stay intact. */
export async function appendMediaLinks(ownerType: LinkOwner, ownerId: number, input: unknown, client?: Tx) {
  const work = async (tx: Tx) => {
    const old=await tx.mediaLink.findMany({where:{ownerType,ownerId},orderBy:{id:'asc'}})
    const known=new Set(old.map(row=>row.url)), incoming=cleanLinks(input).filter(row=>!known.has(row.url))
    if(!incoming.length)return []
    await saveLinks(tx,ownerType,ownerId,[...old,...incoming])
    return tx.mediaLink.findMany({where:{ownerType,ownerId,id:{notIn:old.map(row=>row.id)}}})
  }
  return client ? work(client) : db.$transaction(work)
}

/**
 * Own prices typed on link rows (url → price). Only rows that carry a `price`
 * key are touched; only titles, games and software keep stable link ids, so
 * only their links can be sold on their own.
 */
function linkPriceInputs(input: unknown, ownerType: LinkOwner) {
  const out = new Map<string, ReturnType<typeof normalizeLinkPrice>>()
  if (!(PRICED_LINK_OWNERS as readonly string[]).includes(ownerType) || !Array.isArray(input)) return out
  for (const raw of input) {
    if (!raw || typeof raw !== 'object' || !('price' in raw)) continue
    const row = raw as Record<string, unknown>
    try { out.set(String(row.url || '').trim().slice(0, 2000), normalizeLinkPrice(row)) } catch (error) {
      throw new Error(`قیمت لینک «${String(row.label || row.quality || row.url).slice(0, 40)}»: ${error instanceof Error ? error.message : 'نامعتبر'}`)
    }
  }
  return out
}

async function saveLinkPrice(tx: Tx, linkId: number, rule: ReturnType<typeof normalizeLinkPrice>) {
  if (!rule) { await tx.paidItem.deleteMany({ where: { ownerType: 'link', ownerId: linkId } }); return }
  await tx.paidItem.upsert({ where: { ownerType_ownerId: { ownerType: 'link', ownerId: linkId } }, create: { ownerType: 'link', ownerId: linkId, ...rule }, update: rule })
}

async function linksFor(ownerType: LinkOwner, ids: number[]) {
  if (!ids.length) return new Map<number, any[]>()
  const rows = await db.mediaLink.findMany({ where: { ownerType, ownerId: { in: ids } }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
  const priced = (PRICED_LINK_OWNERS as readonly string[]).includes(ownerType) && rows.length
    ? new Map((await db.paidItem.findMany({ where: { ownerType: 'link', ownerId: { in: rows.map((row) => row.id) } } })).map((rule) => [rule.ownerId, rule]))
    : new Map()
  const map = new Map<number, any[]>()
  for (const row of rows) {
    const rule = priced.get(row.id)
    const price = rule ? { price: rule.priceMinor.toString(), priceVip: rule.vipAccess === 'NONE' ? 'NONE' : 'FREE', sales: rule.sales } : {}
    map.set(row.ownerId, [...(map.get(row.ownerId) || []), { id: row.id, label: row.label, kind: row.kind, quality: row.quality, size: row.size, audio: row.audio, subtitle: row.subtitle, language: row.language, url: row.url, access: row.access, sortOrder: row.sortOrder, disabled: row.disabled, clicks: row.clicks, ...price }])
  }
  return map
}

const RESOURCES: Record<string, Resource> = {
  'music-artists': {
    module: 'music', perms: ['music.manage'],
    delegate: (t) => t.musicArtist, orderBy: { id: 'desc' },
    include: { _count: { select: { tracks: true, albums: true } } },
    label: (row) => row.name,
    parse: (b, existing) => pickDefined({
      slug: when(b, 'slug', (v) => slugOf(v)) ?? (existing ? undefined : slugOf(b.nameEn || b.name)),
      ...artistProfilePatch(b,!existing),
      featured: when(b, 'featured', bool),
    }),
  },
  'music-albums': {
    taxonomy: 'music', alsoCounts: ['music-language'], module: 'music', perms: ['music.manage'],
    delegate: (t) => t.musicAlbum, orderBy: { publishedAt: 'desc' }, include: { artist: { select: { name: true } } },
    label: (row) => row.title,
    // Language is filed per song. `trackTerms` on an album files every song it holds at once; left out, the
    // songs keep what they have. An album has no language of its own, so nothing is read back into the form.
    afterSave: async (tx, id, body) => {
      if (!has(body, 'trackTerms')) return
      const picked = body.trackTerms as { ids?: unknown } | null
      if (!picked || !Array.isArray(picked.ids) || !picked.ids.length) return
      for (const track of await tx.musicTrack.findMany({ where: { albumId: id }, select: { id: true } })) await assignTerms(tx, 'music-language', track.id, picked)
    },
    parse: async (b, existing) => {
      const artistId = when(b, 'artistId', (v) => int(v, 1, 2 ** 31 - 1))
      if (!existing && !artistId) throw new Error('هنرمند را انتخاب کنید / Choose an artist')
      return pickDefined({
        slug: when(b, 'slug', (v) => slugOf(v)) ?? (existing ? undefined : slugOf(b.titleEn || b.title)),
        title: when(b, 'title', (v) => text(v, 200)),
        titleEn: when(b, 'titleEn', (v) => text(v, 200)),
        artistId: artistId ?? undefined,
        cover: when(b, 'cover', validateCover),
        year: when(b, 'year', (v) => int(v, 1900, 2100)),
        genre: when(b, 'genre', (v) => joinList(v, 6)),
        albumType: when(b, 'albumType', (v) => text(v, 40).toUpperCase()),
        description: when(b, 'description', (v) => html(v, 20000)),
        access: when(b, 'access', normalizeAccess),
        status: when(b, 'status', status),
        featured: when(b, 'featured', bool),
        publishedAt: when(b, 'publishedAt', (v) => date(v) || new Date()),
      })
    },
  },
  'music-tracks': {
    taxonomy: 'music-language', module: 'music', perms: ['music.manage'],
    delegate: (t) => t.musicTrack, orderBy: { publishedAt: 'desc' }, include: { artist: { select: { name: true } }, album: { select: { title: true } } },
    label: (row) => row.title,
    // Who else made the song: replaced as a whole when the form sends it (see saveMusicCredits).
    afterSave: async (tx, id, b) => { if (has(b, 'credits')) await saveMusicCredits(tx, id, b.credits) },
    expand: async (rows) => {
      const credits = rows.length ? await db.musicCredit.findMany({ where: { trackId: { in: rows.map((row) => row.id) } }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { trackId: true, role: true, artistId: true } }) : []
      return rows.map((row) => ({ ...row, credits: credits.filter((credit) => credit.trackId === row.id).map((credit) => ({ role: credit.role, artistId: String(credit.artistId) })) }))
    },
    parse: (b, existing) => {
      const artistId = when(b, 'artistId', (v) => int(v, 1, 2 ** 31 - 1))
      if (!existing && !artistId) throw new Error('هنرمند را انتخاب کنید / Choose an artist')
      return pickDefined({
        slug: when(b, 'slug', (v) => slugOf(v)) ?? (existing ? undefined : slugOf(`${b.titleEn || b.title}-${Date.now().toString(36).slice(-4)}`)),
        title: when(b, 'title', (v) => text(v, 200)),
        titleEn: when(b, 'titleEn', (v) => text(v, 200)),
        artistId: artistId ?? undefined,
        albumId: when(b, 'albumId', (v) => int(v, 1, 2 ** 31 - 1)),
        trackNo: when(b, 'trackNo', (v) => int(v, 0, 999, 0) ?? 0),
        cover: when(b, 'cover', validateCover),
        audioUrl: when(b, 'audioUrl', mediaUrl),
        audioHqUrl: when(b, 'audioHqUrl', mediaUrl),
        duration: when(b, 'duration', (v) => int(v, 0, 36000, 0) ?? 0),
        genre: when(b, 'genre', (v) => joinList(v, 6)),
        lyrics: when(b, 'lyrics', (v) => html(v, 20000)),
        access: when(b, 'access', normalizeAccess),
        status: when(b, 'status', status),
        featured: when(b, 'featured', bool),
        publishedAt: when(b, 'publishedAt', (v) => date(v) || new Date()),
      })
    },
  },
  'music-playlists': {
    module: 'music', perms: ['music.manage'],
    delegate: (t) => t.musicPlaylist, orderBy: [{ sortOrder: 'asc' }, { id: 'desc' }],
    label: (row) => row.title,
    parse: (b, existing) => pickDefined({
      slug: when(b, 'slug', (v) => slugOf(v)) ?? (existing ? undefined : slugOf(b.titleEn || b.title || `playlist-${Date.now().toString(36)}`)),
      title: when(b, 'title', (v) => text(v, 200)),
      titleEn: when(b, 'titleEn', (v) => text(v, 200)),
      cover: when(b, 'cover', validateCover),
      description: when(b, 'description', (v) => html(v, 10000)),
      trackIds: when(b, 'trackIds', (v) => JSON.stringify((Array.isArray(v) ? v : []).map(Number).filter((n) => Number.isSafeInteger(n) && n > 0).slice(0, 200))),
      access: when(b, 'access', normalizeAccess),
      status: when(b, 'status', status),
      featured: when(b, 'featured', bool),
      sortOrder: when(b, 'sortOrder', (v) => int(v, -9999, 9999, 0) ?? 0),
    }),
    expand: async (rows) => rows.map((row) => ({ ...row, trackIds: (() => { try { return (JSON.parse(row.trackIds || '[]') as number[]).map(String) } catch { return [] } })() })),
  },
  'cinema-titles': {
    taxonomy: 'cinema', module: 'cinema', perms: ['cinema.manage'],
    delegate: (t) => t.cinemaTitle, orderBy: { publishedAt: 'desc' },
    label: (row) => row.title,
    parse: (b, existing) => pickDefined({
      slug: when(b, 'slug', (v) => slugOf(v)) ?? (existing ? undefined : slugOf(b.titleEn || b.originalTitle || b.title)),
      kind: when(b, 'kind', (v) => (v === 'SERIES' ? 'SERIES' : 'MOVIE')),
      title: when(b, 'title', (v) => text(v, 200)),
      titleEn: when(b, 'titleEn', (v) => text(v, 200)),
      originalTitle: when(b, 'originalTitle', (v) => text(v, 200)),
      poster: when(b, 'poster', validateCover),
      backdrop: when(b, 'backdrop', validateCover),
      year: when(b, 'year', (v) => int(v, 1880, 2100)),
      endYear: when(b, 'endYear', (v) => int(v, 1880, 2100)),
      releaseDate: when(b, 'releaseDate', date),
      imdbRating: when(b, 'imdbRating', (v) => float(v, 0, 10)),
      imdbId: when(b, 'imdbId', imdbIdentifier),
      runtime: when(b, 'runtime', (v) => int(v, 0, 1000, 0) ?? 0),
      ageRating: when(b, 'ageRating', (v) => text(v, 20)),
      countries: when(b, 'countries', (v) => joinList(v, 10)),
      languages: when(b, 'languages', (v) => joinList(v, 10)),
      genres: when(b, 'genres', (v) => joinList(v, 10)),
      director: when(b, 'director', (v) => text(v, 200)),
      producer: when(b, 'producer', (v) => text(v, 300)),
      cast: when(b, 'cast', (v) => JSON.stringify(cleanRecords(v, ['name', 'role', 'image', 'nameEn', 'imdbId'], 40, 300))),
      summary: when(b, 'summary', (v) => html(v, 20000)),
      summaryEn: when(b, 'summaryEn', (v) => text(v, 6000)),
      trailerUrl: when(b, 'trailerUrl', mediaUrl),
      quality: when(b, 'quality', (v) => text(v, 60)),
      dubbed: when(b, 'dubbed', bool),
      subtitle: when(b, 'subtitle', bool),
      seriesStatus: when(b, 'seriesStatus', (v) => (v === 'ENDED' ? 'ENDED' : v === 'ONGOING' ? 'ONGOING' : '')),
      access: when(b, 'access', normalizeAccess),
      status: when(b, 'status', status),
      featured: when(b, 'featured', bool),
      publishedAt: when(b, 'publishedAt', (v) => date(v) || new Date()),
    }),
    afterSave: async (tx, id, b) => {
      if (has(b, 'links')) await saveLinks(tx, 'title', id, b.links)
      // The people of the title follow its director and producer lines and its cast list.
      if (has(b, 'director') || has(b, 'producer') || has(b, 'cast')) await syncCredits(tx, id, b.directorImages, b.peopleNames)
      if (!has(b, 'seasons')) return
      const seasons = Array.isArray(b.seasons) ? b.seasons.slice(0, 60) : []
      // Replace the season/episode tree; episode links are rebuilt with it.
      const old = await tx.cinemaSeason.findMany({ where: { titleId: id }, select: { episodes: { select: { id: true } } } })
      const oldEpisodes = old.flatMap((season: { episodes: { id: number }[] }) => season.episodes.map((episode) => episode.id))
      if (oldEpisodes.length) await tx.mediaLink.deleteMany({ where: { ownerType: 'episode', ownerId: { in: oldEpisodes } } })
      await tx.cinemaSeason.deleteMany({ where: { titleId: id } })
      const seenSeasons = new Set<number>()
      const airings: AiringEpisode[] = []
      for (const [index, raw] of seasons.entries()) {
        const s = (raw && typeof raw === 'object' ? raw : {}) as Input
        const number = int(s.number, 0, 999, index + 1) ?? index + 1
        if (seenSeasons.has(number)) throw new Error(`فصل تکراری / Duplicate season ${number}`)
        seenSeasons.add(number)
        const season = await tx.cinemaSeason.create({ data: { titleId: id, number, name: text(s.name, 120), poster: s.poster ? validateCover(s.poster) : '' } })
        const episodes = Array.isArray(s.episodes) ? s.episodes.slice(0, 200) : []
        const seenEpisodes = new Set<number>()
        for (const [epIndex, epRaw] of episodes.entries()) {
          const e = (epRaw && typeof epRaw === 'object' ? epRaw : {}) as Input
          const epNumber = int(e.number, 0, 9999, epIndex + 1) ?? epIndex + 1
          if (seenEpisodes.has(epNumber)) throw new Error(`قسمت تکراری / Duplicate episode ${number}x${epNumber}`)
          seenEpisodes.add(epNumber)
          const episode = await tx.cinemaEpisode.create({ data: {
            seasonId: season.id, number: epNumber, title: text(e.title, 200), titleEn: text(e.titleEn, 200), summary: html(e.summary, 10000),
            still: e.still ? validateCover(e.still) : '', runtime: int(e.runtime, 0, 1000, 0) ?? 0, airDate: date(e.airDate), access: normalizeAccess(e.access),
          } })
          if (e.links) await saveLinks(tx, 'episode', episode.id, e.links)
          airings.push({ season: number, number: epNumber, airDate: episode.airDate })
        }
      }
      // Followers of the series hear about episodes that air from now on.
      await scheduleEpisodeAirings(tx, id, airings)
    },
    onDelete: async (tx, id) => {
      const seasons = await tx.cinemaSeason.findMany({ where: { titleId: id }, select: { episodes: { select: { id: true } } } })
      const episodes = seasons.flatMap((season: { episodes: { id: number }[] }) => season.episodes.map((episode) => episode.id))
      await tx.mediaLink.deleteMany({ where: { OR: [{ ownerType: 'title', ownerId: id }, ...(episodes.length ? [{ ownerType: 'episode', ownerId: { in: episodes } }] : [])] } })
    },
    expand: async (rows) => {
      const ids = rows.map((row) => row.id)
      const [links, seasons] = await Promise.all([
        linksFor('title', ids),
        db.cinemaSeason.findMany({ where: { titleId: { in: ids } }, orderBy: { number: 'asc' }, include: { episodes: { orderBy: { number: 'asc' } } } }),
      ])
      const episodeLinks = await linksFor('episode', seasons.flatMap((season) => season.episodes.map((episode) => episode.id)))
      return rows.map((row) => ({
        ...row,
        cast: (() => { try { return JSON.parse(row.cast || '[]') } catch { return [] } })(),
        links: links.get(row.id) || [],
        seasons: seasons.filter((season) => season.titleId === row.id).map((season) => ({
          number: season.number, name: season.name, poster: season.poster,
          episodes: season.episodes.map((episode) => ({ ...episode, airDate: episode.airDate ? episode.airDate.toISOString().slice(0, 10) : '', links: episodeLinks.get(episode.id) || [] })),
        })),
      }))
    },
  },
  games: {
    taxonomy: 'games', module: 'games', perms: ['games.manage'],
    delegate: (t) => t.gameTitle, orderBy: { publishedAt: 'desc' },
    label: (row) => row.title,
    parse: (b, existing) => pickDefined({
      slug: when(b, 'slug', (v) => slugOf(v)) ?? (existing ? undefined : slugOf(b.titleEn || b.title)),
      title: when(b, 'title', (v) => text(v, 200)),
      titleEn: when(b, 'titleEn', (v) => text(v, 200)),
      cover: when(b, 'cover', validateCover),
      backdrop: when(b, 'backdrop', validateCover),
      platforms: when(b, 'platforms', (v) => joinList(v, 12)),
      genres: when(b, 'genres', (v) => joinList(v, 8)),
      developer: when(b, 'developer', (v) => text(v, 160)),
      publisher: when(b, 'publisher', (v) => text(v, 160)),
      releaseDate: when(b, 'releaseDate', date),
      score: when(b, 'score', (v) => int(v, 0, 100)),
      userScore: when(b, 'userScore', (v) => float(v, 0, 10)),
      ageRating: when(b, 'ageRating', (v) => text(v, 20)),
      trailerUrl: when(b, 'trailerUrl', mediaUrl),
      screenshots: when(b, 'screenshots', (v) => JSON.stringify(cleanRecords(v, ['src'], 30, 2048).map((shot) => ({ src: validateCover(shot.src) })))),
      summary: when(b, 'summary', (v) => text(v, 3000)),
      content: when(b, 'content', (v) => html(v)),
      pros: when(b, 'pros', (v) => JSON.stringify(cleanRecords(v, ['text'], 20, 300))),
      cons: when(b, 'cons', (v) => JSON.stringify(cleanRecords(v, ['text'], 20, 300))),
      requirements: when(b, 'requirements', (v) => JSON.stringify(cleanRequirements(v))),
      access: when(b, 'access', normalizeAccess),
      status: when(b, 'status', status),
      featured: when(b, 'featured', bool),
      publishedAt: when(b, 'publishedAt', (v) => date(v) || new Date()),
      franchiseId: when(b, 'franchiseId', (v) => int(v, 1, 2_000_000_000)),
      engine: when(b, 'engine', (v) => text(v, 80)),
      modes: when(b, 'modes', cleanCodes),
      localization: when(b, 'localization', cleanCodes),
      releases: when(b, 'releases', (v) => JSON.stringify(cleanReleases(v))),
      playMain: when(b, 'playMain', (v) => int(v, 0, 20000, 0) ?? 0),
      playExtra: when(b, 'playExtra', (v) => int(v, 0, 20000, 0) ?? 0),
      playComplete: when(b, 'playComplete', (v) => int(v, 0, 20000, 0) ?? 0),
      storeLinks: when(b, 'storeLinks', (v) => JSON.stringify(cleanStoreLinks(v))),
      gameSize: when(b, 'gameSize', (v) => text(v, 40)),
      version: when(b, 'version', (v) => text(v, 60)),
      verdict: when(b, 'verdict', (v) => text(v, 240)),
      editorsChoice: when(b, 'editorsChoice', bool),
      seoTitle: when(b, 'seoTitle', (v) => text(v, 120)),
      seoDescription: when(b, 'seoDescription', (v) => text(v, 320)),
    }),
    afterSave: async (tx, id, b) => { if (has(b, 'links')) await saveLinks(tx, 'game', id, b.links) },
    onDelete: async (tx, id) => {
      const updates = (await tx.gameUpdate.findMany({ where: { gameId: id }, select: { id: true } })).map((row) => row.id)
      await tx.mediaLink.deleteMany({ where: { OR: [{ ownerType: 'game', ownerId: id }, ...(updates.length ? [{ ownerType: 'gameupdate', ownerId: { in: updates } }] : [])] } })
    },
    expand: async (rows) => {
      const links = await linksFor('game', rows.map((row) => row.id))
      const json = (value: string, fallback: unknown) => { try { return JSON.parse(value) } catch { return fallback } }
      return rows.map((row) => ({
        ...row,
        releaseDate: row.releaseDate ? new Date(row.releaseDate).toISOString().slice(0, 10) : '',
        screenshots: json(row.screenshots, []), pros: json(row.pros, []), cons: json(row.cons, []), requirements: json(row.requirements, { min: {}, rec: {} }),
        releases: json(row.releases, []), storeLinks: json(row.storeLinks, []),
        links: links.get(row.id) || [],
      }))
    },
  },
  software: {
    taxonomy: 'software', module: 'software', perms: ['software.manage'],
    delegate: (t) => t.softwareTitle, orderBy: { updatedAt: 'desc' },
    label: (row) => row.title,
    parse: (b, existing) => pickDefined({
      slug: when(b, 'slug', (v) => slugOf(v)) ?? (existing ? undefined : slugOf(b.titleEn || b.title)),
      title: when(b, 'title', (v) => text(v, 200)),
      titleEn: when(b, 'titleEn', (v) => text(v, 200)),
      icon: when(b, 'icon', validateCover),
      cover: when(b, 'cover', validateCover),
      version: when(b, 'version', (v) => text(v, 60)),
      developer: when(b, 'developer', (v) => text(v, 160)),
      publisher: when(b, 'publisher', (v) => text(v, 160)),
      license: when(b, 'license', normalizeLicense),
      platforms: when(b, 'platforms', (v) => joinList(v, 8)),
      category: when(b, 'category', (v) => text(v, 60)),
      size: when(b, 'size', (v) => text(v, 40)),
      website: when(b, 'website', mediaUrl),
      requirements: when(b, 'requirements', (v) => text(v, 2000)),
      screenshots: when(b, 'screenshots', (v) => JSON.stringify(cleanRecords(v, ['src'], 30, 2048).map((shot) => ({ src: validateCover(shot.src) })))),
      summary: when(b, 'summary', (v) => text(v, 3000)),
      content: when(b, 'content', (v) => html(v)),
      changelog: when(b, 'changelog', (v) => html(v, 20000)),
      features: when(b, 'features', (v) => html(v, 20000)),
      installGuide: when(b, 'installGuide', (v) => html(v, 20000)),
      archivePassword: when(b, 'archivePassword', (v) => text(v, 60)),
      packageId: when(b, 'packageId', cleanPackageId),
      minOs: when(b, 'minOs', cleanMinOs),
      appStores: when(b, 'appStores', (v) => JSON.stringify(cleanAppStores(v))),
      access: when(b, 'access', normalizeAccess),
      status: when(b, 'status', status),
      featured: when(b, 'featured', bool),
      releasedAt: when(b, 'releasedAt', date),
      publishedAt: when(b, 'publishedAt', (v) => date(v) || new Date()),
    }),
    afterSave: async (tx, id, b) => { if (has(b, 'links')) await saveLinks(tx, 'software', id, b.links) },
    onDelete: async (tx, id) => {
      const releases = await tx.softwareRelease.findMany({ where: { softwareId: id }, select: { id: true } })
      await tx.mediaLink.deleteMany({ where: { OR: [{ ownerType: 'software', ownerId: id }, ...(releases.length ? [{ ownerType: 'softwarerelease', ownerId: { in: releases.map((row) => row.id) } }] : [])] } })
    },
    expand: async (rows) => {
      const links = await linksFor('software', rows.map((row) => row.id))
      const versions = await currentSoftwareVersions(rows.map((row) => row.id))
      const json = (value: string, fallback: unknown) => { try { return JSON.parse(value) } catch { return fallback } }
      return rows.map((source) => { const row = projectSoftwareVersion(source, versions); return { ...row, releasedAt: row.releasedAt ? new Date(row.releasedAt).toISOString().slice(0, 10) : '', screenshots: json(row.screenshots, []), appStores: json(row.appStores, []), links: links.get(row.id) || [] } })
    },
  },
  'vip-plans': {
    module: 'membership', perms: ['membership.manage', 'plans.manage'],
    delegate: (t) => t.membershipPlan, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    label: (row) => row.name,
    parse: (b, existing) => {
      const currency = normalizeCurrency(has(b, 'currency') ? b.currency : existing?.currency || BASE_CURRENCY)
      const out: Input = pickDefined({
        slug: when(b, 'slug', (v) => slugOf(v)) ?? (existing ? undefined : slugOf(b.nameEn || `vip-${b.days || ''}`)),
        name: when(b, 'name', (v) => text(v, 120)),
        nameEn: when(b, 'nameEn', (v) => text(v, 120)),
        description: when(b, 'description', (v) => text(v, 1000)),
        descriptionEn: when(b, 'descriptionEn', (v) => text(v, 1000)),
        days: when(b, 'days', (v) => int(v, 1, 3650)),
        currency: has(b, 'currency') ? currency : undefined,
        perks: when(b, 'perks', (v) => JSON.stringify(parsePerks(typeof v === 'string' ? v : JSON.stringify(v)))),
        highlight: when(b, 'highlight', bool),
        active: when(b, 'active', bool),
        sortOrder: when(b, 'sortOrder', (v) => int(v, -9999, 9999, 0) ?? 0),
        tierId: when(b, 'tierId', (v) => Number(v) || null),
        billing: when(b, 'billing', normalizeBilling),
        fixedEndsAt: when(b, 'fixedEndsAt', (v) => (v ? new Date(String(v)) : null)),
        trialDays: when(b, 'trialDays', (v) => int(v, 0, 365, 0) ?? 0),
        maxMembers: when(b, 'maxMembers', (v) => int(v, 0, 1_000_000, 0) ?? 0),
        payWhatYouWant: when(b, 'payWhatYouWant', bool),
        hidden: when(b, 'hidden', bool),
        seats: when(b, 'seats', (v) => int(v, 0, 10_000, 0) ?? 0),
        requiresApproval: when(b, 'requiresApproval', bool),
      })
      for (const [key, column] of [['compareAt', 'compareAtMinor'], ['signupFee', 'signupFeeMinor'], ['trialPrice', 'trialPriceMinor'], ['minPrice', 'minPriceMinor']] as const) if (has(b, key)) {
        const minor = toMinor(String(b[key] || '0'), currency)
        if (minor < 0n) throw new Error('مبلغ نمی‌تواند منفی باشد / Amounts cannot be negative')
        out[column] = minor
      }
      if (out.billing === 'FIXED' && !out.fixedEndsAt && !existing?.fixedEndsAt) throw new Error('برای دورهٔ تاریخ‌دار، تاریخ پایان لازم است / A fixed plan needs an end date')
      if (has(b, 'price')) {
        const priceMinor = toMinor(String(b.price || '0'), currency)
        if (priceMinor <= 0n) throw new Error('قیمت باید بیشتر از صفر باشد / Price must be positive')
        out.priceMinor = priceMinor
      }
      if (!existing && (!out.days || !out.priceMinor || !out.name)) throw new Error('نام، مدت و قیمت لازم است / Name, days and price are required')
      return out
    },
    expand: async (rows) => rows.map((row) => ({ ...row, compareAt: legacyNumber(row.compareAtMinor, row.currency), signupFee: legacyNumber(row.signupFeeMinor, row.currency), trialPrice: legacyNumber(row.trialPriceMinor, row.currency), minPrice: legacyNumber(row.minPriceMinor, row.currency), compareAtMinor: undefined, signupFeeMinor: undefined, trialPriceMinor: undefined, minPriceMinor: undefined, price: legacyNumber(row.priceMinor, row.currency), priceMinor: undefined, perks: (() => { try { return JSON.parse(row.perks || '[]') } catch { return [] } })() })),
  },
}

const PUBLISHABLE = new Set(['music-albums', 'music-tracks', 'music-playlists', 'cinema-titles', 'games', 'software'])

/**
 * What a section author may write here, with their section's author permission. An author is held to the items
 * they created (`createdById`). `trash` says the item has a status, so a delete they ask for waits in the trash;
 * an artist has none and is a name several items share, so an author reads every artist and never deletes one.
 */
const AUTHORED: Record<string, { permission: string; trash: boolean }> = {
  'music-artists': { permission: 'music.author', trash: false },
  'music-albums': { permission: 'music.author', trash: true },
  'music-tracks': { permission: 'music.author', trash: true },
  'cinema-titles': { permission: 'cinema.author', trash: true },
  games: { permission: 'games.author', trash: true },
  software: { permission: 'software.author', trash: true },
}
/** Whether items of this kind can be in the trash at all. */
const trashable = (type: string) => AUTHORED[type]?.trash === true
/** Where the author of each kind of item finds their list. */
const AUTHOR_LIST: Record<string, string> = { 'music-albums': '/admin/music/library', 'music-tracks': '/admin/music/library', 'cinema-titles': '/admin/cinema/titles', games: '/admin/games/titles', software: '/admin/software/titles' }
/** The answer to an author's delete request, when the row a manager just decided on was waiting in the trash. */
const tellDecision = (type: string, row: Record<string, any>, decidedById: number, decision: 'restored' | 'deleted') =>
  tellTrashDecision({ askedById: row.trashedById, askedAt: row.trashedAt, decidedById, decision, kind: type, id: row.id, title: RESOURCES[type].label(row), href: AUTHOR_LIST[type] || '/admin' })

/** The caller as a manager of the resource (`authorId` null) or as an author of its section (their own id). */
async function authorize(req: NextRequest, resource: Resource, type = '') {
  for (const perm of resource.perms) {
    const admin = await requirePerm(req, perm)
    if (admin) return { admin, authorId: null as number | null }
  }
  const authored = AUTHORED[type]
  const writer = authored ? await requirePerm(req, authored.permission) : null
  return writer ? { admin: writer, authorId: writer.id as number | null } : null
}

function resourceOf(req: NextRequest): [string, Resource] | null {
  const type = String(req.nextUrl.searchParams.get('type') || '')
  return RESOURCES[type] ? [type, RESOURCES[type]] : null
}

function failure(error: unknown) {
  if (error instanceof ArtistProfileError) return err(error.message,error.status)
  const message = error instanceof Error ? error.message : 'Invalid input'
  if (/Unique constraint/i.test(message)) return err('این نشانی (slug) قبلاً استفاده شده / This slug is already used', 409)
  if (/Foreign key/i.test(message)) return err('مورد مرتبط پیدا نشد / Related item not found', 400)
  return err(message.slice(0, 300))
}

export async function GET(req: NextRequest) {
  const found = resourceOf(req)
  if (!found) return err('Unknown resource', 404)
  const [type, resource] = found
  const off = await moduleGuard(resource.module)
  if (off) return off
  const caller = await authorize(req, resource, type)
  if (!caller) return err('forbidden', 403)
  // An author's list, counts and single reads are the items they created; artists are shared names and read by all.
  const own = caller.authorId && trashable(type) ? { createdById: caller.authorId } : null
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
  const trashed = trashable(type) ? await resource.delegate(db).count({ where: { status: TRASHED, ...(own || {}) } }) as number : 0
  return ok({ rows: result, total, overall, vip, trashed, mine: !!caller.authorId, page: slice.page, pages: slice.pages })
}

/**
 * Saves one item exactly as the admin form does (validation, nested links/seasons,
 * section categories). Shared with the bulk import engine; the caller recounts taxonomy.
 */
/** `actor` is the staff member saving through the admin form; an import passes none and is recorded as such. */
export async function saveMediaItem(type: string, body: Input, id: number | null, actor: { id: number; email: string } | null = null, options: { client?: Tx; audit?: (tx:Tx,row:Record<string,any>)=>Promise<unknown>; beforeWrite?: (tx: Tx) => Promise<void>; afterWrite?: (tx: Tx, id: number) => Promise<void> } = {}): Promise<{ row: Record<string, any>; existing: Record<string, any> | null }> {
  const resource = RESOURCES[type]
  if (!resource) throw new Error(`Unknown resource: ${type}`)
  const reader = options.client || db
  const existing = id ? await resource.delegate(reader).findUnique({ where: { id } }) : null
  const revisionBefore = await mediaRevisionState(type, existing, reader)
  if (type === 'music-artists' && existing?.mergedIntoId) throw new ArtistProfileError('این پروفایل ادغام شده است؛ پروفایل اصلی را ویرایش کنید', 409)
  if (id && !existing) throw new Error('not found')
  const data = await resource.parse(body, existing)
  const expected=type==='music-artists'&&id?artistExpectedUpdate(body):null
  const write = async (tx: Tx) => {
    await options.beforeWrite?.(tx)
    if (id && data.status === 'PUBLISHED' && existing?.status !== 'PUBLISHED') {
      const current = await resource.delegate(tx).findUnique({ where: { id } })
      if (!current || current.status !== existing.status || (current.updatedAt && existing.updatedAt && new Date(current.updatedAt).getTime() !== new Date(existing.updatedAt).getTime())) throw new Error('محتوا هم‌زمان تغییر کرده است؛ پیش از انتشار دوباره آن را بررسی کنید')
    }
    if (typeof data.slug === 'string' && data.slug !== existing?.slug) {
      const aliasKind = type === 'cinema-titles' ? 'cinema' : type === 'games' ? 'game' : type === 'software' ? 'software' : null
      if (aliasKind) await assertCanonicalSourceSlugAvailable(aliasKind, data.slug, id || 0, tx)
    }
    if (resource.taxonomy && has(body, 'terms')) Object.assign(data, await projectedTermFields(tx, resource.taxonomy, id, body.terms))
    // Codes of the owner's managed lists: a game's modes and localisations, a software title's licence. A code the
    // item already had stays even when inactive; an unknown licence keeps the one it had (a new title: free).
    const before = existing as Record<string, string> | null
    // A film's genres, countries and languages are names of the owner's lists; an English name (from an import) is
    // saved as the entry it names, anything unknown is dropped (an entry the title already had stays).
    if (type === 'cinema-titles') for (const [key, list] of [['genres', 'GENRE'], ['countries', 'COUNTRY'], ['languages', 'LANGUAGE']] as const) {
      if (typeof data[key] === 'string') data[key] = (await knownNames(tx, 'cinema', list, splitList(data[key] as string, 10), splitList(before?.[key] ?? '', 10))).join(', ')
    }
    // A game's genres and engine are names of the owner's lists (or what the game already had).
    if (type === 'games' && typeof data.genres === 'string') data.genres = (await knownCodes(tx, 'games', 'GENRE', splitList(data.genres as string, 8), splitList(before?.genres ?? '', 8))).join(', ')
    if (type === 'games' && typeof data.engine === 'string') data.engine = data.engine ? (await knownCodes(tx, 'games', 'ENGINE', [data.engine as string], before?.engine ? [before.engine] : []))[0] ?? before?.engine ?? '' : ''
    if (type === 'games') for (const [key, list] of [['modes', 'MODE'], ['localization', 'LOCALIZATION']] as const) if (typeof data[key] === 'string') data[key] = (await knownCodes(tx, 'games', list, codesOf(data[key] as string), codesOf(before?.[key]))).join(', ')
    // A mobile app's stores: those the APP_STORE list knows (or the title already had).
    if (type === 'software' && typeof data.appStores === 'string') {
      const links = cleanAppStores(data.appStores), had = cleanAppStores(before?.appStores ?? '[]').map((link) => link.store)
      const known = new Set(await knownCodes(tx, 'software', 'APP_STORE', links.map((link) => link.store), had))
      data.appStores = JSON.stringify(links.filter((link) => known.has(link.store)))
    }
    // A song's or album's genres: names the GENRE list knows (or the item already had); an album's release type: a
    // known code, else the one it had (a new album: ALBUM).
    if ((type === 'music-tracks' || type === 'music-albums') && typeof data.genre === 'string') data.genre = (await knownCodes(tx, 'music', 'GENRE', splitList(data.genre as string, 6), splitList(before?.genre ?? '', 6))).join(', ')
    if (type === 'music-albums' && typeof data.albumType === 'string') data.albumType = (await knownCodes(tx, 'music', 'ALBUM_TYPE', [data.albumType], before?.albumType ? [before.albumType] : []))[0] ?? before?.albumType ?? 'ALBUM'
    // A VIP plan's listed perks keep their code with the entry's text; unknown codes become free lines or go.
    if (type === 'vip-plans' && typeof data.perks === 'string') data.perks = JSON.stringify(await listedPerks(tx, parsePerks(data.perks as string), parsePerks(before?.perks ?? '[]')))
    if (type === 'software' && typeof data.license === 'string') data.license = (await knownCodes(tx, 'software', 'LICENSE', [data.license], before?.license ? [before.license] : []))[0] ?? before?.license ?? 'FREE'
    // A title's format sets its kind; a kind alone keeps a fitting format or takes that kind's default.
    if (type === 'cinema-titles' && (!existing || has(body, 'formatId') || has(body, 'kind'))) Object.assign(data, await resolveTitleFormat(tx, body, existing as { formatId: number | null; kind: string } | null, data.kind as string | undefined))
    if (type === 'games' || type === 'software') {
      for (const role of ['developer', 'publisher'] as const) {
        if (data[role] !== undefined) data[`${role}StudioId`] = await resolveStudioId(tx, data[role])
      }
    }
    // Who created an item is written once, by the admin form; an import has no staff member behind it.
    let saved: any // Resource delegates retain their existing heterogeneous row contract.
    if (expected && id) {
      const claim=await tx.musicArtist.updateMany({where:{id,updatedAt:expected},data:{...data,updatedAt:new Date(Math.max(Date.now(),expected.getTime()+1))}})
      if(!claim.count)throw new ArtistProfileError('پروفایل هم‌زمان تغییر کرده است؛ نسخهٔ تازه را دریافت کنید',409)
      saved=await tx.musicArtist.findUniqueOrThrow({where:{id}})
    } else saved = id ? await resource.delegate(tx).update({ where: { id }, data }) : await resource.delegate(tx).create({ data: AUTHORED[type] && actor ? { ...data, createdById: actor.id } : data })
    if (type === 'games' || type === 'software') await scheduleStudioPublication(tx, type === 'games' ? 'game' : 'software', saved, existing)
    if (type === 'music-tracks') await scheduleTrackRelease(tx, saved, existing)
    if (resource.afterSave) await resource.afterSave(tx, saved.id, body)
    if (saved.status === 'PUBLISHED' && existing?.status !== 'PUBLISHED') {
      const issues = await mediaPublicationIssuesIn(tx, type, saved)
      if (issues.length) throw new Error(`پیش از انتشار این موارد را تکمیل کنید: ${issues.map(issue => issue.label).join('، ')}`)
    }
    if (resource.taxonomy && has(body, 'terms')) await assignTerms(tx, resource.taxonomy, saved.id, body.terms)
    await options.afterWrite?.(tx, saved.id)
    if (type === 'cinema-titles') await schedulePeoplePublication(tx, saved, existing as { id: number; status: string; publishedAt: Date } | null)
    if (options.audit) await options.audit(tx,saved)
    await recordRevision({ entityType: type, entityId: saved.id, before: revisionBefore, after: (await mediaRevisionState(type, saved, tx))!, actor, source: actor ? 'edit' : 'import', client: tx, strict: true })
    return saved
  }
  const row = options.client ? await write(options.client) : await db.$transaction(write, { timeout: 30_000, ...(options.beforeWrite ? { isolationLevel: 'Serializable' as const } : {}) })
  if (!options.client && MEDIA_RESOURCE_TYPE[type]) contentChanged({ type: MEDIA_RESOURCE_TYPE[type], id: row.id }, existing, row)
  return { row, existing }
}

async function mediaPublicationIssuesIn(tx: Tx, type: string, row: Record<string, any>) {
  const related: { links?: number; seasons?: number; episodes?: number; episodesWithoutLinks?: number; albumCover?: string } = {}
  if (type === 'cinema-titles') {
    const seasons = await tx.cinemaSeason.findMany({ where: { titleId: row.id }, select: { episodes: { select: { id: true } } } })
    const episodeIds = seasons.flatMap(season => season.episodes.map(episode => episode.id))
    const [links, episodeLinks] = await Promise.all([
      tx.mediaLink.count({ where: { ownerType: 'title', ownerId: row.id } }),
      episodeIds.length ? tx.mediaLink.groupBy({ by: ['ownerId'], where: { ownerType: 'episode', ownerId: { in: episodeIds } } }).then(rows => rows.length) : Promise.resolve(0),
    ])
    related.links = links; related.seasons = seasons.length; related.episodes = episodeIds.length; related.episodesWithoutLinks = episodeIds.length - episodeLinks
  } else if (type === 'games' || type === 'software') {
    related.links = await tx.mediaLink.count({ where: { ownerType: type === 'games' ? 'game' : 'software', ownerId: row.id } })
  } else if (type === 'music-tracks' && row.albumId) {
    related.albumCover = (await tx.musicAlbum.findUnique({ where: { id: row.albumId }, select: { cover: true } }))?.cover || ''
  }
  return mediaPublicationIssues(type, row, related)
}

/** One item as it is stored, for readers outside this file that know its kind by name. */
export const mediaItemRow = async (type: string, id: number): Promise<Record<string, unknown> | null> => (RESOURCES[type] ? mediaRevisionState(type, await RESOURCES[type].delegate(db).findUnique({ where: { id } })) : null)

/** The permissions and module of a kind of item, for the history of its items. */
export const mediaResource = (type: string) => (Object.hasOwn(RESOURCES, type) ? { perms: RESOURCES[type].perms, module: RESOURCES[type].module } : null)

/**
 * Puts an item's own columns back to an earlier state. `values` is given the item as it is and returns what
 * to write. Versioned relationship snapshots restore through their owner; legacy snapshots leave them alone. Everything that
 * follows a change of the item (search, feeds, the people of a film) follows this one too.
 */
export async function restoreMediaItem(type: string, id: number, values: (current: Record<string, unknown>) => Record<string, unknown>, commit?: RestoreCommit) {
  const resource = RESOURCES[type]
  if (!resource) throw new Error(`Unknown resource: ${type}`)
  const { before, after } = await db.$transaction(async (tx) => {
    const before = await mediaRevisionState(type, await resource.delegate(tx).findUnique({ where: { id } }), tx)
    if (!before) throw Object.assign(new Error('not found'), { status: 404 })
    if (type === 'music-artists' && before.mergedIntoId) throw new ArtistProfileError('پروفایل ادغام شده است؛ تاریخچهٔ پروفایل اصلی را باز کنید', 409)
    const data = values(before), relations = data.__relations
    delete data.__relations
    if (resource.taxonomy && typeof relations === 'string') {
      const terms = JSON.parse(relations).terms
      if (terms) Object.assign(data, await projectedTermFields(tx, resource.taxonomy, id, terms))
    }
    const claimed = await resource.delegate(tx).updateMany({ where: { id, updatedAt: before.updatedAt }, data: { updatedAt: new Date() } })
    if (!claimed.count) throw Object.assign(new Error('این مورد هم‌زمان تغییر کرده است'), { status: 409 })
    const saved = await resource.delegate(tx).update({ where: { id }, data })
    await restoreMediaRelations(tx, type, id, relations)
    if (type === 'cinema-titles') await syncCredits(tx, id)
    const after = (await mediaRevisionState(type, saved, tx))!
    await commit?.(tx, before, after)
    return { before, after }
  }, { isolationLevel: 'Serializable', timeout: 30_000 })
  if (MEDIA_RESOURCE_TYPE[type]) contentChanged({ type: MEDIA_RESOURCE_TYPE[type], id }, before, after)
  await recountFor(resource, { type, operation: 'revision-restore', id })
  return { before, after }
}

/** Deletes one item with its links and section categories (import rollback). */
export async function deleteMediaItem(type: string, id: number, decidedById?: number) {
  const resource = RESOURCES[type]
  if (!resource) throw new Error(`Unknown resource: ${type}`)
  const row = await db.$transaction(async (tx) => {
    if (type === 'games' || type === 'software') await tx.studioPublicationNotification.deleteMany({ where: { itemType: type === 'games' ? 'game' : 'software', itemId: id } })
    if (resource.onDelete) await resource.onDelete(tx, id)
    if (resource.taxonomy) await removeOwner(tx, resource.taxonomy, id)
    const deleted = await resource.delegate(tx).delete({ where: { id } })
    if (deleted.status === TRASHED && decidedById) await completeTrashCase(tx, type, id, decidedById, 'deleted')
    return deleted
  })
  if (MEDIA_RESOURCE_TYPE[type]) contentChanged({ type: MEDIA_RESOURCE_TYPE[type], id }, row, null)
  return row as Record<string, any>
}

/** Recounts a resource's section categories after many writes. */
export async function recountMediaTaxonomy(type: string) {
  const resource = RESOURCES[type]
  if (resource) await recountFor(resource, { type, operation: 'recount' })
}

/** Existing download links of an item (import merges new links with them instead of dropping them). */
export async function mediaLinksOf(ownerType: LinkOwner, id: number) {
  return (await linksFor(ownerType, [id])).get(id) || []
}

async function write(req: NextRequest, mode: 'create' | 'update') {
  const found = resourceOf(req)
  if (!found) return err('Unknown resource', 404)
  const [type, resource] = found
  const off = await moduleGuard(resource.module)
  if (off) return off
  const caller = await authorize(req, resource, type)
  if (!caller) return err('forbidden', 403)
  const admin = caller.admin
  let body:Input|null
  if(type==='music-artists') {
    if(!req.headers.get('origin')||!originIsThisSite(req.headers.get('origin'),req.headers.get('host')||req.nextUrl.host))return err('forbidden',403)
    if(!(await rateLimitStrict(`music.artist:${admin.id}`,30)).ok)return err('تعداد درخواست زیاد است؛ کمی صبر کنید',429)
    try{body=await readJsonObject(req,160000)}catch{return err('محتوای درخواست معتبر نیست',422)}
  } else body = (await req.json().catch(() => null)) as Input | null
  if (!body || typeof body !== 'object') return err('Invalid body')
  const id = mode === 'update' ? Number(body.id) : 0
  if (mode === 'update' && (!Number.isSafeInteger(id) || id <= 0)) return err('invalid id')
  // The trash is entered and left only through its own actions, never by a status a form sends.
  if (body.status === TRASHED) return err('این وضعیت از فرم قابل انتخاب نیست', 400)
  try {
    if (mode === 'update') {
      const held = await resource.delegate(db).findUnique({ where: { id } }) as Record<string, any> | null
      // Someone else's item is not there for an author.
      if (!held || (caller.authorId && held.createdById !== caller.authorId)) return err('not found', 404)
      if (trashable(type) && isTrashed(held as { status: string })) {
        // In the trash nothing is edited. Its author waits for the decision; a manager puts it back (or deletes it).
        if (caller.authorId || body.restore !== true) return err('این مورد در سطل زباله است و تا تصمیم مدیر قابل ویرایش نیست', 409)
        const claimed = await db.$transaction(async tx => {
          const changed = await resource.delegate(tx).updateMany({ where: { id, status: TRASHED }, data: restoreData(held as { status: string; trashedStatus: string }) })
          if (changed.count) await completeTrashCase(tx, type, id, admin.id, 'restored')
          return changed
        })
        if (!claimed.count) return err('این مورد دیگر در سطل زباله نیست', 409)
        const restored = await resource.delegate(db).findUnique({ where: { id } }) as Record<string, any>
        await recountFor(resource, { type, operation: 'trash-restore', id })
        if (MEDIA_RESOURCE_TYPE[type]) contentChanged({ type: MEDIA_RESOURCE_TYPE[type], id }, held, restored)
        await auditAdmin({ req, actor: admin, action: `media.${type}.restore`, targetType: type, targetId: id, metadata: { label: resource.label(restored), status: restored.status } })
        await tellDecision(type, held, admin.id, 'restored')
        return ok({ id, slug: restored.slug, status: restored.status })
      }
      if (body.restore === true) return err('این مورد در سطل زباله نیست', 409)
    }
    const { row } = await saveMediaItem(type, body, mode === 'update' ? id : null, { id: admin.id, email: admin.email }, type==='music-artists'?{audit:(tx,saved)=>auditAdminStrict({req,actor:admin,action:`media.${type}.${mode}`,targetType:type,targetId:saved.id,metadata:{label:resource.label(saved)}},tx)}:{})
    await recountFor(resource, { type, operation: mode, id: row.id })
    if(type!=='music-artists')await auditAdmin({ req, actor: admin, action: `media.${type}.${mode}`, targetType: type, targetId: row.id, metadata: { label: resource.label(row) } })
    return ok({ id: row.id, slug: row.slug, status: row.status }, mode === 'create' ? 201 : 200)
  } catch (error) {
    return failure(error)
  }
}

export const POST = (req: NextRequest) => write(req, 'create')
export const PATCH = (req: NextRequest) => write(req, 'update')

export async function DELETE(req: NextRequest) {
  const found = resourceOf(req)
  if (!found) return err('Unknown resource', 404)
  const [type, resource] = found
  const caller = await authorize(req, resource, type)
  if (!caller) return err('forbidden', 403)
  const admin = caller.admin
  const id = Number(req.nextUrl.searchParams.get('id'))
  if (!Number.isSafeInteger(id) || id <= 0) return err('invalid id')
  if (caller.authorId) {
    // An author does not delete: the item goes to the trash and a manager decides.
    const outcome = await trashOwnItem(type, id, caller.authorId)
    if (outcome === 'refused') return err('حذف این مورد با مدیر بخش است', 403)
    if (outcome !== 'trashed') return outcome === 'missing' ? err('not found', 404) : err('این مورد پیش‌تر به سطل زباله رفته است', 409)
    await recountFor(resource, { type, operation: 'trash', id })
    await auditAdmin({ req, actor: admin, action: `media.${type}.trash`, targetType: type, targetId: id })
    return ok({ trashed: true })
  }
  try {
    const row = await db.$transaction(async (tx) => {
      if (type === 'games' || type === 'software') await tx.studioPublicationNotification.deleteMany({ where: { itemType: type === 'games' ? 'game' : 'software', itemId: id } })
      if (resource.onDelete) await resource.onDelete(tx, id)
      if (resource.taxonomy) await removeOwner(tx, resource.taxonomy, id)
      const deleted = await resource.delegate(tx).delete({ where: { id } })
      if (deleted.status === TRASHED) await completeTrashCase(tx, type, id, admin.id, 'deleted')
      return deleted
    })
    await recountFor(resource, { type, operation: 'delete', id })
    await auditAdmin({ req, actor: admin, action: `media.${type}.delete`, targetType: type, targetId: id, metadata: { label: resource.label(row) } })
    if (row.status === TRASHED) await tellDecision(type, row, admin.id, 'deleted')
    if (MEDIA_RESOURCE_TYPE[type]) contentChanged({ type: MEDIA_RESOURCE_TYPE[type], id }, row, null)
    return ok({ deleted: true })
  } catch (error) {
    return failure(error)
  }
}

/** Sends one of an author's own items to the trash: claimed on the state it was read in, so two requests cannot both win. */
async function trashOwnItem(type: string, id: number, authorId: number): Promise<'trashed' | 'missing' | 'already' | 'refused'> {
  const resource = RESOURCES[type]
  const row = await resource.delegate(db).findFirst({ where: { id, createdById: authorId } }) as Record<string, any> | null
  if (!row) return 'missing'
  if (!trashable(type)) return 'refused'
  if (isTrashed(row as { status: string })) return 'already'
  const claimed = await db.$transaction(async tx => {
    const changed = await resource.delegate(tx).updateMany({ where: { id, createdById: authorId, status: row.status }, data: trashData(row as { status: string }, authorId) })
    if (changed.count) await reopenTrashCase(tx, type, id)
    return changed
  })
  if (!claimed.count) return 'already'
  if (MEDIA_RESOURCE_TYPE[type]) contentChanged({ type: MEDIA_RESOURCE_TYPE[type], id }, row, { ...row, status: TRASHED })
  return 'trashed'
}

/** For the staff moderation overview: items of one kind an author asked to delete, waiting in the trash, oldest request first. */
export async function waitingInTrash(type: string, take = 5) {
  const resource = RESOURCES[type]
  if (!resource || !trashable(type)) return { count: 0, items: [] }
  const where = { status: TRASHED }
  const [count, rows] = await Promise.all([
    resource.delegate(db).count({ where }) as Promise<number>,
    resource.delegate(db).findMany({ where, orderBy: { trashedAt: 'asc' }, take }) as Promise<Record<string, any>[]>,
  ])
  const ids = [...new Set(rows.map((row) => row.trashedById).filter((id) => Number.isSafeInteger(id)))] as number[]
  const names = new Map((ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } }) : []).map((user) => [user.id, user.name || user.email]))
  return { count, items: rows.map((row) => ({ id: row.id as number, text: resource.label(row).slice(0, 160), full: resource.label(row).slice(0, 2000), by: names.get(row.trashedById) || '', about: 'درخواست حذف', at: (row.trashedAt || row.updatedAt) as Date })) }
}

/** Batch editor for the shared media lists; deletion uses the same nested cleanup as single-item deletion. */
export async function BULK(req: NextRequest) {
  const found = resourceOf(req)
  if (!found) return err('Unknown resource', 404)
  const [type, resource] = found
  if (!bulkSameOrigin(req)) return err('forbidden', 403)
  const off = await moduleGuard(resource.module)
  if (off) return off
  const caller = await authorize(req, resource, type)
  if (!caller) return err('forbidden', 403)
  const admin = caller.admin
  const own = caller.authorId ? { createdById: caller.authorId } : {}
  let input: Awaited<ReturnType<typeof readBulkInput>>
  try { input = await readBulkInput(req) } catch (error) { return err(error instanceof Error ? error.message : 'invalid batch', 400) }
  const { ids, action } = input
  if (action !== 'delete' && !PUBLISHABLE.has(type)) return err('status is not available for this resource', 400)
  const failed: { id: number; reason: string }[] = []
  const succeeded: number[] = []

  if (action !== 'delete') {
    try {
      // Someone else's item is not there for an author; an item in the trash changes only by a manager's decision.
      const found = await resource.delegate(db).findMany({ where: { id: { in: ids }, ...own } }) as Record<string, any>[]
      const rows = found.filter((row) => row.status !== TRASHED)
      const known = new Set(found.map((row) => row.id))
      for (const id of ids) if (!known.has(id)) failed.push({ id, reason: 'not found' })
      for (const row of found) if (row.status === TRASHED) failed.push({ id: row.id, reason: 'in the trash' })
      if (rows.length) {
        const status = action === 'publish' ? 'PUBLISHED' : 'DRAFT'
        const approvedIds = await db.$transaction(async (tx) => {
          const permission = caller.authorId ? AUTHORED[type]?.permission : resource.perms.find(perm => admin.permissions === null || admin.permissions.includes(perm))
          if (!permission || !await requirePerm(req, permission, tx)) throw new Error('دسترسی انتشار تغییر کرده است')
          const eligible: Record<string, any>[] = []
          for (const before of rows) {
            const row = await resource.delegate(tx).findFirst({ where: { id: before.id, ...own } })
            if (!row || row.status === TRASHED || (row.updatedAt && before.updatedAt && new Date(row.updatedAt).getTime() !== new Date(before.updatedAt).getTime())) { failed.push({ id: before.id, reason: 'محتوا هم‌زمان تغییر کرده است؛ دوباره بررسی کنید' }); continue }
            if (status === 'PUBLISHED' && row.status !== 'PUBLISHED') {
              const issues = await mediaPublicationIssuesIn(tx, type, row)
              if (issues.length) { failed.push({ id: row.id, reason: issues.map(issue => issue.label).join('، ') }); continue }
            }
            eligible.push(row)
          }
          if (!eligible.length) return [] as number[]
          for (const row of eligible) {
            const claimed = await resource.delegate(tx).updateMany({ where: { id: row.id, status: row.status, ...(row.updatedAt ? { updatedAt: row.updatedAt } : {}), ...own }, data: { status } })
            if (claimed.count !== 1) throw new Error('محتوا هم‌زمان تغییر کرده است؛ دوباره بررسی کنید')
          }
          if (type === 'music-tracks' && status === 'PUBLISHED') {
            for (const row of eligible) if (row.status !== 'PUBLISHED') await scheduleTrackRelease(tx, { id: row.id, status, publishedAt: row.publishedAt }, { id: row.id, status: row.status, publishedAt: row.publishedAt })
          }
          if (type === 'cinema-titles' && status === 'PUBLISHED') {
            for (const row of eligible) if (row.status !== 'PUBLISHED') await schedulePeoplePublication(tx, { id: row.id, status, publishedAt: row.publishedAt }, { id: row.id, status: row.status, publishedAt: row.publishedAt })
          }
          if (type === 'games' || type === 'software') {
            for (const row of eligible) if (row.status !== status) await scheduleStudioPublication(tx, type === 'games' ? 'game' : 'software', { id: row.id, status, publishedAt: row.publishedAt }, { id: row.id, status: row.status, publishedAt: row.publishedAt })
          }
          await auditAdminStrict({ req, actor: admin, action: 'media.bulk.publish-state', targetType: type, targetId: type, metadata: { ids: eligible.map(row => row.id), status } }, tx)
          return eligible.map(row => row.id)
        }, { isolationLevel: 'Serializable', timeout: 30_000 })
        const successfulRows = rows.filter(row => approvedIds.includes(row.id))
        await recountFor(resource, { type, operation: 'bulk-status', id: successfulRows.map((row) => row.id).join(',').slice(0, 200) })
        const paths: string[] = []
        for (const row of successfulRows) {
          succeeded.push(row.id)
          if (MEDIA_RESOURCE_TYPE[type]) contentChanged({ type: MEDIA_RESOURCE_TYPE[type], id: row.id }, row, { ...row, status })
          if (action === 'publish') { const path = publicPathFor(type, { ...row, status }); if (path) paths.push(path) }
        }
        if (paths.length) queueIndexNow(paths)
      }
    } catch (error) { return failure(error) }
  } else {
    for (const id of ids) {
      if (caller.authorId) {
        const outcome = await trashOwnItem(type, id, caller.authorId)
        if (outcome === 'trashed') succeeded.push(id); else failed.push({ id, reason: outcome === 'missing' ? 'not found' : outcome === 'refused' ? 'only a manager deletes this' : 'already in the trash' })
        continue
      }
      try { const row = await deleteMediaItem(type, id, admin.id); succeeded.push(id); if (row.status === TRASHED) await tellDecision(type, row, admin.id, 'deleted') }
      catch { failed.push({ id, reason: 'cannot delete (in use or missing)' }) }
    }
    if (succeeded.length) await recountMediaTaxonomy(type)
  }
  await auditAdmin({ req, actor: admin, action: `media.${type}.bulk.${action === 'delete' && caller.authorId ? 'trash' : action}`, targetType: type, metadata: { succeeded, failed } })
  return ok({ changed: succeeded.length, failed })
}
export const mediaSettingsState = async () => (await import('./library/history')).mediaSettingsState()
export const restoreMediaSettings = async (...args: Parameters<typeof import('./library/history').restoreMediaSettings>) => (await import('./library/history')).restoreMediaSettings(...args)
