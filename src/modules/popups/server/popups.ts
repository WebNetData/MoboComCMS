import { createHash } from 'node:crypto'
import { db } from '@/platform/database/prisma'
import { Prisma } from '@prisma/client'
import { listUserTemplates } from '@/modules/site/server/builder'
import { logEvent } from '@/platform/observability/logger'
import type { AuthedUser } from '@/modules/identity/server/access'
import { sectionsOf, SITE_SECTIONS } from '@/modules/identity/domain/sections'
import { ALL_PERMISSIONS } from '@/modules/identity/rbac'
import { siteGroupCatalog, siteGroupsOf } from '@/modules/account/server/site-groups'
import { POPUP_AUDIENCES, fitsPage, isDue, isLive, matchesAudience, normalizePopup, parseIds, PopupError, type PopupViewer, type ServedPopup } from '@/modules/popups/domain/popups'
import { popupPresentation } from '@/modules/popups/domain/campaigns'
import { DEFAULT_POPUP_TRIGGER, readPopupTrigger, storedPopupTrigger, type PopupTrigger } from '@/modules/popups/domain/triggers'

type Row = Awaited<ReturnType<typeof db.sitePopup.findMany>>[number]

// Every page view of every visitor asks for popups, and almost always there are none: the list of live popups is read rarely.
const CACHE_MS = 20_000
const g = globalThis as unknown as { __mobocomPopups?: { at: number; rows: Row[] } }
export const forgetLivePopups = () => { g.__mobocomPopups = undefined }

async function livePopups(now: Date) {
  const cached = g.__mobocomPopups
  if (cached && now.getTime() - cached.at < CACHE_MS) return cached.rows.filter((row) => isLive(row, now))
  const rows = await db.sitePopup.findMany({ where: { status: 'ACTIVE' }, orderBy: [{ priority: 'desc' }, { id: 'desc' }], take: 50 })
  g.__mobocomPopups = { at: now.getTime(), rows }
  return rows.filter((row) => isLive(row, now))
}

const ruleOf = (row: Row) => ({ audience: row.audience, groupIds: parseIds<string>(row.groupIds), sections: parseIds<string>(row.sections) })

/** Who is looking: staff by their current role, and the site's groups asked only for what these popups name. */
async function viewerOf(user: AuthedUser | null, rows: Row[]): Promise<PopupViewer> {
  const admin = user?.role === 'ADMIN'
  const permissions = admin ? (user.roleId == null ? ALL_PERMISSIONS : user.permissions || []) : []
  const staff = admin && permissions.length > 0
  const keys = [...new Set(rows.filter((row) => row.audience === 'GROUPS').flatMap((row) => parseIds<string>(row.groupIds)))]
  return { signedIn: Boolean(user), staff, sections: sectionsOf(permissions), groupIds: user && keys.length ? await siteGroupsOf(user.id, keys) : [] }
}

const face = (row: Row, trigger: PopupTrigger): ServedPopup => ({
  id: row.id, revision: row.revision, title: row.title, body: row.body, kind: row.kind, design: row.design, effect: row.effect, position: row.position, image: row.image,
  actionLabel: row.actionLabel, actionUrl: row.actionUrl, closeLabel: row.closeLabel, mustConfirm: row.mustConfirm,
  presentation: popupPresentation(row.presentation),
  repeatHours: row.repeatHours, maxViews: row.maxViews, delaySeconds: row.delaySeconds, pages: row.pages, audience: row.audience as ServedPopup['audience'],
  ...(trigger.kind === 'page' ? {} : { trigger }),
})

// Counts also change updatedAt. Compare only the actual face and its timing, independently of frequency revisions.
function serve(row: Row, trigger: PopupTrigger): ServedPopup {
  const view = face(row, trigger)
  return { ...view, displayVersion: createHash('sha256').update(JSON.stringify(view)).digest('hex') }
}

