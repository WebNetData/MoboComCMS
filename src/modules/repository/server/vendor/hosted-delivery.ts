import type { Prisma } from '@prisma/client'
import { resolveCurrentUser } from '@/modules/identity/server/access'
import { isPlatformMonths, PLATFORM_PRODUCT_SLUG } from '../../domain/platform-plan'
import { normalizeSiteHost, RepoError } from '../../domain/repository'
import type { HostedDeliveryView } from '../../domain/hosted-delivery'
import { commitVendorLicense, type VendorLicenseContext } from './license-command'

const buy = { operation: 'BUY', currency: 'IRT', priceMinor: { gt: 0n } } as const
export const hostedPurchaseProof = { where: buy, select: { userId: true }, take: 2 } satisfies Prisma.RepoLicenseInclude['platformPurchases']

type Facts = {
  userId: number | null
  siteLimit: number
  status: string
  subscriptionMonths: number | null
  entitlementUntil: Date | null
  hostedDeliveredAt: Date | null
  hostedDeliveredSite: string | null
  product: { slug: string; kind: string }
  platformPurchases: { userId: number }[]
  activations: { site: string; active: boolean; lastSeenAt: Date }[]
}

export function hostedDeliveryView(row: Facts, now = new Date()): HostedDeliveryView | null {
  if (row.product.slug !== PLATFORM_PRODUCT_SLUG || row.product.kind !== 'PLATFORM' || row.siteLimit !== 1 ||
      row.userId === null || !isPlatformMonths(row.subscriptionMonths) || !row.entitlementUntil ||
      row.platformPurchases.length !== 1 || row.platformPurchases[0].userId !== row.userId) return null
  const sites = row.activations.filter(activation => activation.active)
  const active = sites.length === 1 ? sites[0] : null
  const activeSite = active?.site ?? null
  const activeAt = active?.lastSeenAt.toISOString() ?? null
  const delivered = row.hostedDeliveredAt && row.hostedDeliveredSite
    ? { site: row.hostedDeliveredSite, at: row.hostedDeliveredAt.toISOString() } : null
  return { activeSite, activeAt, delivered, canConfirm: !!activeSite && row.status === 'ACTIVE' && row.entitlementUntil > now && delivered?.site !== activeSite }
}

const exactDate = (value: unknown): value is string => typeof value === 'string' && value.length === 24 && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value

export async function confirmHostedDelivery(id: number, reviewedSite: unknown, activeAt: unknown, reviewedAt: unknown, context: VendorLicenseContext) {
  if (!context) throw new RepoError('forbidden', 403)
  if (!Number.isInteger(id) || id < 1 || id > 2147483647 || typeof reviewedSite !== 'string' || normalizeSiteHost(reviewedSite) !== reviewedSite ||
      !exactDate(activeAt) || (reviewedAt !== null && !exactDate(reviewedAt)))
    throw new RepoError('دامنه و وضعیت فعلی تحویل را دوباره بررسی کنید', 422)

  return commitVendorLicense(context, async tx => {
    const now = new Date()
    const row = await tx.repoLicense.findUnique({
      where: { id },
      include: { product: { select: { slug: true, kind: true } }, platformPurchases: hostedPurchaseProof, activations: { where: { active: true }, select: { site: true, active: true, lastSeenAt: true }, take: 2 } },
    })
    const view = row && hostedDeliveryView(row, now)
    if (!row || !view || row.userId === null) throw new RepoError('خرید اشتراک میزبانی‌شده پیدا نشد', 404)
    if (!view.canConfirm || view.activeSite !== reviewedSite || view.activeAt !== activeAt || (view.delivered?.at ?? null) !== reviewedAt)
      throw new RepoError('وضعیت تحویل یا دامنهٔ فعال تغییر کرده است', 409)
    if (!await resolveCurrentUser(row.userId, undefined, tx)) throw new RepoError('حساب خریدار در دسترس نیست', 409)
    const { count } = await tx.repoLicense.updateMany({
      where: {
        id, userId: row.userId, status: 'ACTIVE', entitlementUntil: { gt: now }, hostedDeliveredAt: row.hostedDeliveredAt,
        activations: { some: { site: reviewedSite, active: true, lastSeenAt: new Date(activeAt) }, none: { site: { not: reviewedSite }, active: true } },
      },
      data: { hostedDeliveredAt: now, hostedDeliveredSite: reviewedSite },
    })
    if (count !== 1) throw new RepoError('وضعیت اشتراک هم‌زمان تغییر کرد', 409)
    return { site: reviewedSite, at: now.toISOString() }
  }, result => ({ action: 'platform.delivery', targetId: id, metadata: { ...result, previousDeliveryAt: reviewedAt } }))
}
