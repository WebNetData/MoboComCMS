import type { Prisma } from '@prisma/client'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict } from '@/platform/audit/server'
import { decryptDigitalDelivery, digitalFingerprint, encryptDigitalDelivery } from '@/modules/catalog/server/digital-delivery'
import { createInboxEvent } from '@/modules/notifications/server/inbox'
import { SECURE_DOCUMENT_MAX_BYTES, SECURE_DOCUMENT_MAX_VERSIONS, SECURE_DOCUMENT_REASONS, type SecureDocumentReason, type SecureDocumentView } from '@/modules/store/domain/secure-request'
import { StoreError } from '@/modules/store/domain/store'
import { lockOrderDispatch } from '@/modules/store/server/packing'
import { activeExpert, ownedOrder, requestWorkIsActive } from './context'
import { assertSecureLine } from './lines'

type Tx = Prisma.TransactionClient
type DocumentRequest = { orderId: number; id: number }
type ExpertRequest = DocumentRequest & { req: NextRequest; actor: { id: number; email: string }; documentId: number; authorize: (tx: Tx) => Promise<boolean> }
const visibleFields = { id: true, requestId: true, version: true, status: true, correction: true, format: true } as const
const stale = () => new StoreError('درخواست مدرک تغییر کرده یا پایان یافته است. صفحه را تازه کنید.', 409, 'DOCUMENT_REQUEST_CHANGED')

export async function documentViews(tx: Tx, orderId: number) {
  const rows = await tx.orderSecureDocument.findMany({ where: { request: { orderId } }, orderBy: { version: 'asc' }, select: visibleFields })
  const grouped = new Map<number, SecureDocumentView[]>()
  for (const { requestId, ...row } of rows) {
    const versions = grouped.get(requestId) ?? []
    versions.push({ ...row, correction: row.correction as SecureDocumentReason | null })
    grouped.set(requestId, versions)
  }
  return grouped
}

export function validateDocumentUploadKey(raw: string | null) {
  if (!raw || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(raw)) throw new StoreError('شناسهٔ ارسال مدرک معتبر نیست')
  return raw
}

function documentFormat(bytes: Buffer) {
  if (bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) return 'pdf'
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png'
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'jpg'
  throw new StoreError('فایل باید PDF، PNG یا JPEG باشد', 415)
}

async function activeDocumentRequest(tx: Tx, input: DocumentRequest, expertId: number) {
  const request = await tx.orderSecureRequest.findFirst({ where: {
    id: input.id, orderId: input.orderId, requestedById: expertId, kind: 'DOCUMENT', expiresAt: { gt: new Date() },
    status: { in: ['OPEN', 'ANSWERED'] },
  }, select: { id: true, status: true, lineId: true, expiresAt: true } })
  if (!request) throw stale()
  if (request.lineId) await assertSecureLine(tx, input.orderId, request.lineId)
  return request
}

