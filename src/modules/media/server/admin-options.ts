import { MAX_AUTOFILL_OPTIONS } from '@/modules/ai/domain/autofill'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { latinDigits } from '@/shared/text/digits'
import { MEDIA_OPTION_PAGE_SIZE, type MediaOption, type MediaOptionPage, type MediaOptionSource } from '@/modules/media/domain/admin-options'

const MAX_ID = 2_147_483_647
function optionId(value: string) {
  const raw = latinDigits(value).replace(/^#/, '')
  const id = Number(raw)
  return /^\d+$/.test(raw) && Number.isSafeInteger(id) && id > 0 && id <= MAX_ID ? id : null
}

/** Call after the media CRUD boundary has resolved the section role and enabled state. */
export async function mediaOptions(type: MediaOptionSource, params: URLSearchParams, authorId: number | null) {
  const operation = params.get('options')
  if (operation !== 'search' && operation !== 'selected' && operation !== 'autofill') return err('Invalid option mode')
  const hydrate = operation === 'selected'
  // Match the existing AI schema cap only when the editor explicitly requests autofill.
  const limit = operation === 'autofill' ? MAX_AUTOFILL_OPTIONS : MEDIA_OPTION_PAGE_SIZE
  const query = (params.get('q') || '').trim()
  const page = Number(params.get('page') || '1')
  if (query.length > 150 || !Number.isSafeInteger(page) || page < 1 || page > 5_000) return err('Invalid option query')

  const rawIds = hydrate ? (params.get('ids') || '').split(',') : []
  if (rawIds.length > MEDIA_OPTION_PAGE_SIZE) return err('Too many option IDs')
  const ids = rawIds.map(optionId)
  if (ids.some(id => id === null)) return err('Invalid option ID')
  const selectedIds = ids.filter((id): id is number => id !== null)
  const selected = hydrate ? { id: { in: selectedIds } } : {}
  const window = {
    skip: hydrate ? 0 : (page - 1) * MEDIA_OPTION_PAGE_SIZE,
    take: hydrate ? limit : limit + 1,
  }
  const whereAuthor = authorId === null ? {} : { createdById: authorId }
  const exactId = optionId(query)
  const literal = { contains: query.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const }

  let rows: MediaOption[]
  if (type === 'music-artists') {
    const artists = await db.musicArtist.findMany({
      where: hydrate ? selected : { mergedIntoId: null, ...(query ? { OR: [
        { name: literal }, { nameEn: literal }, { slug: literal }, ...(exactId === null ? [] : [{ id: exactId }]),
      ] } : {}) },
      orderBy: { id: 'desc' },
      select: { id: true, name: true, nameEn: true },
      ...window,
    })
    rows = artists.map(({ id, name, nameEn }) => ({ value: String(id), label: nameEn ? `${name} — ${nameEn}` : name, foreignName: nameEn }))
  } else {
    const search = query ? { OR: [
      { title: literal }, { titleEn: literal }, { slug: literal },
      { artist: { name: literal } }, { artist: { nameEn: literal } },
      ...(exactId === null ? [] : [{ id: exactId }]),
    ] } : {}
    const where = { ...whereAuthor, ...(hydrate ? selected : search) }
    const args = {
      where,
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }] satisfies { publishedAt?: 'desc'; id?: 'desc' }[],
      select: { id: true, title: true, titleEn: true, artist: { select: { name: true } } } as const,
      ...window,
    }
    const releases = type === 'music-tracks' ? await db.musicTrack.findMany(args) : await db.musicAlbum.findMany(args)
    rows = releases.map(({ id, title, titleEn, artist }) => ({ value: String(id), label: `${title} — ${artist.name}`, foreignName: titleEn }))
  }
  return ok({ rows: rows.slice(0, limit), hasMore: rows.length > limit } satisfies MediaOptionPage)
}
