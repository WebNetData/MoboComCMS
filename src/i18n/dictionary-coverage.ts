import { dictionaries } from './dictionaries'
import type { TranslationLocale } from './publication-languages'
import { guestCartCopy } from '@/modules/store/domain/guest-cart-copy'
import { sharedCartPageCopy } from '@/modules/store/domain/shared-cart-page-copy'
import { paymentResultCopy } from '@/modules/billing/domain/payment-result-copy'
import { productBuyboxActionCopy } from '@/modules/store/domain/product-buybox-action-copy'
import { productBuyboxDetailCopy } from '@/modules/store/domain/product-buybox-detail-copy'
import { productBuyboxAccountCopy } from '@/modules/store/domain/product-buybox-account-copy'
import { productBuyboxQuoteCopy } from '@/modules/store/domain/product-buybox-quote-copy'
import { productBuyboxEntitlementCopy } from '@/modules/store/domain/product-buybox-entitlement-copy'
import { productDownloadCopy } from '@/modules/store/domain/product-download-copy'
import { customerOrderCopy, customerFulfilmentCopy } from '@/modules/store/domain/customer-order-copy'
import { customerOrderJourneyCopy } from '@/modules/store/domain/customer-order-journey-copy'
import { orderLineDeliveryCopy } from '@/modules/store/domain/order-line-delivery-copy'
import { digitalGiftScheduleCopy } from '@/modules/store/domain/digital-gift-schedule-copy'
import { virtualPurchasesCopy } from '@/modules/store/domain/virtual-purchases-copy'
import { receivedDigitalGiftOwnedCopy } from '@/modules/store/domain/received-digital-gift-copy'
import { FULFILMENT_STATUSES } from '@/modules/store/domain/store'
import { inboxInterfaceCopy } from '@/modules/notifications/domain/inbox-interface-copy'

/** Counts explicit dictionary entries against the Persian interface, before any runtime fallback. */
export function dictionaryCoverage(codes: readonly TranslationLocale[]) {
  const keys = Object.keys(dictionaries.fa) as (keyof typeof dictionaries.fa)[]
  const catalogs: Partial<Record<TranslationLocale, Partial<Record<(typeof keys)[number], string>>>> = dictionaries
  const live: Partial<Record<TranslationLocale, number>> = {}
  for (const code of codes) {
    const catalog = catalogs[code]
    live[code] = catalog ? keys.filter(key => catalog[key]?.trim()).length : 0
  }
  return { total: keys.length, live }
}

export function guestCartDictionaryCoverage(codes: readonly TranslationLocale[]) {
  const source = guestCartCopy('fa')
  const { share, ...cart } = source
  const cartKeys = Object.keys(cart) as (keyof typeof cart)[]
  const shareKeys = Object.keys(share) as (keyof typeof share)[]
  const live: Partial<Record<TranslationLocale, number>> = {}
  for (const code of codes) {
    const copy = guestCartCopy(code)
    live[code] = cartKeys.filter(key => copy[key].trim()).length + shareKeys.filter(key => copy.share[key].trim()).length
  }
  return { total: cartKeys.length + shareKeys.length, live }
}

export function sharedCartDictionaryCoverage(codes: readonly TranslationLocale[]) {
  const keys = Object.keys(sharedCartPageCopy('fa')) as (keyof ReturnType<typeof sharedCartPageCopy>)[]
  const live: Partial<Record<TranslationLocale, number>> = {}
  for (const code of codes) {
    const copy = sharedCartPageCopy(code)
    live[code] = keys.filter(key => copy[key].trim()).length
  }
  return { total: keys.length, live }
}

