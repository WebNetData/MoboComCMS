import type { Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import { rial } from '@/modules/billing/domain/pay-policy'
import { payFeeSnapshot, overpaymentAmounts, walletResolutionModes, type WalletResolutionMode } from '@/modules/billing/domain/pay-wallet-resolution'
import { botWalletUrl } from '@/modules/billing/domain/pay-bot-wallet'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { fingerprint } from '../payments'
import { payContext, type PayActor } from '../context'
import { assertOwnPayReceiptReview } from '../receipt-review-access'
import { approvalReference } from '../receipt-reference'

export function resolutionInput(input: Record<string, unknown>) {
  if (!Number.isSafeInteger(input.receiptId) || Number(input.receiptId) < 1 || typeof input.receivedRial !== 'string'
    || typeof input.note !== 'string' || typeof input.trackingCode !== 'string') throw new PayError('اطلاعات بررسی کم‌واریزی معتبر نیست', 422)
  if (input.resolutionMode === 'FULL_WALLET' && Object.keys(input).some(key =>
    !['receiptId', 'receivedRial', 'note', 'trackingCode', 'resolutionMode', 'confirmed', 'previewHash', 'acceptCurrentFeePolicy'].includes(key)))
    throw new PayError('مشخصات مشتری و محاسبهٔ کارمزد فقط از سفارش خوانده می‌شوند.', 422)
  const note = input.note.trim()
  if (note.length < 10 || note.length > 300 || /[\u0000-\u001f<>]/.test(note)) throw new PayError('توضیح بررسی باید بین ۱۰ تا ۳۰۰ نویسه باشد', 422)
  const resolutionMode = input.resolutionMode ?? 'UNDERPAID_WALLET'
  if (!walletResolutionModes.includes(resolutionMode as WalletResolutionMode)) throw new PayError('نوع تصمیم معتبر نیست', 422)
  return { resolutionMode: resolutionMode as WalletResolutionMode, receiptId: Number(input.receiptId), receivedRial: rial(input.receivedRial).toString(), trackingCode: input.trackingCode.trim(), note }
}

export async function prepareResolution(tx: Prisma.TransactionClient, actor: PayActor, input: ReturnType<typeof resolutionInput>) {
  if (actor.machine) throw new PayError('بررسی کم‌واریزی به نشست مدیر نیاز دارد', 403)
  const { settings } = await payContext(actor, tx, 'mobocom-pay.manage')
  const receipt = await tx.paymentReceipt.findUnique({ where: { id: input.receiptId }, include: { autoCollection: true, invoice: { include: {
    gateway: true, payCollection: { include: { merchant: true, terminal: true, botDelivery: { include: { integration: true } } } },
  } } } })
  const row = receipt?.invoice.payCollection, bot = row?.botDelivery, integration = bot?.integration
  const full = input.resolutionMode === 'FULL_WALLET'
  if (!receipt || !row || !bot || !integration || bot.deliveryAction !== 'ORDER'
    || !(['purchase','renewal'].includes(bot.orderType) || full && bot.orderType === 'balance_increase'))
    throw new PayError('این رسید به سفارش سازگار ربات متصل نیست.', 409)
  if (row.merchant.userId === actor.id || receipt.invoice.userId === actor.id) await assertOwnPayReceiptReview(tx, actor.req, actor.id)
  if (row.status === 'PAID' || receipt.invoice.status === 'PAID')
    throw new PayError('فاکتور قبلاً تأیید شده است. شارژ دیگری انجام نشد.', 409, 'ALREADY_PAID')
  if (receipt.status !== 'PENDING' || row.status !== 'PENDING' || row.walletOnlyResolved || row.creditCurrency !== 'IRR' || !row.payerVerifiedAt
    || receipt.invoice.status !== 'UNPAID' || receipt.invoice.kind !== 'PAY_COLLECTION' || bot.status !== 'WAITING'
    || !['CARD_TRANSFER','MOBOCOM_PAY','MANUAL'].includes(receipt.invoice.gateway?.provider || '')) throw new PayError('وضعیت این رسید برای تبدیل کم‌واریزی مناسب نیست', 409)
  if (!integration.active || integration.walletProfile === 'NONE' || integration.walletReadyVersion !== integration.version || !row.terminal.active || row.merchant.status !== 'ACTIVE')
    throw new PayError('پل کیف پول همین ربات باید نصب، بررسی و فعال شود.', 409, 'BOT_WALLET_CAPABILITY_REQUIRED')
  const bankAccountId = receipt.bankAccountId
  if (!bankAccountId || receipt.autoCollection && receipt.autoCollection.bankAccountId !== bankAccountId || !receipt.autoCollection && row.bankAccountId !== bankAccountId)
    throw new PayError('حساب مقصد رسید با این درخواست مطابقت ندارد', 409)
  const actual = BigInt(input.receivedRial)
  if (input.resolutionMode === 'UNDERPAID_WALLET' && actual >= row.amountMinor) throw new PayError('این تصمیم فقط برای واریز کمتر از اصل مبلغ سفارش است.', 422)
  const v2 = ['MIRZA_WALLET_V2','CIRO_WALLET_V2'].includes(integration.walletProfile)
  const useV1 = input.resolutionMode === 'UNDERPAID_WALLET' || (full && !v2 && actual < row.amountMinor)
  if (!useV1 && !v2) throw new PayError('رسیدگی به اضافه‌واریزی به پل کیف پول نسخهٔ ۲ نیاز دارد.', 409, 'BOT_WALLET_V2_REQUIRED')
  const trackingCode = await approvalReference(tx, receipt, input.trackingCode)
  let contact: { telegramId?: unknown }
  try { contact = JSON.parse(decryptPanelCredential(bot.customerContactCiphertext)) } catch { throw new PayError('شناسهٔ ذخیره‌شدهٔ مشتری ربات قابل بررسی نیست', 409) }
  const userId = contact.telegramId
  if (typeof userId !== 'string' || !/^[1-9][0-9]{0,15}$/.test(userId) || BigInt(userId) > BigInt(Number.MAX_SAFE_INTEGER)
    || fingerprint({ userId, type: bot.orderType }) !== bot.customerRefHash) throw new PayError('اتصال مشتری ربات به سفارش معتبر نیست', 409)
  const feePolicyJson = row.feePolicyJson || payFeeSnapshot(settings, row.merchant)
  const feePolicyOrigin = row.feePolicyJson ? 'PAYMENT' : 'CURRENT_REVIEW'
  const quotes = await tx.payBaleCollection.findMany({ where: { invoiceId: row.invoiceId! }, orderBy: { createdAt: 'desc' } })
  const quote = receipt.autoCollection
  if (quotes.some(item => item.status === 'PAID')) throw new PayError('واریز قبلاً تأیید شده است. شارژ دیگری انجام نشد.', 409)
  if (input.resolutionMode !== 'UNDERPAID_WALLET' && quotes.length && (!quote || !quote.acceptedAt)) throw new PayError('درخواست بانکی و کارمزد پذیرفته‌شدهٔ آن باید مشخص باشد.', 409)
  const adjustment = input.resolutionMode === 'UNDERPAID_WALLET' ? 0n : quote?.adjustmentRial ?? 0n
  const amounts = overpaymentAmounts(input.receivedRial, feePolicyJson, input.resolutionMode, row, adjustment)
  const { resolutionMode: _mode, ...legacyInput } = input
  const previewHash = fingerprint({ customer: bot.customerRefHash, orderId: row.externalId, actor: actor.id, ...(input.resolutionMode === 'UNDERPAID_WALLET' ? legacyInput : input), trackingCode, paymentId: row.id, invoiceId: row.invoiceId,
    amount: row.amountMinor.toString(), total: row.totalMinor.toString(), receiptAmount: receipt.amountMinor.toString(), bankAccountId,
    integrationId: integration.id, integrationVersion: integration.version, profile: integration.walletProfile,
    callbackUrl: integration.callbackUrl, callbackToken: fingerprint(integration.callbackTokenCiphertext), botVersion: bot.version, feePolicyJson, adjustment: adjustment.toString(), quoteId: quote?.id })
  const preview = { previewHash, resolutionMode: input.resolutionMode, serviceAmountRial: amounts.serviceAmountRial.toString(), collectionAdjustmentRial: amounts.collectionAdjustmentRial.toString(), receivedRial: amounts.receivedRial.toString(), customerCreditRial: amounts.customerCreditRial.toString(), feeRial: amounts.feeRial.toString(),
    merchantCreditRial: amounts.merchantCreditRial.toString(), roundingRial: amounts.roundingRial.toString(), feePolicyOrigin, originalAmountRial: row.amountMinor.toString(), walletProfile: integration.walletProfile }
  return { receipt, row, bot, integration, useV1, bankAccountId, userId, feePolicyJson, feePolicyOrigin, amounts, trackingCode, preview,
    callbackUrl: botWalletUrl(integration.callbackUrl) }
}
