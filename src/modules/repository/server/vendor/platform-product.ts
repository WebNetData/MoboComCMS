import type { Prisma } from '@prisma/client'
import { PLATFORM_PRODUCT_SLUG } from '@/modules/repository/domain/platform-plan'
import { RepoError } from '@/modules/repository/domain/repository'

/** Shared private SKU provisioning for manual grants and paid commands; never publishes a package. */
export async function platformProduct(tx: Prisma.TransactionClient) {
  const product = await tx.repoProduct.upsert({
    where: { slug: PLATFORM_PRODUCT_SLUG },
    create: { slug: PLATFORM_PRODUCT_SLUG, kind: 'PLATFORM', name: 'موبوکام Core + Magazine', siteLimit: 1 },
    update: {},
  })
  if (product.kind !== 'PLATFORM') throw new RepoError('شناسهٔ بستهٔ پایه در اختیار محصول دیگری است', 409)
  return product
}
