import type { StoreCheckoutLocale } from '@/modules/checkout/domain/language'
import { WEEKDAY_FA, type ScheduleDay } from '@/modules/shipping/domain/shipping'
import { latinDigits } from '@/shared/text/digits'

function calendar(locale: StoreCheckoutLocale, weekday?: 'long') {
  return new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR-u-ca-persian' : 'en-US', {
    weekday, day: 'numeric', month: 'long', timeZone: 'UTC',
  })
}

export const deliveryCalendar = {
  fa: { dayMonth: calendar('fa'), full: calendar('fa', 'long') },
  en: { dayMonth: calendar('en'), full: calendar('en', 'long') },
}

const weekdayEnglish = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' })
export const deliveryDate = (date: string) => new Date(date + 'T12:00:00Z')

export function deliveryWeekday(day: ScheduleDay, locale: StoreCheckoutLocale) {
  return locale === 'en' ? weekdayEnglish.format(deliveryDate(day.date)) : WEEKDAY_FA[day.weekday]
}

export function deliverySlotLabel(label: string, locale: StoreCheckoutLocale) {
  if (locale === 'fa') return label
  const match = /^(\d{1,2}(?::\d{2})?)\s+تا\s+(\d{1,2}(?::\d{2})?)$/.exec(latinDigits(label))
  if (!match) return label
  return match[1] + '–' + match[2]
}
