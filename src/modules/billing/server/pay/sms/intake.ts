import { createHash, randomUUID } from 'node:crypto'
import type { BankAccount, Prisma } from '@prisma/client'
import type { SmsTemplateConfig } from '@/modules/billing/domain/pay-sms-template'
import { uniqueSmsJson } from '@/modules/billing/domain/pay-sms-json'
import { PayError } from '@/modules/billing/domain/pay'
import { canonicalSmsBankText, invalidSmsCodePoints, parseSmsTemplate } from '@/modules/billing/domain/pay-sms-template'
import { matchesSmsAccount } from './account'
import { canonicalForwardedSmsIdentity, type SmsSourceFormat } from '@/modules/billing/domain/pay-sms-source'
import { auditSystemStrict } from '@/platform/audit/server'
import { authenticateSmsSource } from './authority'
import { matchBaleNotice } from '../bale/collection-match'
import { payTransaction } from '../context'
import { queueTransferMatch } from '../bale/match-job'

const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
export async function receiveSmsNotice(id: string, bearer: string, raw: Buffer) {
  if (!/^[a-f0-9-]{36}$/.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(bearer)) throw new PayError('کلید منبع معتبر نیست', 401)
  if (!raw.length || raw.length > 24000) throw new PayError('حجم پیام معتبر نیست', 413)
  if (!raw.equals(Buffer.from(raw.toString('utf8')))) throw new PayError('کدگذاری پیام معتبر نیست', 422)
  const body = uniqueSmsJson(raw.toString('utf8'))
  if (Object.keys(body).length !== 4 || !['message_id', 'sender', 'message', 'received_at'].every(key => Object.hasOwn(body, key)) || typeof body.message_id !== 'string' || !body.message_id.length || body.message_id.length > 120 || /[\x00-\x1f\x7f-\x9f]/.test(body.message_id) || typeof body.sender !== 'string' || !body.sender.trim() || body.sender.length > 80 || typeof body.message !== 'string' || !body.message.length || body.message.length > 4096 || typeof body.received_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(body.received_at) || !Number.isFinite(Date.parse(body.received_at))) throw new PayError('ساختار پیام معتبر نیست', 422)
  const messageId = body.message_id, sender = body.sender, message = body.message, sentAt = new Date(body.received_at), payloadHash = hash(raw)
  return receiveAuthenticatedSms({ id, bearer, mode: 'EXTENDED_V1', messageId, sender, message, sentAt, payloadHash })
}

export type SmsInput = { id: string; bearer: string; mode: SmsSourceFormat; messageId: string; sender?: string; message: string; sentAt?: Date; payloadHash: string; bankCode?: string }

export async function authenticatePaySms(tx: Prisma.TransactionClient, input: SmsInput) {
  const { id, bearer, mode } = input
  const { source, owner, config } = await authenticateSmsSource(tx, id, bearer)
  if (config.format !== mode) throw new PayError('قالب ارسال منبع با این مسیر مطابقت ندارد', 422, 'SMS_FORMAT_MISMATCH')
  const template = config.template
  if (template.bankCode !== source.bankCode || mode === 'FORWARDER_V1' && input.bankCode !== source.bankCode) throw new PayError('کد بانک با این منبع مطابقت ندارد', 403, 'SMS_BANK_MISMATCH')
  return { source, owner, template }
}

