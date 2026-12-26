import { headers, cookies } from 'next/headers'
import { TRANSLATION_SCOPE_HEADER, translationTarget } from '@/i18n/translation'
import { cache } from 'react'
import { getExtensionState, getPublicExtensionRuntime } from '@/extensions/server/state'
import { editionLanguages } from '@/i18n/publication-languages'
import type { Prisma } from '@prisma/client'

export async function activePublicationLocales(reader: Prisma.TransactionClient) {
  const editions = await getExtensionState('publication-languages', [], reader, true)
  if (!editions.enabled) return []
  const languages = editions.settings.languages
  const inherited = languages === 'inherit' || languages == null
  const legacy = inherited ? await getExtensionState('google-translate', [], reader, true) : null
  return editionLanguages(languages, legacy?.settings.languages)
}

export const siteEditions = cache(async () => {
  const runtime = await getPublicExtensionRuntime()
  const editions = runtime['publication-languages']
  const value = editions?.settings.languages
  const legacy = runtime['google-translate']
  return {
    codes: editions?.enabled ? editionLanguages(value, legacy?.settings.languages) : [],
    // Keep the optional guest widget for installations that have not switched yet.
    widget: Boolean(legacy?.enabled && (!editions?.enabled || value === 'inherit' || value == null)),
  }
})

export async function guestGapTranslation() {
  if (!(await siteEditions()).widget || (await headers()).get(TRANSLATION_SCOPE_HEADER) !== 'public') return false
  const legacy = (await getPublicExtensionRuntime())['google-translate']
  return legacy?.settings.translate_gaps !== false && translationTarget((await cookies()).get('googtrans')?.value) === 'en'
}

export async function automaticDraftLocales() {
  const state = await getExtensionState('publication-languages')
  return state.enabled && state.settings.background_publish !== true && state.settings.auto_drafts === true ? (await siteEditions()).codes : []
}
