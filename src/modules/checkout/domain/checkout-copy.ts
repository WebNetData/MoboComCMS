import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import type { StoreCheckoutLocale } from './language'

export type CheckoutCopy = {
  language: TranslationLocale
  labels: Readonly<Record<string, string>>
}

export function checkoutCopyLanguage(locale: StoreCheckoutLocale, copy?: CheckoutCopy) {
  const language = copy?.language ?? locale
  return {
    language: languageTag(language),
    direction: directionOfLanguage(language),
    numbers: language === 'fa' ? 'fa-IR' : language === 'en' ? 'en-US' : languageTag(language),
  }
}

export function checkoutText(locale: StoreCheckoutLocale, copy?: CheckoutCopy) {
  return (fa: string, en: string) => {
    if (copy && Object.hasOwn(copy.labels, en)) return copy.labels[en]
    return locale === 'en' || copy ? en : fa
  }
}
