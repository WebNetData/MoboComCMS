import type { NextRequest } from 'next/server'
import { moduleGuard } from '@/extensions/server/modules'
import { requirePerm } from '@/modules/identity/server/access'
import { RevisionError } from '@/modules/content/server/revisions'
import { EXPERT_WORK_POLICY_FIELDS, EXPERT_WORK_VIEWS, isExpertWorkMinute, type ExpertWorkView } from '@/modules/support/domain/expert-work-sla'
import { expertWorkQueue, expertWorkSettings } from '@/modules/support/server/expert-work-sla'
import { expertWorkForms } from '@/modules/forms/server/expert-work-scope'
import { formStaff, mayHandle } from '@/modules/forms/server/advanced'
import { FormsError, parseForm } from '@/modules/forms/domain/forms'
import { workOnSubmission } from '@/modules/forms/server/paid'
import { StoreError } from '@/modules/store/domain/store'
import { assignOrder, orderSpecialists } from '@/modules/store/server/order-work'
import { auditAdminStrict } from '@/platform/audit/server'
import { err, ok } from '@/platform/http/response'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'

const positiveId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647

async function expertWorkSla(req: NextRequest) {
  const source = req.nextUrl.searchParams.get('source')
  if (source !== 'store' && source !== 'form') return err('نوع درخواست معتبر نیست', 400)
  const disabled = await moduleGuard(source === 'store' ? 'store' : 'forms')
  if (disabled) return disabled
  const managerPerm = source === 'store' ? 'orders.manage' : 'cms.pages'
  const handlerPerm = source === 'store' ? 'store.orders.handle' : 'forms.handle'
  const manager = await requirePerm(req, managerPerm)
  const actor = manager || await requirePerm(req, handlerPerm)
  if (!actor || (req.method === 'POST' && !manager)) return err('دسترسی مجاز نیست', 403)
  const rawAfter = req.nextUrl.searchParams.get('after')
  const after = rawAfter === null ? null : Number(rawAfter)
  const view = req.nextUrl.searchParams.get('view') ?? 'overdue'
  if (after !== null && !positiveId(after)) return err('شمارهٔ پیگیری صف معتبر نیست', 400)
  if (!EXPERT_WORK_VIEWS.includes(view as ExpertWorkView)) return err('فیلتر صف معتبر نیست', 400)
  try {
    if (req.method === 'POST' || req.method === 'PATCH') {
      const origin = req.headers.get('origin')
      if (!origin || !originIsThisSite(origin, req.nextUrl.host)) return err('مبدأ درخواست معتبر نیست', 403)
      const input = await readJsonObject(req, 2048)
      if (req.method === 'PATCH') {
        const { id, action, expectedAssigneeId, assigneeId } = input
        if (!positiveId(id) || (expectedAssigneeId !== null && !positiveId(expectedAssigneeId))) return err('شناسهٔ سفارش یا مسئول معتبر نیست', 422)
        if (action === 'take' && expectedAssigneeId !== null) return err('فقط سفارش آزاد را می‌توانید بردارید', 409)
        if (action === 'assign' && !manager) return err('سپردن کار به همکار به دسترسی مدیریت نیاز دارد', 403)
        if (action !== 'take' && (action !== 'assign' || (assigneeId !== null && !positiveId(assigneeId)))) return err('عملیات واگذاری معتبر نیست', 422)
        const target = action === 'take' ? actor.id : assigneeId as number | null
        const permission = manager ? managerPerm : handlerPerm
        const audit = {
          req, actor, targetType: source === 'store' ? 'order' : 'form_submission', targetId: id,
          action: source === 'store' ? 'store.order.assign' : 'forms.submission_assign',
          metadata: { previous: expectedAssigneeId, assigneeId: target },
        }
        if (source === 'store') {
          await assignOrder(id, target, { actorId: actor.id, manager: Boolean(manager) }, {
            expert: { expectedAssigneeId },
            beforeWrite: async tx => {
              if (!(await requirePerm(req, permission, tx))) throw new StoreError('دسترسی رسیدگی به سفارش تغییر کرده است', 403)
            },
            commit: async tx => { await auditAdminStrict(audit, tx) },
          })
        } else {
          const patch = action === 'take' ? { take: true } : target === null ? { take: false } : { assignTo: target }
          await workOnSubmission(id, actor, patch, Boolean(manager), {
            expectedAssigneeId,
            authorize: async tx => {
              const current = await requirePerm(req, permission, tx)
              if (!current) throw new FormsError('دسترسی رسیدگی به فرم تغییر کرده است', 403)
              if (!manager) {
                const row = await tx.formSubmission.findUnique({ where: { id }, select: { form: true } })
                if (!row || !mayHandle(parseForm(row.form), current, false)) throw new FormsError('این فرم به شما سپرده نشده است', 403)
              }
            },
            commit: async tx => { await auditAdminStrict(audit, tx) },
          })
        }
        return ok({ assigneeId: target })
      }
      if (!EXPERT_WORK_POLICY_FIELDS.every(field => isExpertWorkMinute(input[field])) || typeof input.revision !== 'string' || !/^[a-f0-9]{64}$/.test(input.revision)) {
        return err('مهلت‌ها را به دقیقه و به‌صورت عدد صحیح وارد کنید', 422)
      }
      await expertWorkSettings(source).save(input, { req, actor, expected: input.revision })
    }
    const forms = source === 'form' ? await expertWorkForms(actor.id, Boolean(manager)) : []
    const queue = await expertWorkQueue(source, req.method === 'POST' ? null : after, new Date(), view as ExpertWorkView,
      { id: actor.id, manager: Boolean(manager), formIds: forms.map(form => form.id) })
    if (manager && queue.items.length) {
      const staff = source === 'store' ? await orderSpecialists() : await formStaff()
      const handlers = new Map(forms.map(form => [form.id, form.handlers]))
      queue.items.forEach(item => {
        const allowed = item.formId === null ? undefined : handlers.get(item.formId)
        item.staff = staff.filter(person => !allowed?.length || allowed.includes(person.id)).map(({ id, name }) => ({ id, name }))
      })
    }
    const response = ok(queue)
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  } catch (error) {
    if (error instanceof RevisionError || error instanceof JsonBodyError || error instanceof FormsError || error instanceof StoreError) return err(error.message, error.status)
    if ((error as { code?: string })?.code === 'P2034') return err('واگذاری هم‌زمان تغییر کرده است؛ صف را تازه کنید', 409)
    throw error
  }
}

export { expertWorkSla as GET, expertWorkSla as POST, expertWorkSla as PATCH }
