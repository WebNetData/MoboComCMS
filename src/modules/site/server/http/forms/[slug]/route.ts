import { moduleGuard } from '@/extensions/server/modules'
import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { clientIp, rateLimitHit } from '@/platform/http/rate-limit'
import { requireUser } from '@/modules/identity/server/access'
import { FormsError } from '@/modules/forms/domain/forms'
import { publicFormBySlug, submitForm } from '@/modules/forms/server/service'
import { publicForm } from '@/modules/forms/domain/forms'
import { formPublication } from '@/modules/forms/server/localization'
import { isTranslationLocale } from '@/i18n/publication-languages'
import { FORM_SLUG } from '@/modules/forms/domain/embed'
import { humanCheckRefusal } from '@/modules/identity/server/human-check'

/** GET /api/forms/<slug> — a published form and whether it is open, for a form placed in written content. */
export async function GET(req: NextRequest, { params: paramsPromise }: { params: Promise<{ slug: string }> }) {
  const disabled = await moduleGuard('forms'); if (disabled) return disabled
  const { slug } = await paramsPromise
  if (!FORM_SLUG.test(slug)) return err('فرم پیدا نشد', 404)
  const found = await publicFormBySlug(slug)
  if (!found) return err('فرم پیدا نشد', 404)
  const locale = req.nextUrl.searchParams.get('locale')
  if (isTranslationLocale(locale)) {
    const display = await formPublication(found.form, locale)
    return Response.json({ form: display.form, state: found.state, translatedCopy: display.copy,
      ...(display.copy ? { translationLocale: locale } : {}) }, { headers: { 'Cache-Control': 'no-store' } })
  }
  return ok({ form: publicForm(found.form), state: found.state })
}

/** POST /api/forms/<slug> — submits answers and resolves the confirmation in the optional published locale. */
export async function POST(req: NextRequest, { params: paramsPromise }: { params: Promise<{ slug: string }> }) {
  const disabled = await moduleGuard('forms'); if (disabled) return disabled
  const params = await paramsPromise
  const origin = req.headers.get('origin')
  if (origin && origin !== req.nextUrl.origin && origin !== process.env.NEXTAUTH_URL) return err('درخواست غیرمجاز', 403)
  const ip = clientIp(req.headers)
  if (!rateLimitHit(`form:${params.slug}:${ip}`, 5, 60_000).ok) return err('کمی بعد دوباره تلاش کنید', 429)
  const raw = await req.text()
  if (raw.length > 64_000) return err('اطلاعات بیش از حد بزرگ است', 413)
  let body: { values?: unknown; website?: unknown; humanCheck?: unknown; locale?: unknown }
  try { body = JSON.parse(raw) } catch { return err('داده نامعتبر') }
  const refused = await humanCheckRefusal(body?.humanCheck, req.headers, 'form')
  if (refused) return refused
  const user = await requireUser(req)
  try {
    const locale = isTranslationLocale(body?.locale) ? body.locale : undefined
    const result = await submitForm(params.slug, { values: body?.values, website: body?.website, locale }, { userId: user?.id ?? null, ip })
    return ok(result, 201)
  } catch (error) {
    if (error instanceof FormsError) return err(error.message, error.status)
    throw error
  }
}
