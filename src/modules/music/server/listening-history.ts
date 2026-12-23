import { db } from '@/platform/database/prisma'
import { toTrack } from '@/modules/media/server/queries'
import { sectionClosedFor } from '@/modules/account/server/maintenance-access'
import { userOpensSection } from '@/modules/account/server/section-access'

const PAGE_SIZE = 24

export class HistoryError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

export async function listeningSectionOpen(userId: number) {
  const [open, closed] = await Promise.all([userOpensSection('music', userId), sectionClosedFor('music', userId)])
  return open && !closed
}

export function historyTrackId(value: unknown) {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id <= 0) throw new HistoryError('invalid track')
  return id
}

/** A start of audible playback, bounded so media events and retries do not inflate counts. */
export async function recordListen(userId: number, rawTrackId: unknown) {
  const trackId = historyTrackId(rawTrackId)
  const now = new Date()
  const track = await db.musicTrack.findFirst({ where: {album: { isNot: { audienceGroups: { not: '' } } },  id: trackId, status: 'PUBLISHED', audienceGroups: '', publishedAt: { lte: now }, audioUrl: { not: '' } }, select: { id: true } })
  if (!track) throw new HistoryError('track unavailable', 404)
  const changed = await db.musicListenHistory.updateMany({
    where: { userId, trackId, lastPlayedAt: { lte: new Date(now.getTime() - 30_000) } },
    data: { playCount: { increment: 1 }, lastPlayedAt: now },
  })
  if (changed.count) return { recorded: true }
  if (await db.musicListenHistory.findUnique({ where: { userId_trackId: { userId, trackId } }, select: { trackId: true } })) return { recorded: false }
  try {
    await db.musicListenHistory.create({ data: { userId, trackId, lastPlayedAt: now, firstPlayedAt: now } })
    return { recorded: true }
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2002') return { recorded: false }
    throw error
  }
}

export async function listListeningHistory(userId: number, rawPage: unknown) {
  const requested = Number(rawPage)
  const page = Number.isSafeInteger(requested) ? Math.min(1000, Math.max(1, requested)) : 1
  const where = { userId, track: { is: { album: { isNot: { audienceGroups: { not: '' } } },  status: 'PUBLISHED', publishedAt: { lte: new Date() }, audienceGroups: '' } } }
  const total = await db.musicListenHistory.count({ where })
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const current = Math.min(page, pages)
  const rows = await db.musicListenHistory.findMany({
    where, orderBy: [{ lastPlayedAt: 'desc' }, { trackId: 'desc' }], skip: (current - 1) * PAGE_SIZE, take: PAGE_SIZE,
    include: { track: { include: { artist: { select: { id: true, slug: true, name: true, nameEn: true, image: true } }, album: { select: { id: true, slug: true, title: true, titleEn: true, cover: true } } } } },
  })
  return { items: rows.map((row) => ({ track: toTrack(row.track), playCount: row.playCount, lastPlayedAt: row.lastPlayedAt, positionSeconds: row.positionSeconds, durationSeconds: row.durationSeconds, completedAt: row.completedAt })), total, page: current, pages }
}

export async function continueListening(userId: number, limit = 12) {
  const items: { track: ReturnType<typeof toTrack>; positionSeconds: number; durationSeconds: number }[] = []
  const publishedAt = { lte: new Date() }
  const take = 24
  let after: number | undefined
  while (items.length < limit) {
    const rows = await db.musicListenHistory.findMany({
      where: {
        userId, completedAt: null, progressUpdatedAt: { not: null }, positionSeconds: { gt: 5 }, durationSeconds: { gt: 0 },
        track: { is: { album: { isNot: { audienceGroups: { not: '' } } }, status: 'PUBLISHED', publishedAt, audienceGroups: '', audioUrl: { not: '' } } },
      },
      orderBy: [{ progressUpdatedAt: 'desc' }, { trackId: 'desc' }],
      cursor: after === undefined ? undefined : { userId_trackId: { userId, trackId: after } },
      skip: after === undefined ? 0 : 1, take,
      include: { track: { include: { artist: { select: { id: true, slug: true, name: true, nameEn: true, image: true } }, album: { select: { id: true, slug: true, title: true, titleEn: true, cover: true } } } } },
    })
    for (const row of rows) {
      if (row.durationSeconds - row.positionSeconds <= 5) continue
      items.push({ track: toTrack(row.track), positionSeconds: row.positionSeconds, durationSeconds: row.durationSeconds })
      if (items.length === limit) return items
    }
    if (rows.length < take) break
    after = rows[rows.length - 1].trackId
  }
  return items
}

