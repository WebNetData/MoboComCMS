import type { NextRequest } from 'next/server'
import { requireUser } from '@/modules/identity/server/access'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { err, ok } from '@/platform/http/response'
import { personalRecommendations } from './personal'

export async function GET(request: NextRequest) {
  const member = await requireUser(request)
  let response: Response
  if (!member) {
    response = err('وارد شوید', 401)
  } else if (!(await rateLimitStrict(`recommendations:home:${member.id}`, 20, 60_000)).ok) {
    response = err('کمی بعد دوباره تلاش کنید', 429)
  } else {
    const { items } = await personalRecommendations(member.id, 6, 'home')
    if (items.length && (await requireUser(request))?.id !== member.id) response = err('وارد شوید', 401)
    else response = ok({
      memberId: member.id,
      items: items.map(({ item }) => ({
        type: item.type, id: item.id, title: item.title, titleEn: item.titleEn || '', url: item.url,
      })),
    })
  }
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
