import { storeCartLocale } from '@/modules/checkout/domain/language'
import { siteEditions } from '@/modules/content/server/translations/editions'
import { guestCartCopy } from '../domain/guest-cart-copy'

export async function resolvePublicCartLanguage(input: unknown) {
  const requested = storeCartLocale(input)
  if (requested === 'fa' || (requested !== 'en' && !(await siteEditions()).codes.includes(requested))) {
    return { language: 'fa' as const }
  }
  return { language: requested, copy: guestCartCopy(requested) }
}
