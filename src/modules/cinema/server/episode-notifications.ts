import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { getPublicExtensionRuntime } from '@/extensions/server/state'
import { cinemaFollowDeliveryEnabled } from '@/modules/notifications/domain/policy'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { episodeCode } from '@/modules/cinema/domain/calendar'

// "Tell me about new episodes": members who follow a series hear when an episode airs.

export type AiringEpisode = { season: number; number: number; airDate: Date | null }

const DAY = 86_400_000

/**
 * Register the airings of a series in the same transaction as its save. An episode is announced when
 * its air date is still ahead, or passed less than a day ago (the editor is adding an episode that has
 * just aired); older episodes of an imported or re-saved series are not announced. A changed date moves
 * an announcement that has not gone out; one that has is never repeated. Episodes that lost their date
 * or were removed lose their pending announcement.
 */
export async function scheduleEpisodeAirings(tx: Prisma.TransactionClient, titleId: number, episodes: readonly AiringEpisode[], now = new Date()) {
  const wanted = new Map<string, { season: number; episode: number; dueAt: Date }>()
  for (const item of episodes) {
    if (!item.airDate || item.airDate.getTime() <= now.getTime() - DAY) continue
    wanted.set(`${item.season}:${item.number}`, { season: item.season, episode: item.number, dueAt: item.airDate })
  }
  const existing = await tx.cinemaEpisodeAirNotification.findMany({ where: { titleId }, select: { id: true, season: true, episode: true, dueAt: true, completedAt: true } })
  const stale: number[] = []
  for (const row of existing) {
    const key = `${row.season}:${row.episode}`
    const next = wanted.get(key)
    wanted.delete(key)
    if (row.completedAt) continue
    if (!next) stale.push(row.id)
    else if (next.dueAt.getTime() !== row.dueAt.getTime()) await tx.cinemaEpisodeAirNotification.update({ where: { id: row.id }, data: { dueAt: next.dueAt, lastUserId: 0 } })
  }
  if (stale.length) await tx.cinemaEpisodeAirNotification.deleteMany({ where: { id: { in: stale } } })
  if (wanted.size) await tx.cinemaEpisodeAirNotification.createMany({ data: [...wanted.values()].map((item) => ({ titleId, ...item })) })
}

async function episodeAlertsEnabled(reader: Pick<Prisma.TransactionClient, 'setting'> = db) {
  return cinemaFollowDeliveryEnabled(await getPublicExtensionRuntime({ setting: reader.setting }))
}

/**
 * Engagement job step: a bounded page of followers per aired episode; the cursor moves only after the
 * inbox write, so a stopped run continues where it was. The series must be public and the episode must
 * still exist with an air date that has passed.
 */
export async function processEpisodeAirNotifications(now = new Date()) {
  if (!await episodeAlertsEnabled()) return { checked: 0, sent: 0 }

  const pending = await db.cinemaEpisodeAirNotification.findMany({
    where: { completedAt: null, dueAt: { lte: now }, title: { is: { kind: 'SERIES', status: 'PUBLISHED', audienceGroups: '', publishedAt: { lte: now } } } },
    orderBy: [{ dueAt: 'asc' }, { id: 'asc' }], take: 10,
    include: { title: { select: { id: true, slug: true, title: true, titleEn: true } } },
  })
  let checked = 0
  let sent = 0
  for (const airing of pending) {
    const episode = await db.cinemaEpisode.findFirst({
      where: { number: airing.episode, season: { titleId: airing.titleId, number: airing.season } },
      select: { title: true, titleEn: true, airDate: true },
    })
    if (!await episodeAlertsEnabled()) break
    checked++
    const currentAiring = { id: airing.id, dueAt: airing.dueAt, completedAt: null }

    // Only reconcile the airing that was read. The editor may have moved it in the meantime.
    if (!episode?.airDate) {
      await db.cinemaEpisodeAirNotification.deleteMany({ where: currentAiring })
      continue
    }
    if (episode.airDate > now) {
      await db.cinemaEpisodeAirNotification.updateMany({ where: currentAiring, data: { dueAt: episode.airDate } })
      continue
    }
    const followers = await db.itemFavorite.findMany({
      where: { itemType: 'title', itemId: airing.titleId, notify: true, userId: { gt: airing.lastUserId }, createdAt: { lte: airing.dueAt } },
      orderBy: { userId: 'asc' }, select: { userId: true }, take: 50,
    })
    const code = episodeCode(airing.season, airing.episode)
    const seriesEn = airing.title.titleEn || airing.title.title
    for (const follower of followers) {
      const outcome = await db.$transaction(async tx => {
        if (!await episodeAlertsEnabled(tx)) return 'paused'
        const claim = await tx.cinemaEpisodeAirNotification.updateMany({
          where: { ...currentAiring, lastUserId: { lt: follower.userId } },
          data: { lastUserId: follower.userId },
        })
        if (!claim.count) return 'skipped'

        await createInboxEvent({
          userId: follower.userId, kind: 'FOLLOWED_UPDATE', dedupeKey: `title:${airing.titleId}:s${airing.season}e${airing.episode}:aired:${follower.userId}`,
          titleFa: `قسمت تازهٔ ${airing.title.title}`, titleEn: `New episode of ${seriesEn}`,
          bodyFa: `فصل ${airing.season.toLocaleString('fa-IR')} قسمت ${airing.episode.toLocaleString('fa-IR')}${episode.title ? ` «${episode.title}»` : ''} پخش شد.`,
          bodyEn: `${code}${episode.titleEn || episode.title ? ` “${episode.titleEn || episode.title}”` : ''} has aired.`,
          href: `/cinema/${encodeURIComponent(airing.title.slug)}`,
        }, tx)
        return 'sent'
      })
      if (outcome === 'paused') return { checked, sent }
      if (outcome === 'sent') sent++
    }
    if (followers.length < 50 && await episodeAlertsEnabled()) {
      await db.cinemaEpisodeAirNotification.updateMany({ where: currentAiring, data: { completedAt: new Date() } })
    }
  }
  return { checked, sent }
}
