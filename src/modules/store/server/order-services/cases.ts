import type { NextRequest } from 'next/server'
import { replaceCode } from '@/modules/store/server/digital-codes'
import { source, identifier, revision, safeText, serviceMessage, serviceAudit, db, StoreError, type ServiceActor } from './shared'
import { readOrderServices } from './read'

export async function changeOrderCase(req: NextRequest, actor: ServiceActor, orderId: number, staff: boolean, input: Record<string, unknown>) {
  return db.$transaction(async tx => {
    const order = await source(tx, orderId, actor, staff)
    if (order.productDelivery?.status !== 'DELIVERED' || !order.productDelivery.deliveredAt) throw new StoreError('رسیدگی ضمانت پس از تحویل در دسترس است', 409)
    if (!staff && input.action === 'open-case') {
      if (typeof input.requestKey !== 'string' || !/^[a-f0-9-]{36}$/i.test(input.requestKey)) throw new StoreError('شناسه درخواست معتبر نیست')
      const description = safeText(input.description, 2000), issueType = String(input.issueType)
      if (!['CODE_INVALID', 'ACTIVATION', 'FILE', 'OTHER'].includes(issueType)) throw new StoreError('نوع مشکل را انتخاب کنید')
      const codeId = input.codeId == null || input.codeId === '' ? null : identifier(input.codeId)
      const old = await tx.orderServiceCase.findUnique({ where: { requestKey: input.requestKey } })
      if (old) {
        if (old.orderId !== orderId || old.description !== description || old.issueType !== issueType || old.codeId !== codeId) throw new StoreError('شناسه درخواست قبلاً با اطلاعات دیگری ثبت شده است', 409)
        return readOrderServices(orderId, actor, staff, tx)
      }
      const days = order.expertWork?.warrantyDays || 0
      if (!days || Date.now() > order.productDelivery.deliveredAt.getTime() + days * 86400_000) throw new StoreError('این سفارش در بازه ضمانت نیست', 409)
      if (issueType === 'CODE_INVALID' && !codeId) throw new StoreError('کد دارای مشکل را انتخاب کنید')
      if (codeId && !await tx.productDigitalCode.findFirst({ where: { id: codeId, orderId, returnedAt: null }, select: { id: true } })) throw new StoreError('کد به این سفارش تعلق ندارد', 404)
      if (await tx.orderServiceCase.findFirst({ where: { orderId, codeId, status: { in: ['OPEN', 'IN_PROGRESS'] } }, select: { id: true } })) throw new StoreError('درخواست باز برای این مورد وجود دارد', 409)
      const row = await tx.orderServiceCase.create({ data: { orderId, requestKey: input.requestKey, issueType, description, codeId } })
      await serviceMessage(tx, orderId, actor, false, `درخواست رسیدگی ضمانت ثبت شد: ${description}`)
      await serviceAudit(tx, req, actor, orderId, 'case.open', { caseId: row.id, issueType, codeId })
    } else if (staff && ['case', 'replace-code'].includes(String(input.action))) {
      const id = identifier(input.caseId), version = revision(input.version)
      const row = await tx.orderServiceCase.findFirst({ where: { id, orderId } })
      if (!row) throw new StoreError('درخواست پیدا نشد', 404)
      // The promise is evaluated when the buyer opened the case; staff delay cannot expire it.
      const days = order.expertWork?.warrantyDays || 0
      if (!days || row.createdAt.getTime() > order.productDelivery.deliveredAt.getTime() + days * 86400_000) throw new StoreError('درخواست زیر پوشش ضمانت ثبت نشده است', 409)
      if (input.action === 'replace-code' && row.status === 'RESOLVED' && row.replacementCodeId && row.version === version + 1) return readOrderServices(orderId, actor, staff, tx)
      if (!['OPEN', 'IN_PROGRESS'].includes(row.status) || row.version !== version) throw new StoreError('وضعیت درخواست تغییر کرده است', 409)
      let replacementCodeId: number | undefined
      let status = String(input.status), resolution = ''
      if (input.action === 'replace-code') {
        if (row.issueType !== 'CODE_INVALID' || !row.codeId) throw new StoreError('این درخواست برای جایگزینی کد نیست', 409)
        const code = await tx.productDigitalCode.findFirst({ where: { id: row.codeId, orderId, returnedAt: null }, select: { productId: true } })
        if (!code) throw new StoreError('کد قبلاً بازپس گرفته یا جایگزین شده است', 409)
        replacementCodeId = (await replaceCode({ productId: code.productId, codeId: row.codeId, actorId: actor.id, note: `رسیدگی ضمانت ${id}` }, tx)).codeId
        status = 'RESOLVED'; resolution = 'کد با یک کد تازه از همین محصول و گونه جایگزین شد. کد تازه در نتیجه سفارش در دسترس است.'
      } else {
        if (!['IN_PROGRESS', 'RESOLVED', 'REJECTED'].includes(status)) throw new StoreError('وضعیت رسیدگی معتبر نیست')
        resolution = safeText(input.resolution, 2000, status !== 'IN_PROGRESS')
      }
      if ((await tx.orderServiceCase.updateMany({ where: { id, orderId, version, status: row.status }, data: { status, resolution, replacementCodeId, version: { increment: 1 }, resolvedAt: ['RESOLVED', 'REJECTED'].includes(status) ? new Date() : null } })).count !== 1) throw new StoreError('درخواست هم‌زمان تغییر کرد', 409)
      await serviceMessage(tx, orderId, actor, true, status === 'IN_PROGRESS' ? 'درخواست ضمانت در حال رسیدگی است.' : `نتیجه رسیدگی ضمانت: ${resolution}`)
      await serviceAudit(tx, req, actor, orderId, 'case.resolve', { caseId: id, version, status, replacementCodeId })
    } else throw new StoreError('عملیات مجاز نیست', 403)
    return readOrderServices(orderId, actor, staff, tx)
  })
}
