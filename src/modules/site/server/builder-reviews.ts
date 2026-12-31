import { randomUUID } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { parseBuilderDoc } from '@/modules/site/domain/builder'
import {
  builderReviewKey, MAX_REVIEW_BODY, MAX_REVIEW_NOTES, type BuilderReviewNote, type BuilderReviews, type ReviewAlerts,
} from '@/modules/site/domain/builder-reviews'
import { templatePermissions } from '@/modules/site/domain/page-destinations'
import { templateTypeOf } from '@/modules/site/domain/theme-templates'
import { builderKey, builderRevision } from './builder'
import { readThemeIndex } from './theme-index'

const NOTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const LAYER_ID = /^[a-zA-Z0-9_-]{1,64}$/
const REVISION = /^[a-f0-9]{64}$/
const EMPTY_VERSION = '0'
const STALE_MESSAGE = 'یادداشت‌ها تغییر کرده‌اند. فهرست را تازه کنید و دوباره تلاش کنید.'

type ReviewState = Pick<BuilderReviews, 'notes' | 'version'> & { preferences: Record<number, ReviewAlerts> }
function project({ notes, version, preferences }: ReviewState, viewerId: number): BuilderReviews {
  return { notes, version, viewerId, alerts: preferences[viewerId] ?? 'all' }
}

function isAlerts(value: unknown): value is ReviewAlerts {
  return value === 'all' || value === 'replies' || value === 'off'
}

type ReviewEdit =
  | { action: 'alerts'; version: string; expected: ReviewAlerts; alerts: ReviewAlerts }
  | { action: 'add'; version: string; layerId: string; body: string; parentId: null; revision: string }
  | { action: 'add'; version: string; layerId: string; body: string; parentId: string }
  | { action: 'resolve' | 'reopen' | 'remove'; version: string; id: string }

export class BuilderReviewError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

export function readReviewEdit(input: Record<string, unknown>): ReviewEdit {
  const { action, version, layerId, body, parentId, revision, id } = input
  const invalid = () => new BuilderReviewError('درخواست یادداشت معتبر نیست.', 422)
  if (typeof version !== 'string' || (version !== EMPTY_VERSION && !NOTE_ID.test(version))) throw invalid()
  if (action === 'alerts' && isAlerts(input.alerts) && isAlerts(input.expected))
    return { action, version, alerts: input.alerts, expected: input.expected }
  if (action === 'add') {
    if (typeof layerId !== 'string' || !LAYER_ID.test(layerId) || typeof body !== 'string' || body.length > MAX_REVIEW_BODY ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(body)) throw invalid()
    const text = body.replace(/\r\n?/g, '\n').trim()
    if (!text) throw invalid()
    if (typeof parentId === 'string' && NOTE_ID.test(parentId)) return { action, version, layerId, body: text, parentId }
    if ((parentId !== undefined && parentId !== null) || typeof revision !== 'string' || !REVISION.test(revision)) throw invalid()
    return { action, version, layerId, body: text, parentId: null, revision }
  }
  if ((action === 'resolve' || action === 'reopen' || action === 'remove') && typeof id === 'string' && NOTE_ID.test(id)) {
    return { action, version, id }
  }
  throw invalid()
}

/** Match the native preview's supported owners and check published placements. */
export async function reviewOwnerPermissions(pageId: string, client: Prisma.TransactionClient = db): Promise<string[]> {
  const missing = () => new BuilderReviewError('طرح پیدا نشد.', 404)
  if (pageId === 'home' || pageId === 'blog') return []
  if (templateTypeOf(pageId)) {
    const { list } = await readThemeIndex(client)
    const owner = list.find(item => item.id === pageId)
    if (!owner) throw missing()
    return owner.status === 'published' ? templatePermissions(owner) : []
  }
  const match = /^(?:(post|product)-)?([1-9]\d{0,9})$/.exec(pageId)
  const id = Number(match?.[2])
  if (!match || id > 2_147_483_647) throw missing()
  const query = { where: { id }, select: { id: true } }
  const owner = match[1] === 'post' ? await client.post.findUnique(query)
    : match[1] === 'product' ? await client.product.findUnique(query) : await client.page.findUnique(query)
  if (!owner) throw missing()
  return []
}

