import { CHECKOUT_RESULT_LOCALE_HEADER, paymentResultLocale, type PaymentResultLocale } from '@/modules/billing/domain/payment-result'
import { siteEditions } from '@/modules/content/server/translations/editions'
import type { TranslationLocale } from '@/i18n/publication-languages'

export async function paymentResultLanguages(): Promise<TranslationLocale[]> {
  const { codes } = await siteEditions()
  return [...new Set<TranslationLocale>(['en', ...codes])]
}

export async function activePaymentResultLocale(input: unknown): Promise<PaymentResultLocale | undefined> {
  const locale = paymentResultLocale(input)
  if (locale === undefined || locale === 'fa' || locale === 'en') return locale
  return (await paymentResultLanguages()).includes(locale) ? locale : undefined
}

export async function checkoutPaymentResultLocale(headers: Headers): Promise<TranslationLocale | undefined> {
  const locale = await activePaymentResultLocale(headers.get(CHECKOUT_RESULT_LOCALE_HEADER))
  return locale === 'fa' ? undefined : locale
}
