import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { readJsonSetting, updateJsonSetting } from '@/modules/settings/server'
import { defaultMegaConfig, normalizeMegaConfig, MegaMenuError, type MegaMenuConfig, type SectionBar } from '@/modules/navigation/domain/megamenu'

export const MEGA_MENU_SETTINGS_KEY = 'site.megamenu.v1'

export async function getMegaConfig(fresh = false): Promise<MegaMenuConfig> {
  const stored = await readJsonSetting(MEGA_MENU_SETTINGS_KEY, fresh ? db : undefined).catch(() => undefined)
  return stored ? normalizeMegaConfig(stored, defaultMegaConfig()) : defaultMegaConfig()
}

export const sectionBarCache = new Map<string, { at: number; revision: string; bar: SectionBar | null }>()
/** Drop cached bars after menu settings or category changes. */
export function invalidateSectionBars() { sectionBarCache.clear() }

export const megaConfigRevision = (config: MegaMenuConfig) => createHash('sha256').update(JSON.stringify(config)).digest('hex')

export async function saveMegaConfig(input: unknown, options: { revision?: string; beforeCommit?: (tx: Prisma.TransactionClient, config: MegaMenuConfig, previous: MegaMenuConfig) => Promise<void> } = {}): Promise<MegaMenuConfig> {
  const next = await updateJsonSetting(MEGA_MENU_SETTINGS_KEY, async (stored, tx) => {
    const current = normalizeMegaConfig(stored)
    if (options.revision !== undefined && options.revision !== megaConfigRevision(current)) throw new MegaMenuError('تنظیمات توسط مدیر دیگری تغییر کرده؛ صفحه را تازه‌سازی کنید', 409)
    const next = normalizeMegaConfig(input, current)
    Object.keys(stored).forEach(key => delete stored[key])
    Object.assign(stored, next)
    await options.beforeCommit?.(tx, next, current)
    return next
  })
  invalidateSectionBars()
  return next
}
