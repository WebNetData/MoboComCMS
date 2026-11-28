import type { Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import { requirePerm } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { normalizeMobile } from '@/modules/sms/domain/sms'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { payAudit, type PayActor } from './context'

export async function restrictPayPhoneSearch(actor: PayActor, tx: Prisma.TransactionClient, criteria: { AND: Prisma.PayPaymentWhereInput[] }, input: string) {
  const admin = await requirePerm(actor.req, 'mobocom-pay.manage', tx)
  if (!admin || admin.id !== actor.id || actor.machine || !actorHasFullAccess(admin))
    throw new PayError('جست‌وجوی شمارهٔ کامل موبایل برای مدیر کل در دسترس است', 403)
  const phone = normalizeMobile(input)
  if (!phone) throw new PayError('شمارهٔ کامل موبایل را وارد کنید', 422)
  const candidates = await tx.payPayment.findMany({
    where: { AND: [...criteria.AND, { payerPhoneLast4: phone.slice(-4), payerVerifiedAt: { not: null } }] },
    select: { id: true, payerPhoneCiphertext: true }, take: 501,
  })
  if (candidates.length > 500) throw new PayError('برای جست‌وجوی شمارهٔ موبایل، بازهٔ تاریخ یا پذیرنده را محدود کنید', 422)
  const matching = candidates.filter(row => {
    try { return normalizeMobile(decryptPanelCredential(row.payerPhoneCiphertext)) === phone }
    catch { return false }
  }).map(row => row.id)
  await payAudit(tx, actor, 'payments.payer-phone.search', '')
  criteria.AND.push({ id: { in: matching } })
}
