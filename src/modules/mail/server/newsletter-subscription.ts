import { randomBytes } from 'node:crypto'
import { db } from '@/platform/database/prisma'

export const newsletterToken = () => randomBytes(18).toString('base64url')

/** Unsubscribe by subscriber token or delivery token using the existing stop list. */
export async function unsubscribe(value: unknown) {
  const key = String(value || '')
  if (!/^[A-Za-z0-9_-]{10,60}$/.test(key)) return null
  const subscriber = await db.newsletterSubscriber.findUnique({ where: { token: key } })
  const delivery = subscriber ? null : await db.newsletterDelivery.findUnique({ where: { token: key } })
  const email = subscriber?.email || delivery?.email
  if (!email) return null
  await db.newsletterSubscriber.upsert({
    where: { email },
    create: { email, status: 'UNSUBSCRIBED', token: newsletterToken(), source: 'unsubscribe', userId: delivery?.userId ?? null, unsubscribedAt: new Date() },
    update: { status: 'UNSUBSCRIBED', unsubscribedAt: new Date() },
  })
  return email
}