function storedState(raw: string | undefined): ReviewState {
  if (raw === undefined) return { version: EMPTY_VERSION, notes: [], preferences: {} }
  try {
    const { notes, version, preferences = {} } = JSON.parse(raw)
    if (!Array.isArray(notes) || notes.length > MAX_REVIEW_NOTES || typeof version !== 'string' || !NOTE_ID.test(version)) throw new Error()
    const clean: BuilderReviewNote[] = notes.map(note => {
      const { id, layerId, revision, body, authorId, authorName, createdAt, resolvedAt, parentId } = note
      if (typeof id !== 'string' || !NOTE_ID.test(id) || typeof layerId !== 'string' || !LAYER_ID.test(layerId) ||
        typeof revision !== 'string' || !REVISION.test(revision) || typeof body !== 'string' || !body.trim() || body.length > MAX_REVIEW_BODY ||
        !Number.isSafeInteger(authorId) || authorId < 1 || typeof authorName !== 'string' || authorName.length > 120 ||
        typeof createdAt !== 'string' || !Number.isFinite(Date.parse(createdAt)) ||
        (resolvedAt !== null && (typeof resolvedAt !== 'string' || !Number.isFinite(Date.parse(resolvedAt)))) ||
        (parentId !== null && (typeof parentId !== 'string' || !NOTE_ID.test(parentId)))) throw new Error()
      return { id, layerId, revision, body, authorId, authorName, createdAt, resolvedAt, parentId }
    })
    const byId = new Map(clean.map(note => [note.id, note]))
    if (byId.size !== clean.length || clean.some(note => {
      if (!note.parentId) return false
      const root = byId.get(note.parentId)
      return !root || root.parentId !== null || root.layerId !== note.layerId || root.revision !== note.revision || note.resolvedAt !== null
    })) throw new Error()
    const authors = new Set(clean.map(note => String(note.authorId)))
    if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)
      || Object.entries(preferences).some(([id, mode]) => !authors.has(id) || !isAlerts(mode))) throw new Error()
    return { version, notes: clean, preferences }
  } catch {
    throw new BuilderReviewError('فهرست یادداشت‌ها در دسترس نیست.', 503)
  }
}

export async function readBuilderReviews(pageId: string, viewerId: number, client: Prisma.TransactionClient): Promise<BuilderReviews> {
  const row = await client.setting.findUnique({ where: { key: builderReviewKey(pageId) }, select: { value: true } })
  return project(storedState(row?.value), viewerId)
}

async function savedLayer(pageId: string, edit: Extract<ReviewEdit, { action: 'add' }>, tx: Prisma.TransactionClient) {
  const row = await tx.setting.findUnique({ where: { key: builderKey(pageId) }, select: { value: true } })
  const revision = builderRevision(row?.value)
  if (edit.parentId === null && edit.revision !== revision) {
    throw new BuilderReviewError('طرح ذخیره‌شده تغییر کرده است. طرح تازه را باز کنید.', 409)
  }
  let doc = null
  try {
    if (row) doc = parseBuilderDoc(JSON.parse(row.value))
  } catch {
    throw new BuilderReviewError('طرح ذخیره‌شده قابل خواندن نیست.', 503)
  }
  const layer = doc?.mode === 'builder' && doc.sections.some(section => section.id === edit.layerId ||
    section.columns.some(column => column.id === edit.layerId ||
      column.widgets.some(widget => widget.id === edit.layerId) ||
      column.containers?.some(container => container.id === edit.layerId)))
  if (!layer) throw new BuilderReviewError('این لایه در طرح ذخیره‌شده پیدا نشد.', 422)
  return revision
}

