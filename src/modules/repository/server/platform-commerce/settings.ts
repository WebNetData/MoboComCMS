import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { updateJsonSetting, JsonSettingMutationError } from '@/modules/settings/server'
import { auditAdminStrict } from '@/platform/audit/server'
import { RepoError } from '@/modules/repository/domain/repository'
import { DEFAULT_PLATFORM_PRICING, parsePlatformPricing, type PlatformPricing, type PlatformPricingView } from '@/modules/repository/domain/platform-commerce'
import { assertVendorLicenseAuthority, type VendorLicenseContext } from '../vendor/license-command'

export const PLATFORM_PRICING_KEY = 'repository.platform-commerce.v1'
export function platformPricingVersion(pricing: PlatformPricing) {
  return createHash('sha256').update(JSON.stringify([1, pricing.enabled, pricing.currency, pricing.monthlyMinor, pricing.yearlyMinor])).digest('hex')
}

export async function readPlatformPricing(reader: Pick<Prisma.TransactionClient, 'setting'> = db): Promise<PlatformPricingView> {
  const row = await reader.setting.findUnique({ where: { key: PLATFORM_PRICING_KEY } })
  try {
    const stored: unknown = row ? JSON.parse(row.value) : undefined
    if (row && (!stored || typeof stored !== 'object' || Array.isArray(stored))) throw Error('invalid stored pricing')
    const pricing = parsePlatformPricing(stored)
    return { pricing, version: platformPricingVersion(pricing), configured: Boolean(row), invalid: false }
  } catch {
    return { pricing: { ...DEFAULT_PLATFORM_PRICING }, version: createHash('sha256').update(`invalid:${row?.value}`).digest('hex'), configured: true, invalid: true }
  }
}

export async function savePlatformPricing(input: { pricing: unknown; version: unknown }, context: VendorLicenseContext): Promise<PlatformPricingView> {
  if (!context) throw new RepoError('forbidden', 403)
  let next: PlatformPricing
  try {
    if (!input.pricing || typeof input.pricing !== 'object' || Array.isArray(input.pricing) || Object.keys(input.pricing).length !== 4) throw Error('incomplete')
    next = parsePlatformPricing(input.pricing)
  } catch { throw new RepoError('قیمت و وضعیت فروش را کامل و با واحد تومان وارد کنید', 422) }
  try {
    return await updateJsonSetting(PLATFORM_PRICING_KEY, async (value, tx) => {
      const actor = await assertVendorLicenseAuthority(context, tx)
      let current: PlatformPricing
      try { current = parsePlatformPricing(value) } catch { throw new RepoError('تنظیمات قیمت نیاز به بررسی دارد', 409) }
      if (input.version !== platformPricingVersion(current)) throw new RepoError('قیمت‌ها تغییر کرده‌اند؛ صفحه را دوباره بارگیری کنید', 409)
      Object.assign(value, next)
      await auditAdminStrict({ req: context.req, actor, action: 'repository.platform.pricing', targetType: 'Setting', targetId: PLATFORM_PRICING_KEY, metadata: { ...next } }, tx)
      return { pricing: next, version: platformPricingVersion(next), configured: true, invalid: false }
    })
  } catch (error) {
    if (error instanceof JsonSettingMutationError) throw new RepoError('تنظیمات قیمت نامعتبر است یا هم‌زمان تغییر کرده است', 409)
    throw error
  }
}
