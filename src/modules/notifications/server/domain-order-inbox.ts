import type { UserNotification } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { domainCancellationNoticeSource, legacyDomainCancellation } from '@/modules/notifications/domain/domain-order-notice-copy'

/** Recheck the historical template, which reported a refund even for unlinked domains. */
export async function visibleDomainOrderCopy(userId: number, rows: UserNotification[]) {
  const legacy = new Map(rows.flatMap(row => {
    const item = row.userId === userId ? legacyDomainCancellation(row) : null
    return item ? [[row.id, item] as const] : []
  }))
  if (!legacy.size) return rows

  const domains = await db.domain.findMany({
    where: { userId, id: { in: [...new Set([...legacy.values()].map(item => item.id))] }, orderId: { not: null } },
    select: { id: true, orderId: true },
  })
  const orderIds = domains.flatMap(row => row.orderId === null ? [] : [row.orderId])
  const refunds = orderIds.length ? await db.walletTx.findMany({
    where: { userId, orderId: { in: orderIds }, type: 'REFUND', status: 'DONE', amountMinor: { gt: 0n },
      idempotencyKey: { in: orderIds.map(id => `domain-refund:${id}`) } },
    select: { orderId: true, idempotencyKey: true },
  }) : []
  const credited = new Set(refunds.filter(row => row.idempotencyKey === `domain-refund:${row.orderId}`).map(row => row.orderId))
  const refundedDomains = new Set(domains.filter(domain => credited.has(domain.orderId)).map(domain => domain.id))
  return rows.map(row => {
    const item = legacy.get(row.id)
    return item ? { ...row, ...domainCancellationNoticeSource(item.domain, item.reason, refundedDomains.has(item.id)) } : row
  })
}
