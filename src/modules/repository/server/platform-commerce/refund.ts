import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { requirePerm } from '@/modules/identity/server/access'
import { globalAuthenticationDenied } from '@/modules/identity/server/authentication-restrictions'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { db } from '@/platform/database/prisma'
import { minorToDecimal } from '@/shared/money'
import { PLATFORM_PRODUCT_SLUG } from '../../domain/platform-plan'
import { platformRefundWalletKey, type PlatformRefundReview } from '../../domain/platform-refund'
import { RepoError } from '../../domain/repository'
import { assertVendorLicenseAuthority, commitVendorLicense, type VendorLicenseContext } from '../vendor/license-command'
import { projectPlatformPurchase, purchaseSelect } from './purchase-view'

function refundIds(receiptId: number, ticketId: number) {
  if ([receiptId, ticketId].some(id => !Number.isInteger(id) || id < 1 || id > 2147483647))
    throw new RepoError('شناسهٔ رسید و درخواست پشتیبانی معتبر نیست', 422)
}

async function assertFinance(context: VendorLicenseContext, tx: Prisma.TransactionClient) {
  const actor = await requirePerm(context.req, 'finance.manage', tx)
  if (!actor || actor.id !== context.actor.id) throw new RepoError('forbidden', 403)
}

async function readRefund(receiptId: number, ticketId: number, tx: Prisma.TransactionClient) {
  const receipt = await tx.repoPlatformPurchase.findUnique({
    where: { id: receiptId },
    select: {
      ...purchaseSelect,
      user: { select: { status: true, erasedAt: true } },
      license: {
        select: {
          ...purchaseSelect.license.select, userId: true, source: true, currency: true, siteLimit: true,
          subscriptionMonths: true, hostedDeliveredAt: true, hostedDeliveredSite: true, hostedRefundedAt: true, paidMinor: true,
          product: { select: { slug: true, kind: true } },
          _count: { select: { activations: true, platformPurchases: true } },
        },
      },
    },
  })
  if (!receipt) throw new RepoError('رسید و درخواست پشتیبانی منطبق پیدا نشد', 404)
  const ticket = await tx.ticket.findFirst({
    where: {
      id: ticketId, userId: receipt.userId,
      messages: { some: { userId: receipt.userId, fromAdmin: false, internal: false } },
    },
    select: { updatedAt: true, status: true },
  })
  if (!ticket) throw new RepoError('رسید و درخواست پشتیبانی منطبق پیدا نشد', 404)
  const row = projectPlatformPurchase(receipt)
  const license = receipt.license
  const refund = await tx.walletTx.findUnique({ where: { idempotencyKey: platformRefundWalletKey(row.licenseId) } })
  const hasExactCredit = refund && refund.userId === row.userId && refund.type === 'REFUND' && refund.status === 'DONE' &&
    refund.currency === 'IRR' && refund.amountMinor === receipt.priceMinor * 10n
  const matchesPurchase = row.proof === 'MATCH' && row.operation === 'BUY' && license.userId === row.userId &&
    license.product.slug === PLATFORM_PRODUCT_SLUG && license.product.kind === 'PLATFORM' && license.source === 'PURCHASE' &&
    license.siteLimit === 1 && license.currency === 'IRT' && license.subscriptionMonths === row.months && license.paidMinor === receipt.priceMinor &&
    license._count.platformPurchases === 1 && row.currentLicense.entitlementUntil === row.entitlementUntil
  const eligible = matchesPurchase && !refund && !license.hostedRefundedAt && (ticket.status === 'OPEN' || ticket.status === 'PENDING') &&
    license.status === 'ACTIVE' && license.entitlementUntil && license.entitlementUntil > new Date() &&
    !license.hostedDeliveredAt && !license.hostedDeliveredSite && license._count.activations === 0 &&
    receipt.user.status === 'ACTIVE' && !receipt.user.erasedAt && !await globalAuthenticationDenied(row.userId, new Date(), tx)
  const state = matchesPurchase && hasExactCredit && license.status === 'REVOKED' && license.hostedRefundedAt ? 'REFUNDED' : eligible ? 'ELIGIBLE' : 'REVIEW_REQUIRED'
  const review = {
    receiptId, ticketId, state, licenseId: row.licenseId, userId: row.userId, amountToman: row.priceMinor,
    evidence: createHash('sha256').update(JSON.stringify([row, ticketId, ticket.updatedAt, ticket.status, state])).digest('hex'),
    refundWalletTxId: state === 'REFUNDED' ? refund!.id : null,
  } satisfies PlatformRefundReview
  return { review, receipt }
}

export function previewPlatformRefund(receiptId: number, ticketId: number, context: VendorLicenseContext) {
  return db.$transaction(async tx => {
    await assertVendorLicenseAuthority(context, tx)
    await assertFinance(context, tx)
    refundIds(receiptId, ticketId)
    return (await readRefund(receiptId, ticketId, tx)).review
  }, { isolationLevel: 'Serializable' })
}

export function refundUnusedPlatformPurchase(input: { receiptId: number; ticketId: number; evidence: unknown; confirmed: unknown }, context: VendorLicenseContext) {
  return commitVendorLicense(context, async tx => {
    await assertFinance(context, tx)
    refundIds(input.receiptId, input.ticketId)
    if (input.confirmed !== true || typeof input.evidence !== 'string' || !/^[a-f0-9]{64}$/.test(input.evidence))
      throw new RepoError('بازبینی و تأیید بازپرداخت لازم است', 422)
    const { review, receipt } = await readRefund(input.receiptId, input.ticketId, tx)
    if (review.state !== 'ELIGIBLE' || input.evidence !== review.evidence)
      throw new RepoError('شرایط بازپرداخت تغییر کرده است؛ دوباره بررسی کنید', 409)
    const claim = await tx.repoLicense.updateMany({
      where: {
        id: review.licenseId, userId: review.userId, status: 'ACTIVE', entitlementUntil: receipt.entitlementUntil,
        hostedDeliveredAt: null, hostedDeliveredSite: null, hostedRefundedAt: null, activations: { none: {} },
      },
      data: { status: 'REVOKED', hostedRefundedAt: new Date() },
    })
    if (claim.count !== 1) throw new RepoError('اشتراک هم‌زمان تغییر کرده است', 409)
    const idempotencyKey = platformRefundWalletKey(review.licenseId)
    const amountRial = receipt.priceMinor * 10n
    const credited = await moveWallet({ userId: review.userId, currency: 'IRR', amount: minorToDecimal(amountRial, 'IRR'),
      type: 'REFUND', description: `بازپرداخت اشتراک پایه (${review.receiptId})`, idempotencyKey }, tx)
    const proof = credited.ok && credited.txId ? await tx.walletTx.findUnique({ where: { id: credited.txId } }) : null
    if (!proof || proof.status !== 'DONE' || proof.type !== 'REFUND' || proof.idempotencyKey !== idempotencyKey ||
        proof.currency !== 'IRR' || proof.userId !== review.userId || proof.amountMinor !== amountRial)
      throw new RepoError('اعتبار کیف پول ثبت نشد', 409)
    return { receiptId: review.receiptId, ticketId: review.ticketId, licenseId: review.licenseId, walletTxId: proof.id, amountToman: review.amountToman }
  }, result => ({ action: 'platform.refund', targetId: result.licenseId, metadata: result }))
}
