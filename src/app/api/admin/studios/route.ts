import type { NextRequest } from 'next/server'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { auditAdmin } from '@/platform/audit/server'
import { err, ok } from '@/platform/http/response'
import { adminStudios, updateStudio } from '@/modules/studios/server/admin'

// A studio's profile is shared by the games and the film catalogues, so changing it takes the right to both;
// the manager of one of them alone cannot.
async function guard(req: NextRequest) {
  const games = await adminGuard(req, null, ['games.manage'])
  return 'response' in games ? games : adminGuard(req, null, ['cinema.manage'])
}

export async function GET(req: NextRequest) {
  const access = await guard(req)
  if ('response' in access) return access.response
  const p = req.nextUrl.searchParams
  const desk = p.get('desk') === '1'
  return ok(await adminStudios({ q: p.get('q') || '', page: Number(p.get('page')) || 1, ...(desk && {
    desk, info: p.get('info') || '', catalog: p.get('catalog') || '', sort: p.get('sort') || '',
  }) }))
}

export async function PATCH(req: NextRequest) {
  const access = await guard(req)
  if ('response' in access) return access.response
  const input = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!input) return err('داده نامعتبر است')
  try {
    const studio = await updateStudio(Number(input.id), input)
    await auditAdmin({ req, actor: access.admin, action: 'studio.update', targetType: 'studio', targetId: studio.id, metadata: { name: studio.name } })
    return ok(studio)
  } catch (error) {
    return err(error instanceof Error ? error.message : 'خطا در ذخیره', /not found/i.test(String(error)) ? 404 : 400)
  }
}
