import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { auditAdminStrict } from '@/platform/audit/server'
import { db } from '@/platform/database/prisma'
import { err, ok } from '@/platform/http/response'
import { ExpertOrderTicketError, readExpertOrderTicket, writeExpertOrderTicket } from '@/modules/support/server/expert-order-ticket'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { parseTicketSubmission, removeTicketFiles, saveTicketFiles, TicketUploadError, type TicketFile } from '@/modules/support/server/ticket-attachments'

type Authorize = (tx: Prisma.TransactionClient, write: boolean) => Promise<{
  context: Parameters<typeof readExpertOrderTicket>[1]
  actor: { id: number; email: string }
}>

/** The source owner scopes this command before the linked Support thread is read or changed. */
export async function expertOrderTicketResponse(req: NextRequest, authorize: Authorize, project?: (tx: Prisma.TransactionClient, context: Parameters<typeof readExpertOrderTicket>[1]) => Promise<Record<string, unknown>>) {
  const write = req.method === 'POST'
  if (write && (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host))) return err('درخواست باید از همین سایت ارسال شود', 403)
  let saved: TicketFile[] = []
  try {
    const submission = write ? req.headers.get('content-type')?.startsWith('multipart/form-data') ? await parseTicketSubmission(req) : { body: await readJsonObject(req, 16_384), files: [] } : null
    const input = submission?.body
    if (write && (!input || typeof input !== 'object' || Array.isArray(input))) return err('دادهٔ پیام معتبر نیست', 400)
    const result = await db.$transaction(async tx => {
      const { context, actor } = await authorize(tx, write)
      if (!(await rateLimitStrict(`expert-thread:${actor.id}`, write ? 40 : 240, 60_000)).ok) throw new ExpertOrderTicketError('کمی بعد دوباره تلاش کنید', 429)
      if (write) {
        if (submission?.files.length) { await saveTicketFiles(submission.files); saved = submission.files }
        const result = await writeExpertOrderTicket(tx, context, actor.id, { ...input, files: submission?.files })
        if (!result.sent && saved.length) { await removeTicketFiles(saved); saved = [] }
        if (result.sent) await auditAdminStrict({
          req, actor, action: result.created ? 'ticket.expert_order.open' : 'ticket.expert_order.reply',
          targetType: 'Ticket', targetId: result.id, metadata: { orderId: context.orderId, source: context.key },
        }, tx)
      }
      return { ticket: await readExpertOrderTicket(tx, context), ...await project?.(tx, context) }
    })
    const response = ok(result)
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  } catch (error) {
    if (saved.length) await removeTicketFiles(saved)
    if (error instanceof ExpertOrderTicketError) return err(error.message, error.status)
    if (error instanceof TicketUploadError || error instanceof JsonBodyError) return err(error.message, error.status)
    throw error
  }
}
