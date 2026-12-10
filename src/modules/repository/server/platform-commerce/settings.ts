import { createHash, createHmac } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { authSecret } from '@/platform/config/env'
import { updateJsonSetting, JsonSettingMutationError } from '@/modules/settings/server'
import { auditAdminStrict } from '@/platform/audit/server'
import { RepoError } from '@/modules/repository/domain/repository'
import { DEFAULT_PLATFORM_PRICING, parsePlatformPilot, parsePlatformPricing, type PlatformPilot, type PlatformPricing, type PlatformPricingView } from '@/modules/repository/domain/platform-commerce'
import { assertVendorLicenseAuthority, type VendorLicenseContext } from '../vendor/license-command'

export const PLATFORM_PRICING_KEY = 'repository.platform-commerce.v1'
const emptyPilot = (): PlatformPilot => ({ enabled: false, userIds: [] })

export function platformPricingVersion(pricing: PlatformPricing, pilot = emptyPilot()) {
  const terms = [1, pricing.enabled, pricing.currency, pricing.monthlyMinor, pricing.yearlyMinor]
  return createHash('sha256').update(JSON.stringify(pilot.userIds.length ? [...terms, pilot.enabled, pilot.userIds] : terms)).digest('hex')
}

function parseSettings(value: Record<string, unknown>) {
  const pricing = parsePlatformPricing(value)
  const pilot = Object.hasOwn(value, 'pilot') ? parsePlatformPilot(value.pilot) : emptyPilot()
  if (pricing.enabled && pilot.enabled) throw Error('Conflicting platform sale modes')
  return { pricing, pilot, version: platformPricingVersion(pricing, pilot) }
}

export function platformSaleAllows(config: PlatformPricingView, userId: number) {
  return !config.invalid && (config.pricing.enabled || (config.pilot.enabled && config.pilot.userIds.includes(userId)))
}

export function platformCustomerQuote(config: PlatformPricingView) {
  if (!config.invalid && config.pilot.userIds.length === 0) return config.version
  return createHmac('sha256', authSecret()).update(`repository:pilot-quote:v1:${config.version}`).digest('hex')
}

export async function readPlatformPricing(reader: Pick<Prisma.TransactionClient, 'setting'> = db): Promise<PlatformPricingView> {
  const row = await reader.setting.findUnique({ where: { key: PLATFORM_PRICING_KEY } })
  try {
    const stored: unknown = row ? JSON.parse(row.value) : undefined
    if (row && (!stored || typeof stored !== 'object' || Array.isArray(stored))) throw Error('invalid stored pricing')
    return { ...parseSettings((stored ?? {}) as Record<string, unknown>), configured: Boolean(row), invalid: false }
  } catch {
    return { pricing: { ...DEFAULT_PLATFORM_PRICING }, pilot: emptyPilot(), version: createHash('sha256').update(`invalid:${row?.value}`).digest('hex'), configured: true, invalid: true }
  }
}

export async function savePlatformPricing(input: { pricing: unknown; pilot?: unknown; version: unknown }, context: VendorLicenseContext): Promise<PlatformPricingView> {
  if (!context) throw new RepoError('forbidden', 403)
  let next: PlatformPricing
  let submittedPilot: PlatformPilot | undefined
  try {
    if (!input.pricing || typeof input.pricing !== 'object' || Array.isArray(input.pricing) || Object.keys(input.pricing).length !== 4) throw Error('incomplete')
    next = parsePlatformPricing(input.pricing)
    submittedPilot = input.pilot === undefined ? undefined : parsePlatformPilot(input.pilot)
  } catch { throw new RepoError('قیمت و وضعیت فروش را کامل و با واحد تومان وارد کنید', 422) }
  try {
    return await updateJsonSetting(PLATFORM_PRICING_KEY, async (value, tx) => {
      const actor = await assertVendorLicenseAuthority(context, tx)
      let current: ReturnType<typeof parseSettings>
      try { current = parseSettings(value) } catch { throw new RepoError('تنظیمات قیمت نیاز به بررسی دارد', 409) }
      if (input.version !== current.version) throw new RepoError('شرایط فروش تغییر کرده است؛ صفحه را دوباره بارگیری کنید', 409)
      const pilot = submittedPilot ?? current.pilot
      if (!submittedPilot && current.pilot.userIds.length && next.enabled !== current.pricing.enabled)
        throw new RepoError('برای تغییر دامنهٔ فروش، پنل را دوباره بارگیری کنید', 409)
      if (next.enabled && pilot.enabled) throw new RepoError('یک دامنهٔ فروش انتخاب کنید', 422)
      const addedIds = pilot.userIds.filter(id => !current.pilot.userIds.includes(id))
      if (addedIds.length && await tx.user.count({ where: { id: { in: addedIds } } }) !== addedIds.length)
        throw new RepoError('یکی از شناسه‌های پایلوت به حساب موجود تعلق ندارد', 422)
      Object.assign(value, next, { pilot })
      await auditAdminStrict({ req: context.req, actor, action: 'repository.platform.pricing', targetType: 'Setting', targetId: PLATFORM_PRICING_KEY, metadata: { ...next, pilot } }, tx)
      return { pricing: next, pilot, version: platformPricingVersion(next, pilot), configured: true, invalid: false }
    })
  } catch (error) {
    if (error instanceof JsonSettingMutationError) throw new RepoError('تنظیمات قیمت نامعتبر است یا هم‌زمان تغییر کرده است', 409)
    throw error
  }
}
