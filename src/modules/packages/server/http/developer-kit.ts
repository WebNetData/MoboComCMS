import type { NextRequest } from 'next/server'
import { requirePerm } from '@/modules/identity/server/access'
import { err } from '@/platform/http/response'
import resources from '../../domain/developer-kit.generated.json'
import { writeZip } from '../../domain/zip'

type Sample = { filename: string; files: Record<string, string> }
const guides: Record<string, string> = resources.guides
const samples: Record<string, Sample> = resources.samples

export async function GET(req: NextRequest, context: { params: Promise<{ resource: string }> }) {
  if (!await requirePerm(req, 'settings.manage')) return err('دسترسی مجاز نیست.', 403)
  const { resource } = await context.params
  const headers = new Headers({ 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' })
  if (Object.hasOwn(guides, resource)) {
    headers.set('content-type', 'text/plain; charset=utf-8')
    if (req.nextUrl.searchParams.has('download')) headers.set('content-disposition', `attachment; filename="${resource}.md"`)
    return new Response(Buffer.from(guides[resource], 'base64').toString('utf8'), { headers })
  }
  if (Object.hasOwn(samples, resource)) {
    const sample = samples[resource]
    const files = new Map(Object.entries(sample.files).map(([name, value]) => [name, Buffer.from(value, 'base64')]))
    headers.set('content-type', 'application/zip')
    headers.set('content-disposition', `attachment; filename="${sample.filename}"`)
    return new Response(new Uint8Array(writeZip(files)), { headers })
  }
  return err('فایل پیدا نشد.', 404)
}