async function addNote(pageId: string, edit: Extract<ReviewEdit, { action: 'add' }>, notes: BuilderReviewNote[],
  authorId: number, tx: Prisma.TransactionClient): Promise<BuilderReviewNote> {
  const parent = edit.parentId === null ? null : notes.find(note => note.id === edit.parentId)
  if (edit.parentId !== null && (!parent || parent.parentId !== null || parent.layerId !== edit.layerId || parent.resolvedAt)) {
    throw new BuilderReviewError('فقط به یک گفت‌وگوی باز در همین لایه می‌توان پاسخ داد.', 422)
  }
  const revision = await savedLayer(pageId, edit, tx)
  if (notes.length >= MAX_REVIEW_NOTES) throw new BuilderReviewError('سقف یادداشت‌های این طرح پر شده است.', 422)
  const user = await tx.user.findUnique({ where: { id: authorId }, select: { name: true } })
  const name = user?.name?.trim() || ''
  return {
    id: randomUUID(), layerId: edit.layerId, revision: parent?.revision ?? revision, body: edit.body, authorId,
    authorName: name && !name.includes('@') ? name.slice(0, 120) : '',
    createdAt: new Date().toISOString(), resolvedAt: null, parentId: edit.parentId,
  }
}

export async function writeBuilderReview(pageId: string, edit: ReviewEdit, viewerId: number, tx: Prisma.TransactionClient) {
  const key = builderReviewKey(pageId)
  const row = await tx.setting.findUnique({ where: { key }, select: { value: true } })
  const state = storedState(row?.value)
  if (edit.version !== state.version) throw new BuilderReviewError(STALE_MESSAGE, 409)

  const notes = state.notes.slice()
  const { preferences } = state
  if (edit.action === 'alerts') {
    if (!row || !notes.some(item => item.authorId === viewerId)) throw new BuilderReviewError('ابتدا در این طرح یادداشت یا پاسخ ثبت کنید.', 403)
    const current = project(state, viewerId)
    if (current.alerts !== edit.expected) throw new BuilderReviewError(STALE_MESSAGE, 409)
    if (current.alerts === edit.alerts) return { result: current, changed: null, preferences }
    if (edit.alerts === 'all') delete preferences[viewerId]
    else preferences[viewerId] = edit.alerts
    // A private preference must not invalidate another editor's pending reply.
    const claim = await tx.setting.updateMany({ where: { key, value: row.value }, data: { value: JSON.stringify(state) } })
    if (!claim.count) throw new BuilderReviewError(STALE_MESSAGE, 409)
    return { result: project(state, viewerId), changed: { preference: true }, preferences }
  }
  let note: BuilderReviewNote
  if (edit.action === 'add') {
    note = await addNote(pageId, edit, notes, viewerId, tx)
    notes.push(note)
  } else {
    const index = notes.findIndex(item => item.id === edit.id)
    if (index < 0) throw new BuilderReviewError('یادداشت پیدا نشد.', 404)
    note = notes[index]
    if (edit.action === 'remove') {
      if (note.authorId !== viewerId) throw new BuilderReviewError('فقط نویسنده می‌تواند یادداشت را حذف کند.', 403)
      if (notes.some(item => item.parentId === edit.id)) throw new BuilderReviewError('ابتدا پاسخ‌های این گفت‌وگو باید حذف شوند.', 409)
      notes.splice(index, 1)
      if (!notes.some(item => item.authorId === viewerId)) delete preferences[viewerId]
    } else {
      if (note.parentId) throw new BuilderReviewError('وضعیت گفت‌وگو را از یادداشت اصلی تغییر دهید.', 422)
      if (Boolean(note.resolvedAt) === (edit.action === 'resolve')) return { result: project(state, viewerId), changed: null, preferences }
      notes[index] = { ...note, resolvedAt: edit.action === 'resolve' ? new Date().toISOString() : null }
    }
  }

  const version = randomUUID()
  const next = { version, notes, preferences }
  const value = JSON.stringify(next)
  const claimed = row
    ? await tx.setting.updateMany({ where: { key, value: row.value }, data: { value } })
    : await tx.setting.createMany({ data: { key, value }, skipDuplicates: true })
  if (claimed.count !== 1) throw new BuilderReviewError(STALE_MESSAGE, 409)
  return { result: project(next, viewerId), preferences, changed: { noteId: note.id, layerId: note.layerId, parentId: note.parentId } }
}