/** The popups this viewer may see now. For a member the count is here; a guest's is kept by their browser. */
export async function popupsFor(user: AuthedUser | null, now = new Date(), includeTriggers = true, page?: { path: string; fine: boolean }) {
  const live = await livePopups(now)
  if (!live.length) return []
  const viewer = await viewerOf(user, live)
  const rows = live.flatMap(row => {
    const trigger = storedPopupTrigger(row.presentation)
    if (page && (!fitsPage(row, page.path) || (trigger?.kind === 'exit' && !page.fine))) return []
    return trigger && (includeTriggers || trigger.kind === 'page') && matchesAudience(ruleOf(row), viewer) ? [{ row, trigger }] : []
  })
  function select(candidates: typeof rows) {
    // Preserve opportunity for automatic messages even when many click-only promotions are configured.
    const perKind = new Map<string, number>()
    return candidates.filter(({ trigger }, index) => {
      if (!page) return index < 5
      const count = perKind.get(trigger.kind) || 0
      perKind.set(trigger.kind, count + 1)
      return count < 5
    }).map(({ row, trigger }) => serve(row, trigger))
  }
  if (!user || !rows.length) return select(rows)
  const seen = await db.sitePopupSeen.findMany({ where: { userId: user.id, popupId: { in: rows.map(({ row }) => row.id) } } })
  const counts = new Map(seen.map((row) => [row.popupId, { views: row.views, lastAt: row.lastAt.getTime() }]))
  return select(rows.filter(({ row }) => isDue(row, counts.get(row.id), now.getTime())))
}

/**
 * Counts one showing. For a member the claim is on the row, so two tabs opening together count once and the
 * total can never pass its limit. A guest only adds to the popup's own counter.
 */
export async function recordSeen(id: number, user: AuthedUser | null, now = new Date(), expected?: { revision: number; path: string; trigger: PopupTrigger; displayVersion: string }) {
  const row = expected ? await db.sitePopup.findUnique({ where: { id } }) : (await livePopups(now)).find((item) => item.id === id)
  if (!row || !isLive(row, now)) return false
  if (expected && (row.revision !== expected.revision || serve(row, expected.trigger).displayVersion !== expected.displayVersion || !fitsPage(row, expected.path)
    || JSON.stringify(storedPopupTrigger(row.presentation)) !== JSON.stringify(expected.trigger))) return false
  if (!matchesAudience(ruleOf(row), await viewerOf(user, [row]))) return false
  if (!user) {
    const counted = await db.sitePopup.updateMany({ where: { id, revision: row.revision, status: 'ACTIVE' }, data: { guestViews: { increment: 1 } } })
    return counted.count === 1
  }
  const seen = await db.sitePopupSeen.findUnique({ where: { popupId_userId: { popupId: id, userId: user.id } } })
  if (!seen) return db.sitePopupSeen.create({ data: { popupId: id, userId: user.id, views: 1, lastAt: now } }).then(() => true, () => false)
  if (!isDue(row, { views: seen.views, lastAt: seen.lastAt.getTime() }, now.getTime())) return false
  const claimed = await db.sitePopupSeen.updateMany({ where: { id: seen.id, views: seen.views }, data: { views: { increment: 1 }, lastAt: now } })
  return claimed.count === 1
}

export async function recordClick(id: number, user: AuthedUser | null) {
  await db.sitePopup.updateMany({ where: { id }, data: { clicks: { increment: 1 } } })
  if (user) await db.sitePopupSeen.updateMany({ where: { popupId: id, userId: user.id }, data: { clicked: true } })
}

/** The builder template of a live builder popup this viewer is in the audience of; how often it shows stays with the browser/list. */
export async function builderPopupDesign(user: AuthedUser | null, id: number, now = new Date()) {
  const row = (await livePopups(now)).find((entry) => entry.id === id && entry.design === 'builder' && entry.templateId)
  if (!row || !matchesAudience(ruleOf(row), await viewerOf(user, [row]))) return null
  const template = (await listUserTemplates().catch(() => [])).find((entry) => entry.id === row.templateId)
  return template ? { title: row.title, doc: template.doc } : null
}

// ------------------------------------------------------------------ admin

