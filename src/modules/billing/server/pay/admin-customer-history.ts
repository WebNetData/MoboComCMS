import type { Prisma } from '@prisma/client'
import { PayError, type AdminPayCustomerHistory } from '@/modules/billing/domain/pay'
import { requirePerm } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { normalizeMobile } from '@/modules/sms/domain/sms'
import { payAudit, payContext, payTransaction, type PayActor } from './context'
import { fingerprint } from './payments'

const decrypt = (value: string) => {
  try { return value ? decryptPanelCredential(value) : '' } catch { return '' }
}

export function adminPayCustomerHistory(actor: PayActor, id: string): Promise<AdminPayCustomerHistory> {
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const admin = await requirePerm(actor.req, 'mobocom-pay.manage', tx)
    if (!admin || admin.id !== actor.id || actor.machine || !actorHasFullAccess(admin))
      throw new PayError('تاریخچهٔ پرداخت‌کننده به دسترسی مدیر کل نیاز دارد', 403)
    const current = await tx.payPayment.findUnique({ where: { id }, select: {
      merchantId: true, createdAt: true, payerPhoneCiphertext: true, payerVerifiedAt: true,
      botDelivery: { select: { customerContactCiphertext: true } },
    } })
    if (!current) throw new PayError('پرداخت پیدا نشد', 404)
    const scope = { merchantId: current.merchantId, id: { not: id }, createdAt: { lte: current.createdAt } }
    const phone = current.payerVerifiedAt ? normalizeMobile(decrypt(current.payerPhoneCiphertext)) : ''
    let telegramId = ''
    try {
      const value = JSON.parse(decrypt(current.botDelivery?.customerContactCiphertext || '')).telegramId
      if (typeof value === 'string' && /^[1-9]\d{0,15}$/.test(value)) telegramId = value
    } catch { /* Older payments contain no recoverable Telegram identity. */ }
    const phoneCandidates = phone ? await tx.payPayment.findMany({
      where: { ...scope, payerPhoneLast4: phone.slice(-4), payerVerifiedAt: { not: null } },
      select: { id: true, payerPhoneCiphertext: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 501,
    }) : []
    const phoneIds = new Set(phoneCandidates.slice(0, 500).filter(r => normalizeMobile(decrypt(r.payerPhoneCiphertext)) === phone).map(r => r.id))
    const telegramHashes = telegramId ? ['purchase', 'renewal', 'balance_increase'].map(type => fingerprint({ userId: telegramId, type })) : []
    const telegramKeys = new Set(telegramHashes)
    const evidence: Prisma.PayPaymentWhereInput[] = []
    if (phoneIds.size) evidence.push({ id: { in: [...phoneIds] } })
    if (telegramHashes.length) evidence.push({ botDelivery: { customerRefHash: { in: telegramHashes } } })
    const rows = evidence.length ? await tx.payPayment.findMany({
      where: { ...scope, OR: evidence }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 26,
      select: { id: true, externalId: true, status: true, amountMinor: true, createdAt: true, expiresAt: true,
        botDelivery: { select: { customerRefHash: true } } },
    }) : []
    await payAudit(tx, actor, 'payment.customer-history.read', id)
    const now = new Date()
    return { limited: phoneCandidates.length > 500 || rows.length > 25,
      items: rows.slice(0, 25).map(row => ({
        id: row.id, order: row.externalId, amountRial: row.amountMinor.toString(), createdAt: row.createdAt.toISOString(),
        status: row.status === 'PENDING' && row.expiresAt <= now ? 'EXPIRED' : row.status,
        phoneMatch: phoneIds.has(row.id), telegramMatch: telegramKeys.has(row.botDelivery?.customerRefHash || ''),
      })),
    }
  })
}
