import type { TranslationLocale } from '@/i18n/publication-languages'
import type { CheckoutCopy } from '../domain/checkout-copy'
import { extraCheckoutCopy } from '../domain/copy-extra'
import { checkoutPurchaseCopy } from '../domain/purchase-copy'

const catalogs: Record<Exclude<TranslationLocale, 'en'>, () => Promise<{ default: Record<string, string> }>> = {
  ar: () => import('../domain/copy/ar.json'),
  az: () => import('../domain/copy/az.json'),
  bn: () => import('../domain/copy/bn.json'),
  ckb: () => import('../domain/copy/ckb.json'),
  de: () => import('../domain/copy/de.json'),
  es: () => import('../domain/copy/es.json'),
  fr: () => import('../domain/copy/fr.json'),
  he: () => import('../domain/copy/he.json'),
  hi: () => import('../domain/copy/hi.json'),
  id: () => import('../domain/copy/id.json'),
  it: () => import('../domain/copy/it.json'),
  ja: () => import('../domain/copy/ja.json'),
  ko: () => import('../domain/copy/ko.json'),
  nl: () => import('../domain/copy/nl.json'),
  pl: () => import('../domain/copy/pl.json'),
  ps: () => import('../domain/copy/ps.json'),
  pt: () => import('../domain/copy/pt.json'),
  ru: () => import('../domain/copy/ru.json'),
  sv: () => import('../domain/copy/sv.json'),
  tr: () => import('../domain/copy/tr.json'),
  uk: () => import('../domain/copy/uk.json'),
  ur: () => import('../domain/copy/ur.json'),
  'zh-cn': () => import('../domain/copy/zh-cn.json'),
  'zh-tw': () => import('../domain/copy/zh-tw.json'),
}

export async function checkoutCopy(language: 'fa' | TranslationLocale): Promise<CheckoutCopy | undefined> {
  if (language === 'fa' || language === 'en') return
  const { default: labels } = await catalogs[language]()
  return { language, labels: { ...labels, ...extraCheckoutCopy(language), ...checkoutPurchaseCopy(language) } }
}

export async function checkoutDictionaryCoverage(codes: readonly TranslationLocale[]) {
  const reference = await checkoutCopy('ar')
  const keys = Object.keys(reference?.labels ?? {})
  const live: Partial<Record<TranslationLocale, number>> = {}
  await Promise.all(codes.map(async code => {
    const copy = await checkoutCopy(code)
    live[code] = code === 'en' ? keys.length : keys.filter(key => copy?.labels[key]?.trim()).length
  }))
  return { total: keys.length, live }
}
