import { moduleGuard } from '@/extensions/server/modules'
import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { auditAdmin } from '@/platform/audit/server'
import { requirePerm } from '@/modules/identity/server/access'
import { FormsError } from '@/modules/forms/domain/forms'
import { deleteForm, duplicateForm, listFormOptions, listForms, saveForm, templateList } from '@/modules/forms/server/service'
import { formStaff, mayHandle } from '@/modules/forms/server/advanced'

const idOf = (value: unknown) => { const id = Number(value); return Number.isSafeInteger(id) && id > 0 ? id : 0 }
const failure = (error: unknown) => { if (error instanceof FormsError) return err(error.message, error.status); throw error }
const isPicker = (req: NextRequest) => req.nextUrl.searchParams.get('picker') === '1'

function privateResponse(response: Response) {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

/** GET /api/admin/forms → { forms, templates } */
export async function GET(req: NextRequest) {
  const picker = isPicker(req)
  const disabled = await moduleGuard('forms'); if (disabled) return picker ? privateResponse(disabled) : disabled
  const builder = await requirePerm(req, 'cms.pages')
  if (picker) {
    if (!builder) return privateResponse(err('دسترسی مجاز نیست', 403))
    const params = req.nextUrl.searchParams
    const query = (params.get('q') ?? '').trim().slice(0, 150)
    const selected = (params.get('selected') ?? '').slice(0, 80)
    return privateResponse(ok({ options: await listFormOptions(query, selected) }))
  }
  const reader = builder || await requirePerm(req, 'forms.handle')
  if (!reader) return err('دسترسی مجاز نیست', 403)
  // Somebody who only handles answers sees the forms given to them.
  const forms = (await listForms()).filter((form) => mayHandle(form, reader, Boolean(builder)))
    .map(form => !builder && form.settings ? { ...form, settings: { ...form.settings, webhooks: [] } } : form)
  if (req.nextUrl.searchParams.get('staff') === '1') return ok({ staff: await formStaff() })
  // Older clients read the bare list.
  if (req.nextUrl.searchParams.get('legacy') === '1') return ok(forms)
  return ok({ forms, templates: templateList(), canBuild: Boolean(builder), me: reader.id })
}

/** POST /api/admin/forms — a form to save, or { op: 'duplicate' | 'delete', id }. */
export async function POST(req: NextRequest) {
  const picker = isPicker(req)
  const reply = (response: Response) => picker ? privateResponse(response) : response
  const disabled = await moduleGuard('forms'); if (disabled) return reply(disabled)
  const admin = await requirePerm(req, 'cms.pages')
  if (!admin) return reply(err('دسترسی مجاز نیست', 403))
  const raw = await req.text()
  if (raw.length > 200_000) return reply(err('فرم بیش از حد بزرگ است', 413))
  let body: Record<string, unknown>
  try { body = JSON.parse(raw) } catch { return reply(err('داده نامعتبر')) }
  const audit = (action: string, id: string | number) => auditAdmin({ req, actor: admin, action: `forms.${action}`, targetType: 'form', targetId: String(id), metadata: {} })
  try {
    if (picker) {
      if (!body || typeof body !== 'object' || 'id' in body || 'op' in body || body.published !== false) {
        return reply(err('صفحه‌ساز فقط می‌تواند یک پیش‌نویس فرم تازه بسازد.'))
      }
      const steps = body.settings && typeof body.settings === 'object' ? (body.settings as { steps?: unknown }).steps : undefined
      const saved = await saveForm({
        slug: body.slug, title: body.title, description: body.description, fields: body.fields,
        successText: body.successText, published: false, settings: { steps },
      })
      await audit('save', saved.id!)
      return reply(ok({ id: saved.id, slug: saved.slug, title: saved.title, published: saved.published }))
    }
    if (body.op === 'duplicate') { const copy = await duplicateForm(idOf(body.id)); await audit('duplicate', copy.id!); return ok(copy) }
    if (body.op === 'delete') { await deleteForm(idOf(body.id)); await audit('delete', idOf(body.id)); return ok({ ok: true }) }
    const saved = await saveForm(body)
    await audit('save', saved.id!)
    return ok(saved)
  } catch (error) { return reply(failure(error)) }
}
