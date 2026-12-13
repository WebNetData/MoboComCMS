import { createHash } from 'node:crypto'
import { PayError } from '@/modules/billing/domain/pay'
import { invalidSmsCodePoints, type SmsTemplateConfig } from '@/modules/billing/domain/pay-sms-template'
import { canonicalForwardedSmsIdentity } from '@/modules/billing/domain/pay-sms-source'
import { paySmsDiagnosticStepIds, type PaySmsDiagnosticResult, type PaySmsDiagnosticStep, type PaySmsDiagnosticStepId } from '@/modules/billing/domain/pay-sms-diagnostic'
import type { Prisma } from '@prisma/client'
import { payTransaction, type PayActor } from '../context'
import { matchesFrozenSms } from '../bale/collection-context'
import { collectionSourceActor } from '../bale/collection-proof'
import { smsPaymentWindow } from '../bale/collection-eligibility'
import { sourceOperator } from './admin'
import { decodeForwardedSms } from './forwarder'
import { compareRejectedSms } from './receipt-comparison'
import { authenticatePaySms, inspectPaySmsMessage, type SmsInput } from './intake'

const hash = (value: string) => createHash('sha256').update(value).digest('hex')

async function savedForwarderNotice(tx: Prisma.TransactionClient, input: SmsInput, template: SmsTemplateConfig) {
  const { id: smsSourceId, messageId, message, payloadHash } = input
  const sourceEventId = hash(smsSourceId + ':' + messageId)
  const exact = await tx.payBaleNotice.findFirst({ where: { smsSourceId, sourceEventId } })
  if (exact) {
    if (exact.payloadHash !== payloadHash) throw new PayError('شناسهٔ پیام تکراری با محتوای متفاوت است', 409)
    return exact
  }
  const canonical = canonicalForwardedSmsIdentity(smsSourceId, template.bankCode, message, template)
  if (canonical === null) return null
  const digest = hash(canonical)
  const canonicalEventId = hash(smsSourceId + ':forwarder:' + digest)
  if (canonicalEventId === sourceEventId) return null
  const saved = await tx.payBaleNotice.findFirst({ where: { smsSourceId, sourceEventId: canonicalEventId } })
  if (saved && saved.payloadHash !== digest) throw new PayError('شناسهٔ پیام تکراری با محتوای متفاوت است', 409)
  return saved
}

