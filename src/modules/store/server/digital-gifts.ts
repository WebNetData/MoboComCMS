import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { enqueue } from '@/modules/operations/server/enqueue'
import { isModuleEnabled } from '@/extensions/server/modules'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { normalizeUsername } from '@/modules/identity/domain/profile'
import { userOpensAudience } from '@/modules/account/server/item-audience'
import { userOpensSection } from '@/modules/account/server/section-access'
import { sectionClosedFor } from '@/modules/account/server/maintenance-access'
import { opensMembersOnly } from '@/modules/membership/server/membership'
import { servePrivateFile } from '@/modules/media/server/private-files'
import { returnedLineQuantity } from '@/modules/store/domain/line-delivery'
import { DIGITAL_GIFT_MAX_DAYS, giftMessage, tehranGiftMoment, type ReceivedGiftDetail, type ReceivedGiftView, type ScheduledGiftView } from '@/modules/store/domain/digital-gift'
import { StoreError } from '@/modules/store/domain/store'
import { customerOrderLineDeliveries } from '@/modules/store/server/line-delivery'
import { lockOrderDispatch } from '@/modules/store/server/packing'

type Tx = Prisma.TransactionClient
type Authorize = (tx: Tx) => Promise<boolean>
const activeRecipient = { role: 'CUSTOMER', status: 'ACTIVE', erasedAt: null } as const
const unavailable = () => new StoreError('هدیه در دسترس نیست', 404, 'GIFT_UNAVAILABLE')
const purchase = { select: {
  userId: true, user: { select: { status: true, erasedAt: true } }, saleSource: true, status: true, invoice: { select: { status: true } },
  returns: { where: { status: 'REFUNDED' }, select: { lines: true } },
} } as const

async function giftableLine(tx: Tx, orderId: number, lineId: number, buyerId: number, includeDetails: boolean) {
  const line = await tx.orderLine.findFirst({
    where: { id: lineId, orderId, sellerId: null, sellerStatus: { not: 'CANCELLED' }, kind: 'VIRTUAL', quantity: 1 },
    select: { line: true, quantity: true, order: purchase, product: { select: { id: true, audienceGroups: true, access: true } } },
  })
  if (!line || line.order.userId !== buyerId || line.order.user?.status !== 'ACTIVE' || line.order.user.erasedAt ||
    line.order.saleSource !== 'ONLINE' || line.order.status !== 'PAID' ||
    line.order.invoice?.status !== 'PAID' || !line.product || returnedLineQuantity(line.line, line.quantity, line.order.returns)) return null
  const [delivery] = await customerOrderLineDeliveries(buyerId, orderId, includeDetails, tx, { lineId })
  return delivery?.canGift ? { ...delivery, product: line.product } : null
}

const mayReceive = async (userId: number, product: { audienceGroups: string; access: string }) =>
  await userOpensSection('store', userId) && !await sectionClosedFor('store', userId) &&
  await userOpensAudience(product.audienceGroups, 'product', userId) &&
  (product.access !== 'MEMBERS' || await opensMembersOnly(userId))

const view = (gift: { id: number; lineId: number; releaseAt: Date; recipient: { userProfile: { username: string } | null } }, now: Date): ScheduledGiftView => ({
  id: gift.id, lineId: gift.lineId, releaseAt: gift.releaseAt.toISOString(), username: gift.recipient.userProfile?.username ?? '',
  canCancel: gift.releaseAt > now,
})
const recipientName = { select: { userProfile: { select: { username: true } } } } as const

export async function listScheduledDigitalGifts(orderId: number, userId: number) {
  const gifts = await db.storeDigitalGift.findMany({
    where: { orderId, cancelledAt: null, line: { order: { userId } } }, include: { recipient: recipientName }, orderBy: { id: 'asc' },
  })
  const now = new Date()
  return gifts.map(gift => view(gift, now))
}

