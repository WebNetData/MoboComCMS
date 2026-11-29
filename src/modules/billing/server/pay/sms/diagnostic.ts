import { createHash } from 'node:crypto'
import { PayError } from '@/modules/billing/domain/pay'
import { payTransaction, type PayActor } from '../context'
import { matchesFrozenSms } from '../bale/collection-context'
import { collectionSourceActor } from '../bale/collection-proof'
import { sourceOperator } from './admin'
import { decodeForwardedSms } from './forwarder'
import { authenticatePaySms, inspectPaySmsMessage } from './intake'

/** Dry run with real source authentication and parsing. No notices, jobs or payment writes. */
export function diagnosePayForwarder(actor: PayActor, value: Record<string, unknown>) {
  const { sourceId, payload } = value
  if (typeof sourceId !== 'string' || !/^[a-f0-9-]{36}$/.test(sourceId) || typeof payload !== 'string')
    throw new PayError('منبع و بدنهٔ پیام آزمایشی لازم است', 422)
  return payTransaction(async tx => {
    const full = await sourceOperator(actor, tx)
    const selected = await tx.paySmsSource.findUnique({ where: { id: sourceId }, select: { ownerUserId: true } })
    if (!selected || !full && selected.ownerUserId !== actor.id) throw new PayError('دسترسی به منبع پیامک مجاز نیست', 403)
    let stage = 'PAYLOAD'
    try {
      const input = decodeForwardedSms(sourceId, Buffer.from(payload))
      stage = 'SOURCE'
      const { source, template } = await authenticatePaySms(tx, input)
      const parsed = await inspectPaySmsMessage(tx, source, template, input.message)
      if (!parsed.ok) return { stage: parsed.code === 'ACCOUNT_MISMATCH' ? 'ACCOUNT' : 'TEMPLATE', code: parsed.code, amountRial: null }
      const amountRial = parsed.notice.amountRial
      if (parsed.notice.direction !== 'CREDIT') return { stage: 'TEMPLATE', code: 'DEBIT', amountRial }
      const eventId = createHash('sha256').update(sourceId + ':' + input.messageId).digest('hex')
      if (await tx.payBaleNotice.findFirst({ where: { smsSourceId: sourceId, sourceEventId: eventId } }))
        return { stage: 'MATCH', code: 'ALREADY_RECEIVED', amountRial }
      const quote = await tx.payBaleCollection.findUnique({ where: { collectedRial: BigInt(amountRial) } })
      const result = (code: string) => ({ stage: 'MATCH', code, amountRial })
      if (!quote || quote.bankAccountId !== source.bankAccountId) return result('NO_EXACT_QUOTE')
      const invoiceState = await tx.invoice.findUniqueOrThrow({ where: { id: quote.invoiceId }, select: { status: true } })
      if (quote.status === 'PAID' || invoiceState.status === 'PAID') return result('ALREADY_PAID')
      if (!matchesFrozenSms(quote, source)) return result('SOURCE_CHANGED')
      const now = new Date()
      if (!quote.acceptedAt || now < quote.acceptedAt || now < quote.validFrom || quote.expiresAt < now ||
          invoiceState.status !== 'UNPAID' || !['PENDING','UNDER_REVIEW'].includes(quote.status)) return result('QUOTE_UNAVAILABLE')
      stage = 'MATCH'
      const { invoice } = await collectionSourceActor(tx, quote, {
        sourceType: 'SMS', smsSourceId: sourceId, status: 'ORIGINAL_TRANSFER', direction: 'CREDIT',
        amountMinor: BigInt(amountRial), bankAccountId: source.bankAccountId,
        instanceId: createHash('sha256').update(`${source.id}:${source.version}`).digest('hex'),
        code: 'SMS_FORWARDER_CREDIT', sourceSentAt: now,
      })
      if (invoice.payCollection && !quote.receiptId) return result('RECEIPT_REQUIRED')
      return result('EXACT_CANDIDATE')
    } catch (error) {
      if (!(error instanceof PayError)) throw error
      return { stage, code: error.code, message: error.message, amountRial: null }
    }
  })
}
