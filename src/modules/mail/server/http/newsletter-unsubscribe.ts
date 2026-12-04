import type { NextRequest } from 'next/server'
import { siteRedirect } from '@/platform/http/redirect'
import { err, ok } from '@/platform/http/response'
import { JsonBodyError, readBoundedBody } from '@/platform/http/read-json'
import { unsubscribe } from '@/modules/mail/server/newsletter-subscription'

/** The browser form and the one-click mail header both reach this operation. */
export async function POST_unsubscribe(req: NextRequest) {
  const contentType = req.headers.get('content-type') || ''
  const mediaType = contentType.split(';', 1)[0].trim().toLowerCase()
  const isForm = mediaType === 'application/x-www-form-urlencoded' || mediaType === 'multipart/form-data'
  let form: FormData | null = null
  if (isForm) {
    try {
      const body = await readBoundedBody(req, 4096, true)
      form = await new Response(new Uint8Array(body), { headers: { 'content-type': contentType } }).formData().catch(() => null)
    } catch (error) {
      if (error instanceof JsonBodyError) return err(error.message, error.status)
      return err('خواندن درخواست لغو عضویت انجام نشد', 400)
    }
  }

  const field = form?.get('t')
  const value = req.nextUrl.searchParams.get('t') || (typeof field === 'string' ? field : '')
  const email = await unsubscribe(value)
  if (isForm && form?.get('List-Unsubscribe') !== 'One-Click') return siteRedirect(`/newsletter/unsubscribe?done=${email ? 1 : 0}`)
  return email ? ok({ unsubscribed: true }) : err('پیوند لغو عضویت معتبر نیست', 404)
}