export async function adminPopups(filters?: URLSearchParams, now = new Date()) {
  const where: Prisma.SitePopupWhereInput = {}
  const q = filters?.get('q')?.trim().slice(0, 120).replace(/[\\%_]/g, '\\$&')
  if (q) where.title = { contains: q, mode: 'insensitive' }
  const audience = filters?.get('audience')
  if (audience && POPUP_AUDIENCES.some((option) => option.id === audience)) where.audience = audience
  const timing = filters?.get('timing')
  const unexpired = { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }
  if (timing === 'DRAFT' || timing === 'PAUSED') where.status = timing
  if (timing === 'SCHEDULED') Object.assign(where, { status: 'ACTIVE', startsAt: { gt: now }, AND: [unexpired] })
  if (timing === 'LIVE') Object.assign(where, { status: 'ACTIVE', AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, unexpired] })
  if (timing === 'ENDED') Object.assign(where, { status: 'ACTIVE', endsAt: { lte: now } })
  const orderBy: Prisma.SitePopupOrderByWithRelationInput[] = [{ updatedAt: 'desc' }, { id: 'desc' }]
  if (filters?.get('sort') === 'priority') orderBy.unshift({ priority: 'desc' })
  const [report, groups, templates] = await Promise.all([
    db.$transaction(async (tx) => {
      const size = 25
      const total = await tx.sitePopup.count({ where })
      const pages = Math.max(1, Math.ceil(total / size))
      const page = Math.min(pages, Math.max(1, Math.trunc(Number(filters?.get('page'))) || 1))
      const rows = await tx.sitePopup.findMany({ where, orderBy, ...(filters ? { skip: (page - 1) * size, take: size } : {}) })
      const totals = await tx.sitePopupSeen.groupBy({
        by: ['popupId'], where: { popupId: { in: rows.map((row) => row.id) } }, _sum: { views: true }, _count: { _all: true },
      })
      return { rows, totals, page, pages, total }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }),
    siteGroupCatalog(),
    listUserTemplates().catch(() => []),
  ])
  const sum = new Map(report.totals.map((row) => [row.popupId, row]))
  return {
    groups, sections: SITE_SECTIONS.map((section) => ({ id: section.id, label: section.label })),
    templates: templates.map((template) => ({ id: template.id, name: template.name })),
    ...(filters ? { page: report.page, pages: report.pages, total: report.total } : {}),
    popups: report.rows.map((row) => ({
      ...row, presentation: popupPresentation(row.presentation), trigger: storedPopupTrigger(row.presentation) ?? DEFAULT_POPUP_TRIGGER,
      groupIds: parseIds<string>(row.groupIds), sections: parseIds<string>(row.sections),
      memberViews: sum.get(row.id)?._sum.views ?? 0, people: sum.get(row.id)?._count._all ?? 0,
      ...(filters ? { timing: row.status !== 'ACTIVE' ? row.status : isLive(row, now) ? 'LIVE' : row.endsAt && row.endsAt <= now ? 'ENDED' : 'SCHEDULED' } : {}),
    })),
  }
}

export async function savePopup(raw: Record<string, unknown>, actorId: number) {
  const data = normalizePopup(raw, SITE_SECTIONS.map((section) => section.id))
  const trigger = readPopupTrigger(raw.trigger)
  if (!trigger) throw new PopupError('زمان نمایش پاپ‌آپ، درصد پیمایش یا پیوند بازکننده معتبر نیست')
  const presentation = trigger.kind === 'page' ? data.presentation : { ...data.presentation, trigger }
  const fields = { ...data, presentation: JSON.stringify(presentation), groupIds: JSON.stringify(data.groupIds), sections: JSON.stringify(data.sections) }
  const id = Number(raw.id) || 0
  const saved = id ? await db.sitePopup.update({ where: { id }, data: fields }) : await db.sitePopup.create({ data: { ...fields, createdBy: actorId } })
  forgetLivePopups()
  logEvent('info', 'popups.saved', { id: saved.id, status: saved.status })
  return saved
}

export async function setPopupStatus(id: number, status: 'ACTIVE' | 'PAUSED' | 'DRAFT') {
  const changed = await db.sitePopup.updateMany({ where: { id }, data: { status } })
  forgetLivePopups()
  return changed.count === 1
}

/** Everyone sees it afresh: the counts start again, and the new revision clears what guests' browsers remember. */
export async function restartPopup(id: number) {
  await db.$transaction([
    db.sitePopupSeen.deleteMany({ where: { popupId: id } }),
    db.sitePopup.updateMany({ where: { id }, data: { revision: { increment: 1 }, guestViews: 0, clicks: 0 } }),
  ])
  forgetLivePopups()
}

export async function deletePopup(id: number) {
  const removed = await db.sitePopup.deleteMany({ where: { id } })
  forgetLivePopups()
  return removed.count === 1
}