export async function scheduleDigitalGift(orderId: number, lineId: number, userId: number, raw: Record<string, unknown>, authorize: Authorize) {
  const releaseAt = tehranGiftMoment(raw.releaseAt)
  let username: string
  try { username = normalizeUsername(raw.username) } catch { throw new StoreError('نام کاربری گیرنده معتبر نیست') }
  const { requestKey } = raw
  if (typeof requestKey !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(requestKey)) throw new StoreError('شناسهٔ ثبت هدیه معتبر نیست')
  const message = giftMessage(raw.message ?? '')
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    if (!await authorize(tx)) throw unavailable()
    const line = await giftableLine(tx, orderId, lineId, userId, false)
    if (!line) throw unavailable()
    const existing = await tx.storeDigitalGift.findUnique({ where: { requestKey }, include: { recipient: recipientName } })
    if (existing) {
      if (existing.orderId !== orderId || existing.lineId !== lineId || existing.requestedUsername !== username ||
        existing.releaseAt.getTime() !== releaseAt.getTime() || existing.message !== message || existing.cancelledAt) throw new StoreError('درخواست هدیه قبلاً استفاده شده است', 409)
      return view(existing, new Date())
    }
    const recipient = await tx.userProfile.findFirst({ where: { username, userId: { not: userId }, user: activeRecipient }, select: { userId: true } })
    if (!recipient || !await mayReceive(recipient.userId, line.product)) throw new StoreError('گیرندهٔ مجاز برای این هدیه پیدا نشد', 404)
    const now = new Date()
    if (releaseAt <= now || releaseAt.getTime() > now.getTime() + DIGITAL_GIFT_MAX_DAYS * 86400_000 || (line.expiresAt && releaseAt >= new Date(line.expiresAt))) {
      throw new StoreError('زمان هدیه باید در ۹۰ روز آینده و پیش از پایان اعتبار خرید باشد')
    }
    if (await tx.storeDigitalGift.count({ where: { orderId, lineId, cancelledAt: null } })) throw new StoreError('برای این محصول یک هدیه ثبت شده است', 409)
    const created = await tx.storeDigitalGift.create({
      data: { orderId, lineId, recipientId: recipient.userId, requestKey, requestedUsername: username, message, releaseAt, createdAt: now },
      include: { recipient: recipientName },
    })
    await enqueue('store.digital-gift', { giftId: created.id }, { runAt: releaseAt, dedupeKey: `store-digital-gift:${created.id}` }, tx)
    return view(created, now)
  })
}

export async function cancelScheduledGift(orderId: number, id: number, userId: number, authorize: Authorize) {
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    if (!await authorize(tx)) throw unavailable()
    const gift = await tx.storeDigitalGift.findFirst({
      where: { id, orderId, line: { order: { userId } } }, select: { cancelledAt: true },
    })
    if (!gift) throw unavailable()
    if (gift.cancelledAt) return
    const now = new Date()
    const claim = await tx.storeDigitalGift.updateMany({ where: { id, orderId, releaseAt: { gt: now }, cancelledAt: null, notifiedAt: null }, data: { cancelledAt: now, message: '' } })
    if (!claim.count) throw new StoreError('زمان ارائهٔ هدیه رسیده است', 409)
  })
}

type GiftRow = { id: number; orderId: number; lineId: number; releaseAt: Date; message: string; line: { order: { userId: number | null } } }
async function receivedView(tx: Tx, gift: GiftRow, userId: number, includeDetails: boolean) {
  if (!gift.line.order.userId) return null
  const line = await giftableLine(tx, gift.orderId, gift.lineId, gift.line.order.userId, includeDetails)
  if (!line || !await mayReceive(userId, line.product)) return null
  const summary: ReceivedGiftView = { id: gift.id, name: line.name, variant: line.variantName, message: gift.message, releaseAt: gift.releaseAt.toISOString() }
  return { summary, line }
}

