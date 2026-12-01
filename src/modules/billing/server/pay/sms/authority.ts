import { timingSafeEqual } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { isModuleEnabled } from '@/extensions/server/modules'
import { PayError } from '@/modules/billing/domain/pay'
import { smsSourceConfig } from '@/modules/billing/domain/pay-sms-source'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { sourceOwner } from '../bale/access'

/** Shared ingress authority; liveness never supplies payment evidence. */
export async function authenticateSmsSource(tx: Prisma.TransactionClient, id: string, bearer: string) {
  if (!/^[a-f0-9-]{36}$/.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(bearer)) throw new PayError('کلید منبع معتبر نیست', 401, 'SMS_TOKEN_INVALID')
  if (!await isModuleEnabled('mobocom-pay', tx)) throw new PayError('دریافت پیامک غیرفعال است', 403)
  const source = await tx.paySmsSource.findUnique({ where: { id }, include: { bankAccount: true } })
  if (!source || !source.active || !source.verified) throw new PayError('منبع پیامک غیرفعال است', 401)
  const expected = Buffer.from(decryptPanelCredential(source.secretCiphertext)), supplied = Buffer.from(bearer)
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) throw new PayError('کلید منبع معتبر نیست', 401, 'SMS_TOKEN_INVALID')
  const owner = await sourceOwner(source.ownerUserId, tx)
  if (!owner || !source.bankAccount.active) throw new PayError('مجوز منبع معتبر نیست', 403)
  let config
  try { config = smsSourceConfig(JSON.parse(source.templateJson)) } catch { throw new PayError('قالب منبع معتبر نیست', 503) }
  if (config.template.bankCode !== source.bankCode) throw new PayError('کد بانک با این منبع مطابقت ندارد', 403, 'SMS_BANK_MISMATCH')
  return { source, owner, config }
}
