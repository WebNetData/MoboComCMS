import { randomUUID } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { updateJsonSetting } from '@/modules/settings/server'
import { logEvent } from '@/platform/observability/logger'
import type { ItemType } from '../../domain/items'
import type { TranslationLocale } from '../../domain/publication-locales'

const CLAIM_MS = 120_000 // Longer than the provider timeout; a crashed worker releases the slot by expiry.
type Claim = { token: string; expires: number }
type Target = { type: Exclude<ItemType, 'post'>; itemId: number; locale: TranslationLocale }
export type OwnsTranslationClaim = (tx: Prisma.TransactionClient) => Promise<boolean>

function readClaim(value: unknown): Claim | null {
  if (!value || typeof value !== 'object') return null
  const { token, expires } = value as Partial<Claim>
  return typeof token === 'string' && typeof expires === 'number' && Number.isSafeInteger(expires) ? { token, expires } : null
}

export function withCatalogDraftClaim<T>(target: Target, run: (ownsClaim: OwnsTranslationClaim) => Promise<T>) {
  return withTranslationClaim('catalog.automatic', [target.locale, target.type, target.itemId].join(':'), run)
}

export async function withTranslationClaim<T>(scope: 'catalog.automatic' | 'document.refresh' | 'form.automatic', slot: string, run: (ownsClaim: OwnsTranslationClaim) => Promise<T>): Promise<T | null> {
  const key = `lease.content.translation.${scope}.claims.v1`
  const token = randomUUID()
  const claimed = await updateJsonSetting(key, async stored => {
    const now = Date.now()
    for (const [id, value] of Object.entries(stored)) {
      if ((readClaim(value)?.expires ?? 0) <= now) delete stored[id]
    }
    if (stored[slot]) return false
    stored[slot] = { token, expires: now + CLAIM_MS }
    return true
  })
  if (!claimed) return null

  try {
    return await run(async tx => {
      const row = await tx.setting.findUnique({ where: { key }, select: { value: true } })
      let stored: Record<string, unknown>
      try { stored = JSON.parse(row?.value || '{}') } catch { return false }
      const claim = readClaim(stored?.[slot])
      return claim?.token === token && claim.expires > Date.now()
    })
  } finally {
    await updateJsonSetting(key, async stored => {
      if (readClaim(stored[slot])?.token === token) delete stored[slot]
    }).catch(() => logEvent('warn', 'content.translation.claim_release_failed', { scope }))
  }
}