export async function clearListeningHistory(userId: number) {
  return db.musicListenHistory.deleteMany({ where: { userId } })
}

export async function listeningHistoryCount(userId: number) {
  return db.musicListenHistory.count({ where: { userId, track: { is: { album: { isNot: { audienceGroups: { not: '' } } },  status: 'PUBLISHED', publishedAt: { lte: new Date() }, audienceGroups: '' } } } })
}

export async function getListeningProgress(userId: number, rawTrackId: unknown) {
  const trackId = historyTrackId(rawTrackId)
  const row = await db.musicListenHistory.findFirst({
    where: { userId, trackId, track: { is: { album: { isNot: { audienceGroups: { not: '' } } },  status: 'PUBLISHED', publishedAt: { lte: new Date() }, audienceGroups: '' } } },
    select: { positionSeconds: true, durationSeconds: true, completedAt: true, progressUpdatedAt: true },
  })
  return row || { positionSeconds: 0, durationSeconds: 0, completedAt: null, progressUpdatedAt: null }
}

function seconds(value: unknown) {
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0 || number > 86_400) throw new HistoryError('invalid progress')
  return Math.floor(number)
}

function progressRevision(value: unknown) {
  if (value === undefined || value === null) return value
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    const date = new Date(value)
    if (Number.isFinite(date.getTime()) && date.toISOString() === value) return date
  }
  throw new HistoryError('invalid progress revision')
}

export async function saveListeningProgress(userId: number, input: { trackId: unknown; position: unknown; duration: unknown; completed: unknown; revision?: unknown }) {
  const trackId = historyTrackId(input.trackId)
  const durationSeconds = seconds(input.duration)
  const positionSeconds = seconds(input.position)
  if (!durationSeconds || positionSeconds > durationSeconds || typeof input.completed !== 'boolean') throw new HistoryError('invalid progress')
  const track = await db.musicTrack.findFirst({ where: {album: { isNot: { audienceGroups: { not: '' } } },  id: trackId, status: 'PUBLISHED', audienceGroups: '', publishedAt: { lte: new Date() }, audioUrl: { not: '' } }, select: { id: true } })
  if (!track) throw new HistoryError('track unavailable', 404)
  const revision = progressRevision(input.revision)
  const now = new Date(Math.max(Date.now(), revision ? revision.getTime() + 1 : 0))
  const progress = { positionSeconds, durationSeconds, progressUpdatedAt: now, completedAt: input.completed ? now : null }
  const saved = { saved: true, progressUpdatedAt: now }
  if (revision === undefined) {
    await db.musicListenHistory.upsert({
      where: { userId_trackId: { userId, trackId } },
      create: { userId, trackId, ...progress }, update: progress,
    })
    return saved
  }
  const update = () => db.musicListenHistory.updateMany({ where: { userId, trackId, progressUpdatedAt: revision }, data: progress })
  if ((await update()).count) return saved
  if (revision === null) {
    try {
      await db.musicListenHistory.create({ data: { userId, trackId, ...progress } })
      return saved
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error
    }
    // A playback start can create the empty history row after the first attempt.
    if ((await update()).count) return saved
  }
  throw new HistoryError('PROGRESS_CHANGED', 409)
}
