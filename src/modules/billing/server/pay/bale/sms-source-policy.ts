import type { PaySmsSource, Prisma } from '@prisma/client'
import { smsSourceConfig } from '@/modules/billing/domain/pay-sms-source'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import type { TransferDisplay } from '@/modules/billing/domain/auto-transfer'
import { smsAccountDigits } from '../sms/account'
import { sourceOwner } from './access'

export function smsCredentialsReady(source: { bankCode: string; templateJson: string; secretCiphertext: string }) {
  try {
    const { template } = smsSourceConfig(JSON.parse(source.templateJson))
    return template.bankCode === source.bankCode && source.secretCiphertext.startsWith('encv1:')
      && /^[A-Za-z0-9_-]{43}$/.test(decryptPanelCredential(source.secretCiphertext))
  } catch { return false }
}

export function collectionDisplayReady(bank: { cardNumber: string; accountNumber: string; sheba: string }, display: TransferDisplay, assigned?: number | null) {
  return (!assigned || Boolean(display.cardNumber && bank.cardNumber)) &&
    Boolean(display.cardNumber && bank.cardNumber || display.accountNumber && bank.accountNumber || display.iban && bank.sheba)
}

/** The checkout candidate selector and read-only setup view share these exact rules. */
export async function inspectCollectionSmsSource(tx: Prisma.TransactionClient, source: PaySmsSource,
  bank: { id: number; accountNumber: string; smsAutoVerify: boolean }, needsAccount: boolean) {
  const denied = (code: string) => ({ code, owner: null })
  if (source.bankAccountId !== bank.id) return denied('SOURCE_ACCOUNT_MISMATCH')
  if (bank.smsAutoVerify === false) return denied('BANK_AUTOMATIC_OFF')
  if (!source.active) return denied('SOURCE_INACTIVE')
  if (!source.verified) return denied('SOURCE_NOT_VERIFIED')
  if (!smsCredentialsReady(source)) return denied('SOURCE_CONFIG_INVALID')
  const owner = await sourceOwner(source.ownerUserId, tx)
  if (!owner) return denied('SOURCE_OWNER_UNAVAILABLE')
  if (needsAccount && !(smsAccountDigits(bank.accountNumber) &&
      smsSourceConfig(JSON.parse(source.templateJson)).template.creditTemplate.includes('{account}')))
    return denied('SOURCE_ACCOUNT_REQUIRED')
  return { code: 'SOURCE_CONFIGURED', owner }
}
