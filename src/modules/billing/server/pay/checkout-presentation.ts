import { isModuleEnabled } from '@/extensions/server/modules'
import { globalAuthenticationDenied } from '@/modules/identity/server/authentication-restrictions'
import { checkoutAccent, checkoutAccents, type PayCheckoutBrandSettings } from '@/modules/billing/domain/pay-checkout-presentation'
import { PayError } from '@/modules/billing/domain/pay'
import { merchantFor, payAudit, payTransaction, type PayActor } from './context'
import { paySettings } from './settings'

export function terminalCheckoutBrand(row: { checkoutAccent: string; checkoutLabel: string; checkoutBrandVersion: number }): PayCheckoutBrandSettings {
  return { accent: checkoutAccent(row.checkoutAccent), label: row.checkoutLabel, version: row.checkoutBrandVersion }
}

export function saveTerminalCheckoutBrand(actor: PayActor, input: Record<string, unknown>) {
  const { id, accent, version } = input
  const label = typeof input.label === 'string' ? input.label.trim() : null
  if (actor.machine) throw new PayError('نشست پذیرنده لازم است', 403)
  if (typeof id !== 'string' || id.length < 1 || id.length > 64 || typeof accent !== 'string' || !Object.hasOwn(checkoutAccents, accent) ||
      typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0 || label === null || label.length > 48 ||
      /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(label))
    throw new PayError('برچسب یا رنگ صفحه معتبر نیست', 422)
  return payTransaction(async tx => {
    const merchant = await merchantFor(actor, tx)
    const changed = await tx.payTerminal.updateMany({
      where: { id, merchantId: merchant.id, checkoutBrandVersion: version, archivedAt: null },
      data: { checkoutAccent: accent === 'DEFAULT' ? '' : accent, checkoutLabel: label, checkoutBrandVersion: { increment: 1 } },
    })
    if (changed.count !== 1) throw new PayError('پایانه در دسترس نیست یا تنظیمات آن تغییر کرده است', 409)
    await payAudit(tx, actor, 'terminal.checkout-brand.update', id, { accent, version: version + 1 })
    return { accent: checkoutAccent(accent), label, version: version + 1 }
  })
}

export async function recordCheckoutOpening(id: string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(id)) return
  await payTransaction(async tx => {
    if (!await isModuleEnabled('mobocom-pay', tx) || !(await paySettings.read(tx)).incomingEnabled) return
    const payment = await tx.payPayment.findFirst({
      where: { id, status: 'PENDING', expiresAt: { gt: new Date() }, terminal: { active: true, archivedAt: null },
        merchant: { status: 'ACTIVE', user: { status: 'ACTIVE' } }, checkoutVisit: { is: null } },
      select: { merchant: { select: { userId: true } } },
    })
    if (!payment || await globalAuthenticationDenied(payment.merchant.userId, new Date(), tx)) return
    await tx.payCheckoutVisit.createMany({ data: [{ paymentId: id }], skipDuplicates: true })
  })
}