/** Dry run with real source authentication and parsing. No notices, jobs or payment writes. */
export function diagnosePayForwarder(actor: PayActor, value: Record<string, unknown>): Promise<PaySmsDiagnosticResult> {
  const { sourceId, payload, noticeId, mode } = value
  // Legacy clients omit mode. A requested comparison must never become an
  // invoice simulation if the notice ID is absent in transit.
  if (mode !== undefined && mode !== 'COMPARE' && mode !== 'SIMULATE')
    throw new PayError('نوع آزمون پیامک معتبر نیست', 422)
  if (mode === 'COMPARE' && noticeId === undefined)
    throw new PayError('برای مقایسه، شناسهٔ پیام ردشده لازم است', 422)
  if (mode === 'SIMULATE' && noticeId !== undefined)
    throw new PayError('برای بررسی پیام ردشده، مقایسهٔ متن را انتخاب کنید', 422)
  if (noticeId !== undefined && (typeof noticeId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(noticeId)))
    throw new PayError('شناسهٔ پیام ردشده معتبر نیست', 422)
  if (typeof sourceId !== 'string' || !/^[a-f0-9-]{36}$/.test(sourceId) || typeof payload !== 'string')
    throw new PayError('منبع و بدنهٔ پیام آزمایشی لازم است', 422)
  return payTransaction(async tx => {
    const full = await sourceOperator(actor, tx)
    const selected = await tx.paySmsSource.findUnique({ where: { id: sourceId }, select: { ownerUserId: true } })
    if (!selected || !full && selected.ownerUserId !== actor.id) throw new PayError('دسترسی به منبع پیامک مجاز نیست', 403)
    const checks: Partial<Record<PaySmsDiagnosticStepId, Omit<PaySmsDiagnosticStep, 'id'>>> = {}
    let paymentId: string | undefined
    const outcome = (stage: PaySmsDiagnosticResult['stage'], code: string, amountRial: string | null, message?: string): PaySmsDiagnosticResult => ({
      stage, code, amountRial,
      ...(message && { message }),
      steps: paySmsDiagnosticStepIds.map(id => ({ id, ...(checks[id] ?? { status: 'NOT_RUN' }) })),
      ...(paymentId && { paymentId }),
    })
    let stage: PaySmsDiagnosticResult['stage'] = 'PAYLOAD'
    let checking: PaySmsDiagnosticStepId = 'PAYLOAD'
    try {
      const input = decodeForwardedSms(sourceId, Buffer.from(payload))
      checks.PAYLOAD = { status: 'PASS' }
      stage = 'SOURCE'
      checking = 'SOURCE'
      const { source, template } = await authenticatePaySms(tx, input)
      checks.SOURCE = { status: 'PASS' }
      if (noticeId) {
        // Never substitute a simulated payment for a requested receipt comparison.
        // Full admins can compare across a key rotation on the same account.
        const rejected = await tx.payBaleNotice.findFirst({
          where: {
            id: noticeId.toLowerCase(), smsSourceId: source.id, bankAccountId: source.bankAccountId,
            bankCode: source.bankCode, sourceType: 'SMS', status: 'REJECTED',
            code: { startsWith: 'SMS_FORWARDER_' },
            ...(!full && { instanceId: hash(source.id + ':' + source.version) }),
          },
          select: { payloadHash: true },
        })
        const code = rejected ? compareRejectedSms(source.id, source.bankCode, input.message, rejected.payloadHash) : 'WIRE_UNAVAILABLE'
        return outcome('TEMPLATE', code, null)
      }
      const parsed = await inspectPaySmsMessage(tx, source, template, input.message)
      if (!parsed.ok) {
        if (parsed.code === 'ACCOUNT_MISMATCH') {
          checks.AMOUNT = { status: 'UNKNOWN' }
          checks.ACCOUNT = { status: 'FAIL' }
          return outcome('ACCOUNT', parsed.code, null)
        }
        checks.AMOUNT = { status: 'FAIL' }
        const codes = parsed.code === 'INVALID_MESSAGE' ? invalidSmsCodePoints(input.message) : []
        return outcome('TEMPLATE', parsed.code, null, codes.length
          ? `متن ارسالی دارای نویسهٔ کنترلی یا جهت‌دهی نامعتبر است: ${codes.join('، ')}. `
          : undefined)
      }
      const amountRial = parsed.notice.amountRial
      checks.AMOUNT = { status: 'PASS' }
      checks.ACCOUNT = { status: 'PASS', basis: parsed.notice.accountNumber ? 'EXPLICIT_ACCOUNT' : 'SOURCE_BOUND_ACCOUNT' }
      if (parsed.notice.direction !== 'CREDIT') return outcome('TEMPLATE', 'DEBIT', amountRial)
      stage = 'MATCH'
      checking = 'MATCH'
      const saved = await savedForwarderNotice(tx, input, template)
      const quote = await tx.payBaleCollection.findUnique({ where: { collectedRial: BigInt(amountRial) } })
      const result = (code: string) => outcome('MATCH', code, amountRial)
      if (!quote || quote.bankAccountId !== source.bankAccountId) {
        checks.MATCH = { status: 'FAIL' }
        return result('NO_EXACT_QUOTE')
      }
      checks.MATCH = { status: 'PASS' }
      const invoiceState = await tx.invoice.findUniqueOrThrow({
        where: { id: quote.invoiceId },
        select: { status: true, payCollection: { select: { id: true } } },
      })
      paymentId = invoiceState.payCollection?.id
      if (quote.status === 'PAID' || invoiceState.status === 'PAID') return result('ALREADY_PAID')
      if (quote.status === 'REVIEW') return result(quote.reviewReason || 'REVIEW_REQUIRED')
      if (!matchesFrozenSms(quote, source)) {
        checks.AUTHORITY = { status: 'FAIL' }
        return result('SOURCE_CHANGED')
      }
      if (saved && (saved.status !== 'ORIGINAL_TRANSFER' || saved.direction !== 'CREDIT')) {
        checks.AUTHORITY = { status: 'FAIL' }
        return result(saved.code)
      }
      const now = new Date()
      const basis = saved ? 'FIRST_RECEIPT' : 'SIMULATED_NOW'
      const windowIssue = smsPaymentWindow(quote, saved ?? { sourceSentAt: now, receivedAt: now })
      if (windowIssue) {
        checks.TIME = { status: 'FAIL', basis }
        return result(windowIssue)
      }
      checks.TIME = { status: 'PASS', basis }
      if (invoiceState.status !== 'UNPAID' || !['PENDING','UNDER_REVIEW'].includes(quote.status)) {
        checks.AUTHORITY = { status: 'FAIL' }
        return result('QUOTE_UNAVAILABLE')
      }
      stage = 'MATCH'
      checking = 'AUTHORITY'
      await collectionSourceActor(tx, quote, saved || {
        sourceType: 'SMS', smsSourceId: sourceId, status: 'ORIGINAL_TRANSFER', direction: 'CREDIT',
        amountMinor: BigInt(amountRial), bankAccountId: source.bankAccountId,
        instanceId: hash(`${source.id}:${source.version}`),
        code: 'SMS_FORWARDER_CREDIT', sourceSentAt: now,
      })
      checks.AUTHORITY = { status: 'PASS' }
      return result(saved ? 'ALREADY_RECEIVED' : 'EXACT_CANDIDATE')
    } catch (error) {
      if (!(error instanceof PayError)) throw error
      checks[checking] = { status: 'FAIL' }
      return outcome(stage, error.code, null, error.message)
    }
  })
}
