import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'

export const CHECKOUT_RESULT_LOCALE_HEADER = 'x-mobocom-checkout-language'

export type PaymentResultLocale = 'fa' | TranslationLocale

export function paymentResultLocale(input: unknown): PaymentResultLocale | undefined {
  return input === 'fa' || isTranslationLocale(input) ? input : undefined
}

/** A display preference stored when a supported public checkout placed the order. */
export function storedPaymentResultLocale(raw: string | null | undefined): TranslationLocale | undefined {
  try {
    const meta = JSON.parse(raw || '{}')
    if (isTranslationLocale(meta?.checkoutResultLocale) && (meta.checkoutSurface == null || meta.checkoutSurface === 'public')) {
      return meta.checkoutResultLocale
    }
  } catch { /* legacy orders can lack valid metadata */ }
}

/** Read-only presentation of persisted payment states; never settles an invoice. */
export function paymentResultState(invoiceStatus: string, orderStatus?: string | null, callbackFailed = false) {
  if (invoiceStatus === 'REFUNDED' || orderStatus === 'REFUNDED') return 'refunded'
  if (invoiceStatus === 'PAID') return 'paid'
  if (invoiceStatus === 'VOID' || orderStatus === 'FAILED' || callbackFailed) return 'failed'
  return 'pending'
}

/** The lookup and login continuation use exactly the same bounded local locator. */
export function paymentResultTarget(input: { invoice?: unknown; order?: unknown; failed?: unknown; reason?: unknown; locale?: unknown }) {
  const invoiceNumber = typeof input.invoice === 'string' && input.invoice.length <= 255 ? input.invoice : ''
  const number = typeof input.order === 'string' || typeof input.order === 'number' ? Number(input.order) : 0
  const orderId = Number.isSafeInteger(number) && number > 0 && number <= 2147483647 ? number : 0
  const params = new URLSearchParams(invoiceNumber ? { invoice: invoiceNumber } : orderId ? { order: String(orderId) } : {})
  if (input.failed === '1') {
    params.set('failed', '1')
    const reason = typeof input.reason === 'string' ? input.reason.replace(/[<>]/g, '').slice(0, 240) : ''
    if (reason) params.set('reason', reason)
  }
  const locale = paymentResultLocale(input.locale)
  if (locale) params.set('locale', locale)
  const query = params.toString()
  return { invoiceNumber, orderId, href: '/payment/result' + (query ? `?${query}` : '') }
}
