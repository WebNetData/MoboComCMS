import { createSectionSettingsHistory, updateJsonSetting } from '@/modules/settings/server'
import { auditAdminStrict, type AdminAuditInput } from '@/platform/audit/server'
import { recordRevision } from '@/modules/content/server/revisions'
import { TransferError } from '@/modules/billing/domain/card-transfer'
import { normalizePaySettings } from '@/modules/billing/domain/pay-policy'

export const paySettingsStorageId = 'billing.mobocom-pay.v1'

export const paySettings = createSectionSettingsHistory(
  paySettingsStorageId,
  'settings-mobocom-pay',
  normalizePaySettings,
  (value) => ({
    incomingEnabled: value.incomingEnabled,
    providerId: value.providerId,
    bankAccountIds: value.bankAccountIds,
    preferHealthySms: value.preferHealthySms,
    balanceOpenQuotes: value.balanceOpenQuotes,
    bankOpenQuoteLimits: value.bankOpenQuoteLimits,
    feeBps: value.feeBps,
    receiptRetentionDays: value.receiptRetentionDays,
  }),
)

export function setSharedReceivingAccount(id: number, included: boolean, audit: Pick<AdminAuditInput, 'req' | 'actor'>) {
  return updateJsonSetting(paySettingsStorageId, async (stored, tx) => {
    const before = normalizePaySettings(stored)
    if (before.bankAccountIds.includes(id) === included) return { id, included }
    if (included && !await tx.bankAccount.count({ where: { id, archivedAt: null, active: true } }))
      throw new TransferError('برای فهرست مشترک یک حساب مقصد فعال انتخاب کنید', 409)
    // Never empty a restricted pool implicitly. Reclaim removed slots on explicit replacement.
    const removed = included ? await tx.bankAccount.findMany({
      where: { id: { in: before.bankAccountIds }, removedAt: { not: null } }, select: { id: true },
    }) : []
    const retained = before.bankAccountIds.filter(accountId => !removed.some(row => row.id === accountId))
    if (included && retained.length >= 20) throw new TransferError('فهرست مشترک حداکثر ۲۰ حساب می‌پذیرد', 409)
    const bankAccountIds = included ? [...retained, id] : before.bankAccountIds.filter(accountId => accountId !== id)
    const next = normalizePaySettings({ ...before, bankAccountIds })
    stored.bankAccountIds = bankAccountIds
    stored.bankOpenQuoteLimits = next.bankOpenQuoteLimits
    await recordRevision({
      entityType: 'settings-mobocom-pay', entityId: 1, actor: audit.actor, client: tx, strict: true,
      before: { value: JSON.stringify(before) }, after: { value: JSON.stringify(next) },
    })
    await auditAdminStrict({ ...audit, action: 'mobocom-pay.settings', targetType: 'setting', targetId: paySettingsStorageId, metadata: { bankAccountId: id, included } }, tx)
    return { id, included }
  })
}
export function bankFeedReady(providerId: string) {
  return Boolean(
    providerId &&
      process.env.MOBOCOM_PAY_BANK_PROVIDER === providerId &&
      (process.env.MOBOCOM_PAY_BANK_SECRET || '').length >= 32,
  )
}
