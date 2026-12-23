import { cookies, headers } from 'next/headers'
import { isTranslationLocale, PUBLICATION_LOCALE_HEADER } from '@/modules/content/domain/publication-locales'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/modules/identity/auth'
import { getUserLocale } from '@/modules/notifications/server/telegram-locale'
import { offeredLocale, fixedLocale } from '@/i18n/policy'
import { resolveMenuLocale } from './site-navigation'
import { siteEditions } from '@/modules/content/server/translations/editions'
import type { Locale } from './dictionaries'

export async function getServerLocale(): Promise<Locale> {
  const publication = await getPublicationLocale()
  if (publication) return publication === 'fa' ? 'fa' : 'en'
  const fixed = fixedLocale()
  if (fixed) return fixed
  const c = await cookies()
  const cookieLocale = offeredLocale(c.get('lang')?.value)
  try {
    const session = await getServerSession(authOptions)
    const userId = Number((session?.user as { id?: string } | undefined)?.id)
    if (Number.isSafeInteger(userId) && userId > 0) {
      return await getUserLocale(userId) || cookieLocale
    }
  } catch {
    // Public pages still honour the visitor's cookie during a database outage.
  }
  return cookieLocale
}

export async function getPublicationLocale() {
  const value = (await headers()).get(PUBLICATION_LOCALE_HEADER)
  return value === 'fa' || isTranslationLocale(value) ? value : null
}

export async function getTranslatedPublicationLocale() {
  const locale = await getPublicationLocale()
  return isTranslationLocale(locale) ? locale : 'en'
}

export async function getServerMenuLocale(interfaceLocale: Locale) {
  const edition = await getPublicationLocale()
  if (!edition || edition === 'fa' || edition === interfaceLocale) return interfaceLocale
  return resolveMenuLocale(interfaceLocale, edition, (await siteEditions()).codes)
}

export async function getServerTheme(): Promise<'light' | 'dark'> {
  const c = await cookies()
  const chosen = c.get('theme')?.value
  if (chosen === 'light' || chosen === 'dark') return chosen
  // Visitors who never toggled get the deployment default (MoboCom: light).
  return process.env.SITE_APPEARANCE === 'dark' ? 'dark' : 'light'
}