export async function inspectPaySmsMessage(tx: Prisma.TransactionClient, source: { bankCode: string; bankAccountId: number; bankAccount: BankAccount }, template: SmsTemplateConfig, message: string) {
  let parsed = parseSmsTemplate(template, message)
  if (parsed.ok && (source.bankAccount.collectionUse === 'GENERAL' || parsed.notice.accountNumber)) {
    const account = parsed.notice.accountNumber
    const other = account ? await tx.paySmsSource.findMany({
      where: { bankCode: source.bankCode, bankAccountId: { not: source.bankAccountId }, active: true, verified: true },
      select: { bankAccount: { select: { accountNumber: true, active: true } } },
    }) : []
    if (!account || !matchesSmsAccount(source.bankAccount.accountNumber, account) || other.some(row => row.bankAccount.active && matchesSmsAccount(row.bankAccount.accountNumber, account))) {
      parsed = { ok: false, code: 'ACCOUNT_MISMATCH' }
    }
  }
  return parsed
}
/** Both wire formats share the same source authority, durable notice and financial matcher. */
export async function receiveAuthenticatedSms(input: SmsInput) {
  const { id, messageId, message, payloadHash, mode } = input
  const received = await payTransaction(async tx => {
    const { source, owner, template } = await authenticatePaySms(tx, input)
    const instanceId = hash(`${source.id}:${source.version}`), sourceEventId = hash(`${source.id}:${messageId}`)
    // Attribute retries only to the authenticated incoming version. The original
    // may belong to another version/source. Never copy its identity or refresh it.
    const recordRetry = () => auditSystemStrict({
      actor: owner, action: 'mobocom-pay.sms.duplicate', targetType: 'mobocom-pay', targetId: instanceId,
      metadata: { sourceId: id, format: mode },
    }, tx)
    const previous = await tx.payBaleNotice.findFirst({ where: { smsSourceId: source.id, sourceEventId } })
    if (previous) {
      if (previous.payloadHash !== payloadHash) throw new PayError('شناسهٔ پیام تکراری با محتوای متفاوت است', 409)
      await recordRetry()
      await queueTransferMatch(tx,previous)
      return { received: true as const, id: previous.id, status: previous.status, duplicate: true }
    }
    // Exact legacy identity wins, including old rejected notices. Safe presentation-only
    // variants may also find an accepted canonical Forwarder record before reparsing.
    const canonicalText = canonicalSmsBankText(message, template)
    const canonicalIdentity = mode === 'FORWARDER_V1' ? canonicalForwardedSmsIdentity(source.id, source.bankCode, message, template) : null
    const canonicalDigest = canonicalIdentity === null ? null : hash(canonicalIdentity)
    const canonicalMessageId = canonicalDigest ? 'forwarder:' + canonicalDigest : messageId
    const canonicalEventId = hash(`${source.id}:${canonicalMessageId}`)
    if (canonicalDigest && canonicalEventId !== sourceEventId) {
      const equivalent = await tx.payBaleNotice.findFirst({ where: { smsSourceId: source.id, sourceEventId: canonicalEventId } })
      if (equivalent) {
        if (equivalent.payloadHash !== canonicalDigest) throw new PayError('شناسهٔ پیام تکراری با محتوای متفاوت است', 409)
        await recordRetry()
        await queueTransferMatch(tx, equivalent)
        return { received: true as const, id: equivalent.id, status: equivalent.status, duplicate: true }
      }
    }
    const now = new Date(), sentAt = input.sentAt || now
    if (sentAt.getTime() > now.getTime() + 60000 || sentAt.getTime() < now.getTime() - 300000) throw new PayError('زمان دریافت گوشی معتبر نیست', 422)
    if (await tx.payBaleNotice.count({ where: { smsSourceId: source.id, receivedAt: { gte: new Date(now.getTime() - 86400000) } } }) >= 10000) throw new PayError('سقف روزانهٔ پیامک پر شده است', 429)
    if (mode === 'EXTENDED_V1' && input.sender?.trim().toLowerCase() !== template.sender.trim().toLowerCase()) throw new PayError('فرستندهٔ پیامک مطابقت ندارد', 403)
    const parsed = await inspectPaySmsMessage(tx, source, template, message)
    const deposit = parsed.ok && parsed.notice.direction === 'CREDIT'
    const paused = deposit && source.bankAccount.smsAutoVerify === false
    const credit = deposit && !paused
    const code = paused ? 'BANK_AUTOMATIC_OFF' : mode === 'FORWARDER_V1' ? 'SMS_FORWARDER_' + (credit ? 'CREDIT' : parsed.ok ? 'DEBIT' : parsed.code) : credit ? 'SMS_CREDIT' : parsed.ok ? 'SMS_DEBIT' : parsed.code
    const bankFingerprint = deposit && source.bankAccount.collectionUse === 'GENERAL'
      ? hash(`pay-account-sms:${source.bankAccountId}:${canonicalText}`) : null
    if (bankFingerprint) {
      const duplicate = await tx.payBaleNotice.findUnique({ where: { bankFingerprint } })
      if (duplicate) {
        await recordRetry()
        await queueTransferMatch(tx, duplicate)
        return { received: true as const, id: duplicate.id, status: duplicate.status, duplicate: true }
      }
    }
    // These IDs are internal deduplication identifiers, not bank-provided evidence.
    const canonicalAccepted = parsed.ok && canonicalDigest !== null
    const storedMessageId = canonicalAccepted ? canonicalMessageId : messageId
    const row = await tx.payBaleNotice.create({ data: { id: randomUUID(), instanceId, sourceAccountId: String(source.bankAccountId), sourceEventId: canonicalAccepted ? canonicalEventId : sourceEventId, messageId: (BigInt('0x' + hash(storedMessageId).slice(0, 15)) + 1n).toString(), bankPeerId: '1', bankAccountId: source.bankAccountId, payloadHash: canonicalAccepted ? canonicalDigest : payloadHash, bankFingerprint, status: credit ? 'ORIGINAL_TRANSFER' : parsed.ok ? 'IGNORED' : 'REJECTED', code, kind: credit ? 'CARD_TRANSFER' : 'UNKNOWN', direction: parsed.ok ? parsed.notice.direction : '', amountMinor: parsed.ok ? BigInt(parsed.notice.amountRial) : null, occurredFrom: null, occurredBefore: null, transferReference: '', sourceSentAt: sentAt, receivedAt: now, sourceType: 'SMS', bankCode: source.bankCode, smsSourceId: source.id } })
    await auditSystemStrict({ actor: owner, action: 'mobocom-pay.sms.received', targetType: 'mobocom-pay', targetId: row.id, metadata: { sourceId: id, status: row.status, code: row.code, format: mode, timeBasis: mode === 'FORWARDER_V1' ? 'SERVER_RECEIPT' : 'PHONE_RECEIPT', ...(!parsed.ok && parsed.code === 'INVALID_MESSAGE' ? { invalidCodePoints: invalidSmsCodePoints(message) } : {}) } }, tx)
    await queueTransferMatch(tx,row)
    return { received: true as const, id: row.id, status: row.status, duplicate: false }
  })
  try { return { ...received, ...await matchBaleNotice(received.id) } }
  catch (error) {
    if (mode === 'FORWARDER_V1' && error instanceof PayError && error.code === 'PAY_PURCHASE_TIME_REQUIRED') return { ...received, financialApproval: false, reviewRequired: true, code: error.code }
    throw error
  }
}
