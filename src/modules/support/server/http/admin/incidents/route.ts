import { NextRequest } from 'next/server'
import { isModuleEnabled } from '@/extensions/server/modules'
import { auditAdminStrict } from '@/platform/audit/server'
import { db } from '@/platform/database/prisma'
import { requirePerm } from '@/modules/identity/server/access'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { err, ok } from '@/platform/http/response'
import { validateIncident } from '@/modules/support/domain/incidents'
const permission = (cloud: boolean) => cloud ? 'hosting.manage' : 'tickets.handle'

async function list(req: NextRequest, cloud: boolean) {
  if (!await requirePerm(req, permission(cloud))) return err('forbidden', 403)
  const [incidents, panels] = await Promise.all([
    db.serviceIncident.findMany({
      where: { cloudArea: cloud ? { not: null } : null },
      orderBy: { updatedAt: 'desc' }, take: 200,
    }),
    cloud ? [] : db.panel.findMany({ select: { id: true, name: true } }),
  ])
  const response = ok({ incidents, panels })
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
async function save(req: NextRequest, editing: boolean, cloud: boolean) {
  const origin = req.headers.get('origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host') ?? req.nextUrl.host)) return err('invalid origin', 403)
  return db.$transaction(async tx => {
    const actor = await requirePerm(req, permission(cloud), tx)
    if (!actor) return err('forbidden', 403)
    const input = await req.json().catch(() => null)
    let data
    try { data = validateIncident(input) } catch (e) { return err((e as Error).message, 400) }
    if (editing && (!Number.isSafeInteger(input.id) || input.id <= 0)) return err('invalid id', 400)
    if (Boolean(data.cloudArea) !== cloud) return err('محدودهٔ اعلان معتبر نیست', 400)
    if (cloud && !await isModuleEnabled('hosting', tx)) return err('ابر موبوکام فعال نیست', 404)
    if (data.panelId !== null && !await tx.panel.findUnique({ where: { id: data.panelId }, select: { id: true } })) {
      return err('service not found', 400)
    }
    const audit = (id: number) => auditAdminStrict({
      req, actor, action: editing ? 'support.cloud-incident.update' : 'support.cloud-incident.create',
      targetType: 'service-incident', targetId: id, metadata: { area: data.cloudArea, status: data.status },
    }, tx)
    if (!editing) {
      const incident = await tx.serviceIncident.create({ data })
      if (data.cloudArea) await audit(incident.id)
      return ok(incident)
    }
    const result = await tx.serviceIncident.updateMany({ where: { id: input.id, cloudArea: data.cloudArea }, data })
    if (!result.count) return err('اعلان در این محدوده پیدا نشد', 404)
    if (data.cloudArea) await audit(input.id)
    return ok({ saved: true })
  })
}
export const GET = (req: NextRequest) => list(req, false)
export const POST = (req: NextRequest) => save(req, false, false)
export const PATCH = (req: NextRequest) => save(req, true, false)
export const GET_cloud = (req: NextRequest) => list(req, true)
export const POST_cloud = (req: NextRequest) => save(req, false, true)
export const PATCH_cloud = (req: NextRequest) => save(req, true, true)
