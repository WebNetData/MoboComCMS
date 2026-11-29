import type { NextRequest } from 'next/server'
import { isModuleEnabled } from '@/extensions/server/modules'
import { AUTHOR_SECTIONS, authorPermissionOf } from '@/modules/identity/domain/sections'
import { currentAdminHasPermission, requireAdmin, requireContentScope } from '@/modules/identity/server/access'
import { publicationSections, type PublicationSection, type PublicationStatus } from '@/modules/content/domain/publication-quality'
import { readPublicationQuality } from '@/modules/content/server/publication-quality'
import { err, ok } from '@/platform/http/response'

const magazinePermission = AUTHOR_SECTIONS.find(section => section.id === 'magazine')!.manage
const config: Record<PublicationSection, { module: string; permission: string }> = {
  magazine: { module: 'journal', permission: magazinePermission },
  movies: { module: 'cinema', permission: 'cinema.manage' },
  series: { module: 'cinema', permission: 'cinema.manage' },
  games: { module: 'games', permission: 'games.manage' },
  software: { module: 'software', permission: 'software.manage' },
  store: { module: 'store', permission: 'cms.products' },
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return err('forbidden', 403)
  const available = await Promise.all(publicationSections.map(async ({ id }) => {
    const { permission, module } = config[id]
    const managing = currentAdminHasPermission(admin, permission)
    const author = authorPermissionOf(permission)
    if (!managing && (!author || !currentAdminHasPermission(admin, author))) return null
    if (!await isModuleEnabled(module)) return null
    return { id, authorId: managing ? null : admin.id }
  }))
  const allowed = available.filter(item => item !== null)
  const requested = req.nextUrl.searchParams.get('section')
  const scope = requested ? allowed.find(item => item.id === requested) : allowed[0]
  if (!scope) return err('به این بخش دسترسی ندارید یا بخش غیرفعال است.', 403)
  const status = req.nextUrl.searchParams.get('status') || 'waiting'
  if (status !== 'waiting' && status !== 'published') return err('وضعیت نامعتبر است.', 400)
  const cursor = req.nextUrl.searchParams.get('before')
  const before = cursor ? Number(cursor) : undefined
  if (cursor && (!/^\d+$/.test(cursor) || !Number.isSafeInteger(before) || before! < 1 || before! > 2147483647))
    return err('صفحهٔ درخواست‌شده معتبر نیست.', 400)
  const permission = config[scope.id].permission
  const selected = await requireContentScope(req, permission, authorPermissionOf(permission))
  if (!selected) return err('به این بخش دسترسی ندارید یا بخش غیرفعال است.', 403)
  const result = await readPublicationQuality(scope.id, { authorId: selected.authorId, status: status as PublicationStatus, before })
  const response = ok({ section: scope.id, allowed: allowed.map(item => item.id), ...result })
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