export function paymentResultDictionaryCoverage(codes: readonly TranslationLocale[]) {
  const keys = Object.keys(paymentResultCopy('fa')) as (keyof ReturnType<typeof paymentResultCopy>)[]
  const live: Partial<Record<TranslationLocale, number>> = {}
  for (const code of codes) {
    const copy = paymentResultCopy(code)
    live[code] = keys.filter(key => copy[key].trim()).length
  }
  return { total: keys.length, live }
}
export function productBuyboxDictionaryCoverage(codes: readonly TranslationLocale[]) {
  const entries = (locale: TranslationLocale | 'fa') => ({
    ...productBuyboxActionCopy(locale), ...productBuyboxDetailCopy(locale), ...productBuyboxAccountCopy(locale),
    ...productBuyboxQuoteCopy(locale), ...productBuyboxEntitlementCopy(locale),
  })
  const keys = Object.keys(entries('fa')) as (keyof ReturnType<typeof entries>)[]
  const live: Partial<Record<TranslationLocale, number>> = {}
  for (const code of codes) {
    const copy = entries(code)
    live[code] = keys.filter(key => copy[key].trim()).length
  }
  return { total: keys.length, live }
}

export function inboxInterfaceDictionaryCoverage(codes: readonly TranslationLocale[]) {
  const keys = Object.keys(inboxInterfaceCopy('fa')) as (keyof ReturnType<typeof inboxInterfaceCopy>)[]
  const live: Partial<Record<TranslationLocale, number>> = {}
  for (const code of codes) {
    const copy = inboxInterfaceCopy(code)
    live[code] = keys.filter(key => copy[key].trim()).length
  }
  return { total: keys.length, live }
}

export function productDownloadDictionaryCoverage(codes: readonly TranslationLocale[]) {
  const keys = Object.keys(productDownloadCopy('fa')) as (keyof ReturnType<typeof productDownloadCopy>)[]
  const live: Partial<Record<TranslationLocale, number>> = {}
  for (const code of codes) {
    const copy = productDownloadCopy(code)
    live[code] = keys.filter(key => copy[key].trim()).length
  }
  return { total: keys.length, live }
}

export function customerOrderDictionaryCoverage(codes: readonly TranslationLocale[]) {
  const entries = (locale: 'fa' | TranslationLocale) => [
    ...Object.values(customerOrderCopy(locale)),
    ...FULFILMENT_STATUSES.map(status => customerFulfilmentCopy(locale, status)),
    ...Object.values(customerOrderJourneyCopy(locale)),
  ]
  return {
    total: entries('fa').length,
    live: Object.fromEntries(codes.map(code => [code, entries(code).filter(text => text.trim()).length])),
  }
}

export function orderLineDeliveryDictionaryCoverage(codes: readonly TranslationLocale[]) {
  const entries = (locale: 'fa' | TranslationLocale) => {
    const { versionReasons, ...labels } = orderLineDeliveryCopy(locale)
    return Object.values(labels)
  }
  return {
    total: entries('fa').length,
    live: Object.fromEntries(codes.map(code => [code, entries(code).filter(text => text.trim()).length])),
  }
}

export function digitalGiftScheduleDictionaryCoverage(codes: readonly TranslationLocale[]) {
  return {
    total: Object.keys(digitalGiftScheduleCopy('fa')).length,
    live: Object.fromEntries(codes.map(code => [code, Object.values(digitalGiftScheduleCopy(code)).filter(text => text.trim()).length])),
  }
}

export function virtualPurchasesDictionaryCoverage(codes: readonly TranslationLocale[]) {
  return {
    total: Object.keys(virtualPurchasesCopy('fa')).length,
    live: Object.fromEntries(codes.map(code => [code, Object.values(virtualPurchasesCopy(code)).filter(text => text.trim()).length])),
  }
}

export function receivedDigitalGiftDictionaryCoverage(codes: readonly TranslationLocale[]) {
  return {
    total: Object.keys(receivedDigitalGiftOwnedCopy('fa')).length,
    live: Object.fromEntries(codes.map(code => [code, Object.values(receivedDigitalGiftOwnedCopy(code)).filter(text => text.trim()).length])),
  }
}
