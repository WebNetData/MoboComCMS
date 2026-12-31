import type { Prisma } from '@prisma/client'
import { adminNeedsTwoFactor, currentAdminHasPermission, resolveCurrentUser } from '@/modules/identity/server/access'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import type { BuilderReviews, ReviewAlerts } from '../domain/builder-reviews'

const messages = {
  add: ['پاسخ تازه به یادداشت طراحی', 'New reply to a design note'],
  resolve: ['گفت‌وگوی طراحی انجام شد', 'Design discussion resolved'],
  reopen: ['گفت‌وگوی طراحی بازگشایی شد', 'Design discussion reopened'],
}

/** In-app only. Read the participants from the claimed discussion, never from the request. */
export async function notifyReview(pageId: string, action: keyof typeof messages | 'remove',
  changed: { noteId: string; parentId: string | null }, result: BuilderReviews,
  permissions: string[], preferences: Readonly<Record<number, ReviewAlerts>>, tx: Prisma.TransactionClient) {
  if (action === 'remove' || (action === 'add' && !changed.parentId)) return
  const thread = changed.parentId ?? changed.noteId
  const root = result.notes.find(note => note.id === thread)
  if (!root) return
  // Replies go to the starter. When they respond, notify the latest other participant.
  const recipient = root.authorId !== result.viewerId ? root.authorId
    : result.notes.findLast(note => note.parentId === thread && note.authorId !== result.viewerId)?.authorId
  if (!recipient) return
  const alerts = preferences[recipient]
  if (alerts === 'off' || (alerts === 'replies' && action !== 'add')) return
  const user = await resolveCurrentUser(recipient, Date.now(), tx)
  if (!user || !permissions.every(permission => currentAdminHasPermission(user, permission))
    || await adminNeedsTwoFactor(user, tx)) return
  const [titleFa, titleEn] = messages[action]
  await createInboxEvent({
    userId: recipient, kind: 'STUDIO_REVIEW', dedupeKey: 'studio-review:' + result.version,
    titleFa, titleEn, channels: [],
    href: '/admin/builder/' + encodeURIComponent(pageId) + '?review=' + encodeURIComponent(thread),
  }, tx)
}
