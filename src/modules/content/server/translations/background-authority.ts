import type { Prisma } from '@prisma/client'
import { getExtensionState } from '@/extensions/server/state'
import { editionLanguages, type TranslationLocale } from '@/i18n/publication-languages'
import { adminNeedsTwoFactor, getRawToken, resolveCurrentUser, type AuthedUser } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { db } from '@/platform/database/prisma'
import type { NextRequest } from 'next/server'

export const backgroundDraftSettings = ['background_drafts', 'background_catalog_drafts', 'background_form_drafts', 'background_publish'] as const
type BackgroundDraftSetting = typeof backgroundDraftSettings[number]
const bindingKeys: Record<BackgroundDraftSetting, string> = {
  background_drafts: 'content.translation.background.authority.v1',
  background_catalog_drafts: 'content.translation.background.catalog.authority.v1',
  background_form_drafts: 'content.translation.background.form.authority.v1',
  background_publish: 'content.translation.background.publish.authority.v1',
}
const extensionId = 'publication-languages'

export async function bindBackgroundTranslation(tx: Prisma.TransactionClient, req: NextRequest, actor: AuthedUser, enabled: boolean, setting: BackgroundDraftSetting = 'background_drafts') {
  const bindingKey = bindingKeys[setting]
  if (!enabled) {
    await tx.setting.deleteMany({ where: { key: bindingKey } })
    return
  }
  const token = await getRawToken(req)
  const authAt = Number(token?.authAt)
  if (!actorHasFullAccess(actor) || Number(token?.uid) !== actor.id || !Number.isSafeInteger(authAt) || authAt <= 0) return false
  const value = JSON.stringify({ userId: actor.id, authAt, authMethod: token?.authMethod })
  await tx.setting.upsert({ where: { key: bindingKey }, create: { key: bindingKey, value }, update: { value } })
  return true
}

export async function backgroundPublicationEnabled(reader: Prisma.TransactionClient = db) {
  const editions = await getExtensionState(extensionId, [], reader, true)
  return editions.enabled && editions.settings.background_publish === true
}

export async function backgroundTranslationLocales(reader: Prisma.TransactionClient = db, setting: BackgroundDraftSetting = 'background_drafts'): Promise<TranslationLocale[]> {
  const editions = await getExtensionState(extensionId, [], reader, true)
  if (!editions.enabled || (editions.settings.background_publish !== true && editions.settings[setting] !== true)) return []
  const previous = editions.settings.languages === 'inherit' || editions.settings.languages == null
    ? (await getExtensionState('google-translate', [], reader, true)).settings.languages : undefined
  return editionLanguages(editions.settings.languages, previous)
}

export async function backgroundTranslationActor(reader: Prisma.TransactionClient = db, setting: BackgroundDraftSetting = 'background_drafts') {
  const activeSetting = await backgroundPublicationEnabled(reader) ? 'background_publish' : setting
  const row = await reader.setting.findUnique({ where: { key: bindingKeys[activeSetting] }, select: { value: true } })
  let binding: { userId: number; authAt: number; authMethod?: string }
  try { binding = JSON.parse(row?.value ?? 'null') } catch { return null }
  if (!binding || !Number.isSafeInteger(binding.userId) || !Number.isSafeInteger(binding.authAt) || binding.authAt <= 0) return null
  const actor = await resolveCurrentUser(binding.userId, binding.authAt, reader, binding.authMethod)
  if (!actor || !actorHasFullAccess(actor) || await adminNeedsTwoFactor(actor, reader)) return null
  return actor
}
