import { isPlatformMonths, PLATFORM_PRODUCT_SLUG, platformPeriodEnd } from '@/modules/repository/domain/platform-plan'
import { RepoError } from '@/modules/repository/domain/repository'
import { resolveCurrentUser } from '@/modules/identity/server/access'
import { issueLicense } from './issue-license'
import { commitVendorLicense, type VendorLicenseContext } from './license-command'

export async function grantPlatformSubscription(input: { userId: number; months: unknown; note: unknown }, context: VendorLicenseContext) {
  if (!context) throw new RepoError('forbidden', 403)
  const { userId, months } = input
  const note = typeof input.note === 'string' ? input.note.trim() : ''
  if (!isPlatformMonths(months) || note.length < 3 || note.length > 300)
    throw new RepoError('دوره و دلیل صدور اشتراک را وارد کنید', 422)

  return commitVendorLicense(context, async tx => {
    const user = await resolveCurrentUser(userId, undefined, tx)
    if (!user) throw new RepoError('حساب فعال برای اشتراک پیدا نشد', 404)
    const product = await tx.repoProduct.upsert({
      where: { slug: PLATFORM_PRODUCT_SLUG },
      create: { slug: PLATFORM_PRODUCT_SLUG, kind: 'PLATFORM', name: 'موبوکام Core + Magazine', siteLimit: 1 },
      update: {},
    })
    if (product.kind !== 'PLATFORM') throw new RepoError('شناسهٔ بستهٔ پایه در اختیار محصول دیگری است', 409)
    const existing = await tx.repoLicense.findFirst({ where: { productId: product.id, userId, status: 'ACTIVE' }, select: { id: true } })
    if (existing) throw new RepoError('این حساب اشتراک دارد. همان اشتراک را تمدید کنید', 409)
    const { license, key } = await issueLicense({
      productId: product.id, userId, email: user.email, source: 'GRANT', paidMinor: 0n, note, subscriptionMonths: months,
    }, tx)
    return { id: license.id, key }
  }, result => ({ action: 'platform.grant', targetId: result.id, metadata: { months, userId } }))
}

export async function renewPlatformSubscription(id: number, expectedUntil: unknown, context: VendorLicenseContext) {
  if (!context) throw new RepoError('forbidden', 403)
  if (typeof expectedUntil !== 'string' || !Number.isFinite(Date.parse(expectedUntil)))
    throw new RepoError('پایان دورهٔ فعلی را دوباره بارگیری کنید', 422)
  return commitVendorLicense(context, async tx => {
    const row = await tx.repoLicense.findUnique({ where: { id }, include: { product: { select: { kind: true, slug: true } } } })
    if (row?.product.kind !== 'PLATFORM' || row.product.slug !== PLATFORM_PRODUCT_SLUG || !row.entitlementUntil || !isPlatformMonths(row.subscriptionMonths))
      throw new RepoError('اشتراک پیدا نشد', 404)
    if (row.status !== 'ACTIVE' || row.entitlementUntil.toISOString() !== expectedUntil)
      throw new RepoError('وضعیت یا پایان دورهٔ اشتراک تغییر کرده است', 409)
    if (!row.userId || !await resolveCurrentUser(row.userId, undefined, tx))
      throw new RepoError('حساب اشتراک در دسترس نیست', 409)
    const now = new Date()
    const entitlementUntil = platformPeriodEnd(row.entitlementUntil > now ? row.entitlementUntil : now, row.subscriptionMonths)
    const updatesUntil = row.updatesUntil && row.updatesUntil > entitlementUntil ? row.updatesUntil : entitlementUntil
    const changed = await tx.repoLicense.updateMany({
      where: { id, status: 'ACTIVE', entitlementUntil: row.entitlementUntil },
      data: { entitlementUntil, updatesUntil },
    })
    if (changed.count !== 1) throw new RepoError('اشتراک هم‌زمان تغییر کرده است', 409)
    return { entitlementUntil: entitlementUntil.toISOString() }
  }, result => ({ action: 'platform.renew', targetId: id, metadata: { previousUntil: expectedUntil, ...result } }))
}
