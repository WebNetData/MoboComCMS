import type { NextRequest } from 'next/server'
import { auditAdminStrict } from '@/platform/audit/server'
import { db } from '@/platform/database/prisma'
import { getRawToken, type AuthedUser } from '@/modules/identity/server/access'
import { methodAllowed } from '@/modules/identity/domain/login-policy'
import { authorizedManualJob, manualJobActorId, withManualJobAuthority } from '@/modules/operations/server/queue-authority'
import { invalidateSettingsCache, setSetting } from '@/modules/settings/server'
import type { MenuTranslationTarget } from '../domain/menu-translation'

export const AUTOMATIC_MENU_PREFIX = 'navigation.menu-translation.auto.v1.'
export const menuTranslationKey = ({ scope, locale }: MenuTranslationTarget) => scope + ':' + locale
export const menuPolicyKey = (target: MenuTranslationTarget) => AUTOMATIC_MENU_PREFIX + menuTranslationKey(target)

export function parseMenuPolicy(value: string | undefined) {
  try {
    const policy: { epoch: string; authority: Record<string, unknown>; lastBasis?: string } = JSON.parse(value ?? 'null')
    if (typeof policy?.epoch !== 'string' || !policy.authority || typeof policy.authority !== 'object') return null
    const actorId = manualJobActorId(policy.authority)
    return actorId ? { ...policy, actorId } : null
  } catch { return null }
}

export async function readMenuPolicy(target: MenuTranslationTarget) {
  const row = await db.setting.findUnique({ where: { key: menuPolicyKey(target) }, select: { value: true } })
  return parseMenuPolicy(row?.value)
}

export async function saveMenuPolicy(req: NextRequest, actor: AuthedUser, target: MenuTranslationTarget, enabled: boolean) {
  const token = await getRawToken(req)
  const authAt = Number(token?.authAt)
  if (enabled && (Number(token?.uid) !== actor.id || !Number.isSafeInteger(authAt) || authAt <= 0 ||
      authAt > Date.now() || !methodAllowed(undefined, token?.authMethod))) {
    return false
  }
  const key = menuPolicyKey(target)
  await withManualJobAuthority({ req, actor, authAt, authMethod: token?.authMethod }, async (tx, operator, authority) => {
    if (enabled) await setSetting(key, JSON.stringify({ epoch: crypto.randomUUID(), authority }), tx)
    else await tx.setting.deleteMany({ where: { key } })
    await auditAdminStrict({
      req, actor: operator, action: 'navigation.menu_translation_automatic', targetType: 'menu-translation',
      targetId: menuTranslationKey(target), metadata: { enabled },
    }, tx)
  })
  await invalidateSettingsCache()
  return true
}

export async function currentMenuPolicy(target: MenuTranslationTarget, payload: Record<string, unknown>) {
  if (!Object.hasOwn(payload, 'autoEpoch')) return true
  const policy = await readMenuPolicy(target)
  return !!policy && policy.epoch === payload.autoEpoch && policy.actorId === manualJobActorId(payload) &&
    await authorizedManualJob(policy.authority)
}
