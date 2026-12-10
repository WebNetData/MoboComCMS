import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { RepoError } from '@/modules/repository/domain/repository'
import { parsePlatformCommand, type PlatformCommand, type PlatformReceipt } from '@/modules/repository/domain/platform-commerce'
import { platformPeriodEnd } from '@/modules/repository/domain/platform-plan'
import { moveWallet } from '@/modules/wallet/server/wallet'
import { minorToDecimal } from '@/shared/money'
import { auditAdminStrict } from '@/platform/audit/server'
import { issueLicense } from '../vendor/issue-license'
import { platformProduct } from '../vendor/platform-product'
import { platformUser, serializePlatformReceipt } from './views'
import { platformCustomerQuote, platformSaleAllows, readPlatformPricing } from './settings'

/** Only this whole database transaction can retry; no external effects occur inside. */
export async function purchasePlatformSubscription(input: unknown, context: { req: NextRequest }): Promise<PlatformReceipt> {
  if (!context?.req) throw new RepoError('forbidden', 403)
  let command: PlatformCommand
  try { command = parsePlatformCommand(input) } catch { throw new RepoError('درخواست خرید نامعتبر است', 422) }
  const hash = createHash('sha256').update(JSON.stringify([command.operation, command.months, command.quoteHash, command.licenseId ?? null, command.expectedUntil ?? null])).digest('hex')
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(async tx => {
        const user = await platformUser(context.req, tx)
        if (context.req.headers.get('x-platform-account') !== String(user.id)) throw new RepoError('حساب فعال تغییر کرده است؛ صفحه را دوباره بارگیری کنید', 409)
        const prior = await tx.repoPlatformPurchase.findUnique({ where: { userId_requestId: { userId: user.id, requestId: command.requestId } } })
        if (prior) {
          if (prior.requestHash !== hash) throw new RepoError('شناسهٔ درخواست قبلاً با شرایط دیگری استفاده شده است', 409)
          return serializePlatformReceipt(prior, true)
        }
        const config = await readPlatformPricing(tx)
        const vendor = await tx.setting.findUnique({ where: { key: 'repository.vendor.v1' } })
        let enabled = false
        try { enabled = Boolean(vendor && JSON.parse(vendor.value)?.enabled === true) } catch { /* fail closed */ }
        if (!enabled || !platformSaleAllows(config, user.id)) throw new RepoError('فروش اشتراک پایه فعال نیست', 409)
        if (platformCustomerQuote(config) !== command.quoteHash) throw new RepoError('شرایط فروش تغییر کرده است؛ پیش از خرید دوباره بررسی کنید', 409)
        const product = await platformProduct(tx)
        if (!product || product.kind !== 'PLATFORM' || product.currency !== 'IRT' || product.siteLimit !== 1) throw new RepoError('اشتراک پایه در دسترس نیست', 409)
        const price = BigInt(command.months === 1 ? config.pricing.monthlyMinor : config.pricing.yearlyMinor)
        const idempotencyKey = `repo:platform:${user.id}:${command.requestId}`
        if (await tx.walletTx.findUnique({ where: { idempotencyKey } })) throw new RepoError('پرداخت قبلی نیاز به بررسی دارد؛ مبلغ دوباره کسر نمی‌شود', 409)
        const now = new Date()
        let licenseId: number
        let entitlementUntil: Date
        if (command.operation === 'BUY') {
          if (await tx.repoLicense.findFirst({ where: { userId: user.id, productId: product.id, status: 'ACTIVE' } })) throw new RepoError('اشتراک دارید؛ از تمدید همان اشتراک استفاده کنید', 409)
          const issued = await issueLicense({ productId: product.id, userId: user.id, email: user.email, source: 'PURCHASE', paidMinor: price, note: `platform:${command.requestId}`, paidAt: now, subscriptionMonths: command.months, paidPlatform: true }, tx)
          licenseId = issued.license.id
          if (!issued.license.entitlementUntil) throw new RepoError('شرایط اشتراک ایجاد نشد', 500)
          entitlementUntil = issued.license.entitlementUntil
          await tx.repoProduct.update({ where: { id: product.id }, data: { sold: { increment: 1 } } })
        } else {
          const current = await tx.repoLicense.findUnique({ where: { id: command.licenseId } })
          if (!current || current.userId !== user.id || current.productId !== product.id || current.status !== 'ACTIVE' || current.subscriptionMonths !== command.months || !current.entitlementUntil || current.currency !== 'IRT' || current.siteLimit !== 1 || current.entitlementUntil.toISOString() !== command.expectedUntil)
            throw new RepoError('شرایط اشتراک تغییر کرده است؛ صفحه را دوباره بارگیری کنید', 409)
          const activeCount = await tx.repoLicense.count({ where: { userId: user.id, productId: product.id, status: 'ACTIVE' } })
          if (activeCount !== 1) throw new RepoError('اشتراک‌های هم‌پوشان نیاز به بررسی دارند', 409)
          entitlementUntil = platformPeriodEnd(current.entitlementUntil > now ? current.entitlementUntil : now, command.months)
          const updatesUntil = current.updatesUntil && current.updatesUntil > entitlementUntil ? current.updatesUntil : entitlementUntil
          const changed = await tx.repoLicense.updateMany({ where: { id: current.id, userId: user.id, status: 'ACTIVE', subscriptionMonths: command.months, entitlementUntil: current.entitlementUntil }, data: { entitlementUntil, updatesUntil } })
          if (changed.count !== 1) throw new RepoError('اشتراک هم‌زمان تغییر کرده است', 409)
          licenseId = current.id
        }
        const paid = await moveWallet({ userId: user.id, amount: minorToDecimal(-price, 'IRT'), currency: 'IRT', type: 'PURCHASE', description: 'خرید یا تمدید اشتراک پایه موبوکام', idempotencyKey }, tx)
        if (!paid.ok) throw new RepoError(/insufficient/i.test(paid.message || '') ? 'موجودی کیف پول کافی نیست' : 'پرداخت انجام نشد', /insufficient/i.test(paid.message || '') ? 402 : 502)
        const proof = paid.txId ? await tx.walletTx.findUnique({ where: { id: paid.txId } }) : null
        if (!proof || proof.userId !== user.id || proof.currency !== 'IRR' || proof.amountMinor !== -price * 10n || proof.type !== 'PURCHASE' || proof.status !== 'DONE' || proof.idempotencyKey !== idempotencyKey) throw new RepoError('پرداخت قابل تأیید نیست', 409)
        const receipt = await tx.repoPlatformPurchase.create({ data: { userId: user.id, requestId: command.requestId, operation: command.operation, months: command.months, priceMinor: price, currency: 'IRT', quoteHash: command.quoteHash, requestHash: hash, expectedUntil: command.operation === 'RENEW' ? new Date(command.expectedUntil!) : null, entitlementUntil, walletTxId: proof.id, licenseId, createdAt: now } })
        await auditAdminStrict({ req: context.req, actor: user, action: `repository.platform.${command.operation === 'BUY' ? 'purchase' : 'renew'}`, targetType: 'RepoLicense', targetId: licenseId, metadata: { requestId: command.requestId, months: command.months, priceMinor: price.toString(), currency: 'IRT', walletTxId: proof.id, entitlementUntil: entitlementUntil.toISOString() } }, tx)
        return serializePlatformReceipt(receipt)
      }, { isolationLevel: 'Serializable', maxWait: 10000, timeout: 15000 })
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : null
      if (attempt >= 3 || (code !== 'P2034' && code !== 'P2002')) throw error
    }
  }
}
