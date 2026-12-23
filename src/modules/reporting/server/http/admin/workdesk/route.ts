import type { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { requireUser } from '@/modules/identity/server/access'
import { adminWorkdesk } from '@/modules/reporting/server/workdesk'
import { readWorkdeskOperations, workdeskImmediateActions } from '@/modules/reporting/server/immediate-actions'

export async function GET(req: NextRequest) {
  const actor = await requireUser(req)
  const response = actor?.role === 'ADMIN' ? await buildWorkdesk(req, actor) : err('دسترسی مجاز نیست', 403)
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

async function buildWorkdesk(req: NextRequest, actor: NonNullable<Awaited<ReturnType<typeof requireUser>>>) {
  const [queues, operations] = await Promise.all([
    adminWorkdesk(req),
    readWorkdeskOperations(actor),
  ])
  return ok({ memberId: actor.id, queues, immediate: workdeskImmediateActions(queues, operations) })
}
