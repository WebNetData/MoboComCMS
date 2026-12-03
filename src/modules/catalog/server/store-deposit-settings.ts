import type { Prisma, Product } from '@prisma/client'
import { storeDepositProductEligible, validStoreDepositBps } from '@/modules/store/domain/deposit-plan'

/** Only called by the authorized first-party catalog editor. */
export async function saveStoreDepositBps(tx: Prisma.TransactionClient, product: Product, input: unknown) {
  if (input === undefined) return product
  if (!validStoreDepositBps(input)) throw new Error('درصد بیعانه باید صفر (غیرفعال) یا بین ۱ تا ۹۹ باشد.')
  if (product.sellerId !== null) {
    if (input === 0 && product.storeDepositBps === 0) return product
    throw new Error('بیعانه فقط برای محصول خود فروشگاه در دسترس است.')
  }
  if (input !== 0) {
    const hasVariants = Boolean(await tx.productVariant.findFirst({ where: { productId: product.id, active: true }, select: { id: true } }))
    if (!storeDepositProductEligible({ ...product, hasVariants })) {
      throw new Error('بیعانه فقط برای محصول مجازی با تحویل دستی، قیمت ثابت، موجودی نامحدود و بدون تنوع یا پیش‌سفارش فعال می‌شود.')
    }
  }
  return input === product.storeDepositBps ? product : tx.product.update({
    where: { id: product.id }, data: { storeDepositBps: input },
  })
}