export async function submitRequestedDocument(input: DocumentRequest & {
  userId: number; uploadKey: string; expected: number; bytes: Buffer; authorize: (tx: Tx) => Promise<boolean>
}) {
  const { orderId, id, userId, bytes, uploadKey, expected } = input
  if (bytes.length > SECURE_DOCUMENT_MAX_BYTES) throw new StoreError('حجم مدرک بیش از ۲ مگابایت است', 413)
  const format = documentFormat(bytes)
  const plain = bytes.toString('base64')
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, orderId)
    if (!await input.authorize(tx)) throw new StoreError('دسترسی به سفارش مجاز نیست', 403)
    const order = await ownedOrder(tx, orderId, userId)
    if (!order.assigneeId || !activeExpert(order) || !await requestWorkIsActive(tx, order)) throw stale()
    const request = await activeDocumentRequest(tx, input, order.assigneeId)
    const current = await tx.orderSecureDocument.findFirst({
      where: { requestId: id }, orderBy: { version: 'desc' },
      select: { id: true, version: true, status: true, uploadKey: true },
    })
    if (current?.uploadKey === uploadKey && current.status === 'SUBMITTED') {
      const previous = current.version > 1
        ? await tx.orderSecureDocument.findUnique({ where: { requestId_version: { requestId: id, version: current.version - 1 } }, select: { id: true } })
        : null
      if ((previous?.id ?? 0) !== expected) throw stale()
      const { encryptedBytes } = await tx.orderSecureDocument.findUniqueOrThrow({ where: { id: current.id }, select: { encryptedBytes: true } })
      if (!encryptedBytes || digitalFingerprint(decryptDigitalDelivery(encryptedBytes)) !== digitalFingerprint(plain)) throw stale()
      return { replayed: true }
    }
    if (await tx.orderSecureDocument.findUnique({ where: { requestId_uploadKey: { requestId: id, uploadKey } }, select: { id: true } })) throw stale()
    if (request.status !== 'OPEN' || (current?.id ?? 0) !== expected || (current && current.status !== 'RETURNED')) throw stale()
    const version = (current?.version ?? 0) + 1
    if (version > SECURE_DOCUMENT_MAX_VERSIONS) throw stale()
    const now = new Date()
    const claimed = await tx.orderSecureRequest.updateMany({
      where: { id, status: 'OPEN', expiresAt: { gt: now } }, data: { status: 'ANSWERED', answeredAt: now },
    })
    if (!claimed.count) throw stale()
    const document = await tx.orderSecureDocument.create({
      data: { requestId: id, version, uploadKey, format, sizeBytes: bytes.length, encryptedBytes: encryptDigitalDelivery(plain) },
      select: { id: true },
    })
    await tx.orderEvent.create({ data: { orderId, status: 'CUSTOMER_SECURE_REPLY', note: 'خریدار مدرک درخواستی را بارگذاری کرد', visible: false, actorId: userId } })
    await createInboxEvent({
      userId: order.assigneeId, kind: 'STORE_CUSTOMER_REPLY', dedupeKey: `store-secure-document:${document.id}:submitted`,
      titleEn: 'A requested document is ready for review', titleFa: 'مدرک درخواستی سفارش آمادهٔ بررسی است', bodyFa: 'بخش درخواست امن سفارش را باز کنید.',
      href: `/admin/store/orders/${orderId}`,
    }, tx)
    return { replayed: false }
  })
}

async function withExpertDocument<T>(input: ExpertRequest, work: (tx: Tx, request: Awaited<ReturnType<typeof activeDocumentRequest>>, userId: number) => Promise<T>) {
  return db.$transaction(async tx => {
    await lockOrderDispatch(tx, input.orderId)
    if (!await input.authorize(tx)) throw new StoreError('دسترسی به سفارش مجاز نیست', 403)
    const order = await ownedOrder(tx, input.orderId)
    if (order.assigneeId !== input.actor.id || !activeExpert(order) || !await requestWorkIsActive(tx, order)) throw new StoreError('فقط کارشناس مسئول می‌تواند مدرک را بررسی کند', 403)
    const request = await activeDocumentRequest(tx, input, input.actor.id)
    if (request.status !== 'ANSWERED') throw stale()
    return work(tx, request, order.userId!)
  })
}

export async function readRequestedDocument(input: ExpertRequest) {
  return withExpertDocument(input, async tx => {
    const row = await tx.orderSecureDocument.findFirst({
      where: { id: input.documentId, requestId: input.id, status: 'SUBMITTED' },
      select: { id: true, format: true, encryptedBytes: true, sizeBytes: true },
    })
    if (!row) throw stale()
    const bytes = Buffer.from(decryptDigitalDelivery(row.encryptedBytes), 'base64')
    if (bytes.length !== row.sizeBytes) throw new StoreError('مدرک در دسترس نیست', 409)
    await auditAdminStrict({ req: input.req, actor: input.actor, action: 'store.order.secure_document.read', targetType: 'order_secure_request', targetId: input.id, metadata: { documentId: row.id } }, tx)
    return { bytes, filename: `order-document-${row.id}.${row.format}` }
  })
}

