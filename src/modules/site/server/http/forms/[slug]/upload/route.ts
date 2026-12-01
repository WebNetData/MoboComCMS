import { moduleGuard } from '@/extensions/server/modules'
import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { clientIp } from '@/platform/http/rate-limit'
import { MultipartError, readMultipart } from '@/platform/http/multipart'
import { FormsError } from '@/modules/forms/domain/forms'
import { uploadFile } from '@/modules/forms/server/service'

/** POST /api/forms/<slug>/upload — one file for a "file" field (multipart, field name "file"). */
export async function POST(req: NextRequest, { params: paramsPromise }: { params: Promise<{ slug: string }> }) {
  const disabled = await moduleGuard('forms'); if (disabled) return disabled
  const params = await paramsPromise
  const origin = req.headers.get('origin')
  if (origin && origin !== req.nextUrl.origin && origin !== process.env.NEXTAUTH_URL) return err('درخواست غیرمجاز', 403)
  try {
    const form = await readMultipart(req, 6 * 1024 * 1024, 'حجم فایل حداکثر ۵ مگابایت است')
    const file = form.get('file')
    if (!(file instanceof File)) return err('فایلی ارسال نشد')
    return ok(await uploadFile(params.slug, file, clientIp(req.headers)), 201)
  } catch (error) {
    if (error instanceof FormsError || error instanceof MultipartError) return err(error.message, error.status)
    throw error
  }
}
