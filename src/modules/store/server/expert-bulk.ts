import { timingSafeEqual } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { digitalFingerprint } from '@/modules/catalog/server/digital-delivery'
import { writeExpertOrderTicket, ExpertOrderTicketError } from '@/modules/support/server/expert-order-ticket'
import { ensureOrderConversation } from '@/modules/store/server/order-conversation'
import { source, safeText, identifier, serviceAudit, db, StoreError, type ServiceActor } from './order-services/shared'
import { logEvent } from '@/platform/observability/logger'

type PreviewRow = { id: number; eligible: boolean; reason: string; title: string; version: string }
type Preview = { actor: number; expires: number; message: string; rows: PreviewRow[] }
function selection(input: Record<string, unknown>) {
  if (!Array.isArray(input.orderIds) || !input.orderIds.length || input.orderIds.length > 20) throw new StoreError('از یک تا بیست سفارش انتخاب کنید')
  const ids = [...new Set(input.orderIds.map(identifier))].sort((a, b) => a - b)
  return { ids, message: safeText(input.message, 1500) }
}
const sign = (raw: string) => digitalFingerprint(`store-bulk-v1:${raw}`)
function decode(token: unknown): Preview {
  if (typeof token !== 'string' || token.length > 24000) throw new StoreError('پیش‌نمایش معتبر نیست', 409)
  const [raw, signature, extra] = token.split('.')
  const expected = sign(raw)
  if (extra || !signature || signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw new StoreError('پیش‌نمایش معتبر نیست', 409)
  try { return JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) } catch { throw new StoreError('پیش‌نمایش معتبر نیست', 409) }
}
export async function previewExpertBulk(actor: ServiceActor, input: Record<string, unknown>) {
  const { ids, message } = selection(input)
  const rows: PreviewRow[] = []
  for (const id of ids) {
    try {
      const row = await source(db, id, actor, true, false)
      if (!['PENDING', 'PROCESSING'].includes(row.productDelivery?.status || '')) throw new StoreError('سفارش در صف انجام نیست', 409)
      rows.push({ id, eligible: true, reason: '', title: `سفارش ${id}`, version: row.updatedAt.toISOString() })
    } catch (error) { if (!(error instanceof StoreError)) throw error; rows.push({ id, eligible: false, reason: 'در اختیار شما یا در صف انجام نیست', title: `سفارش ${id}`, version: '' }) }
  }
  const raw = Buffer.from(JSON.stringify({ actor: actor.id, expires: Date.now() + 5 * 60000, message, rows } satisfies Preview)).toString('base64url')
  return { token: `${raw}.${sign(raw)}`, orders: rows.map(({ version: _version, ...row }) => row), message }
}
export async function sendExpertBulk(req: NextRequest, actor: ServiceActor, input: Record<string, unknown>) {
  const { ids, message } = selection(input), preview = decode(input.token)
  if (preview.actor !== actor.id || preview.expires < Date.now() || preview.message !== message || JSON.stringify(ids) !== JSON.stringify(preview.rows.map(row => row.id))) throw new StoreError('پیش‌نمایش منقضی یا انتخاب تغییر کرده است؛ دوباره بررسی کنید', 409)
  if (typeof input.requestKey !== 'string' || !/^[a-f0-9-]{36}$/i.test(input.requestKey)) throw new StoreError('شناسه ارسال معتبر نیست')
  const prefix = `bulk:${actor.id}:${input.requestKey}:`, fingerprint = digitalFingerprint(message)
  const results: { id: number; ok: boolean; error?: string }[] = []
  for (const item of preview.rows) {
    if (!item.eligible) { results.push({ id: item.id, ok: false, error: item.reason }); continue }
    try {
      await db.$transaction(async tx => {
        const row = await source(tx, item.id, actor, true, false)
        // The canonical Order lock serializes retries and transfers; each recipient commits independently.
        await source(tx, item.id, actor, true, true)
        const sent = await tx.orderEvent.findFirst({ where: { orderId: item.id, actorId: actor.id, status: 'BULK_MESSAGE_SENT', note: { startsWith: prefix } }, select: { note: true } })
        if (sent) { if (sent.note !== `${prefix}${fingerprint}`) throw new StoreError('شناسه ارسال با متن دیگری استفاده شده است', 409); return }
        if (row.updatedAt.toISOString() !== item.version || !['PENDING', 'PROCESSING'].includes(row.productDelivery?.status || '')) throw new StoreError('سفارش تغییر کرده؛ دوباره پیش‌نمایش بگیرید', 409)
        const ticket = await ensureOrderConversation(tx, row.id, row.userId!, actor.id)
        const result = await writeExpertOrderTicket(tx, { key: `store:${row.id}`, orderId: row.id, userId: row.userId! }, actor.id, { purpose: 'message', message, version: ticket.messages[0]?.id ?? null })
        if (!result.sent) throw new StoreError('پیام ثبت نشد؛ گفت‌وگو را تازه کنید', 409)
        await tx.orderEvent.create({ data: { orderId: row.id, actorId: actor.id, status: 'BULK_MESSAGE_SENT', visible: false, note: `${prefix}${fingerprint}` } })
        await serviceAudit(tx, req, actor, row.id, 'bulk.message', { ticketId: ticket.id, recipientOrderId: row.id })
      })
      results.push({ id: item.id, ok: true })
    } catch (error) {
      const expected = error instanceof StoreError || error instanceof ExpertOrderTicketError
      if (!expected) logEvent('error', 'store.bulk_recipient_failed', { orderId: item.id, actorId: actor.id })
      results.push({ id: item.id, ok: false, error: expected ? error.message : 'ارسال این سفارش انجام نشد؛ دوباره بررسی کنید' })
    }
  }
  return { results }
}