export async function reviewRequestedDocument(input: ExpertRequest & { accept: boolean; reason: unknown }) {
  const correction = typeof input.reason === 'string' && Object.hasOwn(SECURE_DOCUMENT_REASONS, input.reason) ? input.reason as SecureDocumentReason : null
  if (!input.accept && !correction) throw new StoreError('دلیل درخواست اصلاح را انتخاب کنید')
  return withExpertDocument(input, async (tx, request, userId) => {
    const row = await tx.orderSecureDocument.findFirst({
      where: { id: input.documentId, requestId: request.id, status: 'SUBMITTED' }, select: { id: true, version: true },
    })
    if (!row) throw stale()
    if (!input.accept && row.version >= SECURE_DOCUMENT_MAX_VERSIONS) throw new StoreError('سقف نسخه‌ها پر شده است. برای دریافت دوباره، درخواست تازه بسازید.', 409)
    const now = new Date()
    const claimed = await tx.orderSecureRequest.updateMany({
      where: { id: request.id, status: 'ANSWERED', expiresAt: { gt: now } },
      data: input.accept ? { status: 'CONSUMED', consumedAt: now } : { status: 'OPEN', answeredAt: null },
    })
    if (!claimed.count) throw stale()
    const document = await tx.orderSecureDocument.updateMany({
      where: { id: row.id, requestId: request.id, status: 'SUBMITTED' },
      data: { status: input.accept ? 'ACCEPTED' : 'RETURNED', correction: input.accept ? null : correction, encryptedBytes: '', reviewedAt: now },
    })
    if (!document.count) throw stale()
    if (!input.accept) await createInboxEvent({
      userId, kind: 'STORE_ACTION_REQUIRED', dedupeKey: `store-secure-document:${row.id}:correction`,
      titleEn: 'The specialist requested a corrected document', titleFa: 'کارشناس نسخهٔ اصلاح‌شدهٔ مدرک را درخواست کرد', bodyFa: 'دلیل اصلاح را در بخش درخواست امن سفارش ببینید.',
      href: `/dashboard/orders/${input.orderId}`, expiresAt: request.expiresAt,
    }, tx)
    await auditAdminStrict({ req: input.req, actor: input.actor, action: input.accept ? 'store.order.secure_document.accept' : 'store.order.secure_document.correct', targetType: 'order_secure_request', targetId: request.id, metadata: { documentId: row.id } }, tx)
    return { reviewed: true }
  })
}

export async function eraseClosedSecureDocuments(client: Pick<Tx, 'orderSecureDocument'>, now: Date, options?: { requestId?: number; orderId?: number }) {
  return client.orderSecureDocument.updateMany({
    where: { requestId: options?.requestId, status: 'SUBMITTED', request: { orderId: options?.orderId, OR: [
      { status: { in: ['CANCELLED', 'CONSUMED'] } },
      { order: { status: { not: 'PAID' } } },
      { order: { invoice: null } },
      { order: { invoice: { is: { status: { not: 'PAID' } } } } },
    ] } },
    data: { encryptedBytes: '', status: 'CLOSED', reviewedAt: now },
  })
}

/** Recheck scoped high-priority messages before an SMS, email or retry is sent. */
export async function secureDocumentNoticeCurrent(event: { userId: number; kind: string; dedupeKey: string }, now: Date) {
  const match = /^store-secure-document:(\d{1,10}):(request|submitted|correction)$/.exec(event.dedupeKey)
  if (!match) return false
  const id = Number(match[1]), action = match[2]
  if (id > 2_147_483_647) return false
  const requestId = action === 'request' ? id : (await db.orderSecureDocument.findUnique({
    where: { id }, select: { requestId: true },
  }))?.requestId
  if (!requestId) return false
  const request = await db.orderSecureRequest.findFirst({
    where: { id: requestId, kind: 'DOCUMENT', expiresAt: { gt: now }, status: action === 'submitted' ? 'ANSWERED' : 'OPEN' },
    select: { orderId: true, lineId: true, requestedById: true, documents: { take: 1, orderBy: { version: 'desc' }, select: { id: true, status: true } } },
  })
  if (!request) return false
  const latest = request.documents[0]
  if (action === 'request' ? !!latest : latest?.id !== id || latest.status !== (action === 'submitted' ? 'SUBMITTED' : 'RETURNED')) return false
  try {
    const order = await ownedOrder(db, request.orderId)
    if (order.assigneeId !== request.requestedById || !activeExpert(order) || !await requestWorkIsActive(db, order)) return false
    if (request.lineId) await assertSecureLine(db, request.orderId, request.lineId)
    return action === 'submitted'
      ? event.kind === 'STORE_CUSTOMER_REPLY' && event.userId === request.requestedById
      : event.kind === 'STORE_ACTION_REQUIRED' && event.userId === order.userId
  } catch (error) {
    if (error instanceof StoreError && ['ORDER_NOT_FOUND', 'SECURE_LINE_CLOSED'].includes(error.code || '')) return false
    throw error
  }
}