const giftOwner = { line: { select: { order: { select: { userId: true } } } } } as const
export async function listReceivedDigitalGifts(userId: number, before?: number) {
  const rows = await db.storeDigitalGift.findMany({
    where: { id: before ? { lt: before } : undefined, recipientId: userId, recipient: activeRecipient, releaseAt: { lte: new Date() }, cancelledAt: null },
    orderBy: { id: 'desc' }, take: 31, include: giftOwner,
  })
  const results = await Promise.all(rows.slice(0, 30).map(row => receivedView(db, row, userId, false)))
  return { gifts: results.flatMap(result => result ? [result.summary] : []), next: rows[30] ? rows[29].id : null }
}

async function withReceivedGift<T>(id: number, userId: number, authorize: Authorize, read: (tx: Tx, data: NonNullable<Awaited<ReturnType<typeof receivedView>>>, orderId: number) => Promise<T>) {
  return db.$transaction(async tx => {
    const where = { id, recipientId: userId, recipient: activeRecipient, releaseAt: { lte: new Date() }, cancelledAt: null }
    const hint = await tx.storeDigitalGift.findFirst({ where, select: { orderId: true } })
    if (!hint) throw unavailable()
    await lockOrderDispatch(tx, hint.orderId)
    if (!await authorize(tx)) throw unavailable()
    const row = await tx.storeDigitalGift.findFirst({ where, include: giftOwner })
    const data = row ? await receivedView(tx, row, userId, true) : null
    if (!data) throw unavailable()
    return read(tx, data, hint.orderId)
  })
}

export async function readReceivedDigitalGift(id: number, userId: number, authorize: Authorize): Promise<ReceivedGiftDetail> {
  return withReceivedGift(id, userId, authorize, async (_tx, { summary, line }) => ({
    ...summary, codes: line.mode === 'CODES' ? line.codes : [],
    files: line.mode === 'FILES' ? line.files.map(({ id, label, sizeBytes }) => ({ id, label, sizeBytes })) : [],
  }))
}

export async function downloadReceivedDigitalGift(req: Request, id: number, fileId: number, userId: number, authorize: Authorize) {
  let response: Response | undefined
  try {
    return await withReceivedGift(id, userId, authorize, async (tx, { line }, orderId) => {
      if (line.mode !== 'FILES' || !line.files.some(file => file.id === fileId)) throw unavailable()
      await tx.$queryRaw`SELECT id FROM "ProductFile" WHERE id = ${fileId} FOR UPDATE`
      const file = await tx.productFile.findFirst({ where: { id: fileId, productId: line.product.id, active: true, recalledAt: null },
        select: { storageKey: true, filename: true, sizeBytes: true },
      })
      if (!file) throw unavailable()
      response = await servePrivateFile(req, file)
      if (response.ok && req.method === 'GET') await tx.orderProductFileAccess.upsert({
        where: { fileId_orderId: { fileId, orderId } }, create: { fileId, orderId }, update: {},
      })
      return response
    })
  } catch (error) {
    await response?.body?.cancel().catch(() => undefined)
    throw error
  }
}

export async function notifyDigitalGift(id: number, now = new Date()) {
  if (!await isModuleEnabled('store')) return { notified: false }
  return db.$transaction(async tx => {
    const hint = await tx.storeDigitalGift.findUnique({ where: { id }, select: { orderId: true } })
    if (!hint) return { notified: false }
    await lockOrderDispatch(tx, hint.orderId)
    const where = { id, releaseAt: { lte: now }, notifiedAt: null, cancelledAt: null }
    const row = await tx.storeDigitalGift.findFirst({ where: { ...where, recipient: activeRecipient }, include: giftOwner })
    if (!row || !await receivedView(tx, row, row.recipientId, false)) return { notified: false }
    const claim = await tx.storeDigitalGift.updateMany({ where, data: { notifiedAt: now } })
    if (!claim.count) return { notified: false }
    await createInboxEvent({
      userId: row.recipientId, kind: 'STORE_DIGITAL_GIFT', dedupeKey: `store:gift:${row.id}`,
      titleEn: 'Your digital gift is ready', titleFa: 'هدیهٔ دیجیتال شما آماده است',
      bodyFa: 'هدیه را در حساب کاربری خود باز کنید.', href: '/dashboard/purchases', channels: [],
    }, tx)
    return { notified: true }
  })
}
