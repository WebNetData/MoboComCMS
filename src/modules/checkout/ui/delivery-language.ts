import type { StoreCheckoutLocale } from '@/modules/checkout/domain/language'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { WEEKDAY_FA, type ScheduleDay } from '@/modules/shipping/domain/shipping'
import { latinDigits } from '@/shared/text/digits'

function calendar(locale: StoreCheckoutLocale | TranslationLocale, weekday?: 'long') {
  return new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR-u-ca-persian' : locale === 'en' ? 'en-US' : locale, {
    weekday, day: 'numeric', month: 'long', timeZone: 'UTC',
  })
}

export const deliveryCalendar = {
  fa: { dayMonth: calendar('fa'), full: calendar('fa', 'long') },
  en: { dayMonth: calendar('en'), full: calendar('en', 'long') },
}

const weekdayEnglish = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' })
export const deliveryDate = (date: string) => new Date(date + 'T12:00:00Z')

export function checkoutDeliveryCalendar(locale: StoreCheckoutLocale | TranslationLocale) {
  return locale === 'fa' || locale === 'en' ? deliveryCalendar[locale] : {
    dayMonth: calendar(locale), full: calendar(locale, 'long'),
  }
}

export function deliveryWeekday(day: ScheduleDay, locale: StoreCheckoutLocale | TranslationLocale) {
  if (locale === 'fa') return WEEKDAY_FA[day.weekday]
  const formatter = locale === 'en' ? weekdayEnglish : new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' })
  return formatter.format(deliveryDate(day.date))
}

export function deliverySlotLabel(label: string, locale: StoreCheckoutLocale) {
  if (locale === 'fa') return label
  const match = /^(\d{1,2}(?::\d{2})?)\s+تا\s+(\d{1,2}(?::\d{2})?)$/.exec(latinDigits(label))
  if (!match) return label
  return match[1] + '–' + match[2]
}
