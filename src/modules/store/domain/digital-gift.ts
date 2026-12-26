import { parseIsoDay } from '@/shared/time/jalali'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { StoreError } from './store'

export const MAX_DIGITAL_GIFT_MESSAGE = 300
export const DIGITAL_GIFT_MAX_DAYS = 90
const DISPLAY_TIME_OPTIONS = { timeZone: 'Asia/Tehran', dateStyle: 'medium', timeStyle: 'short' } as const
const DISPLAY_TIME = new Intl.DateTimeFormat('fa-IR', DISPLAY_TIME_OPTIONS)
const TEHRAN_TIME = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tehran', dateStyle: 'short', timeStyle: 'short' })
export function giftReleaseLabel(iso: string, locale: 'fa' | TranslationLocale = 'fa') {
  const formatter = locale === 'fa' ? DISPLAY_TIME : new Intl.DateTimeFormat(locale, DISPLAY_TIME_OPTIONS)
  return formatter.format(new Date(iso))
}

export function tehranGiftMoment(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) || !parseIsoDay(value.slice(0, 10))) {
    throw new StoreError('تاریخ و ساعت دریافت هدیه را وارد کنید')
  }
  const approximate = new Date(value + ':00Z')
  const actual = TEHRAN_TIME.format(approximate).replace(' ', 'T')
  const moment = new Date(approximate.getTime() + approximate.getTime() - Date.parse(actual + ':00Z'))
  if (TEHRAN_TIME.format(moment).replace(' ', 'T') !== value) throw new StoreError('این ساعت در تقویم تهران معتبر نیست')
  return moment
}

export function giftMessage(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > MAX_DIGITAL_GIFT_MESSAGE) throw new StoreError('متن پیام هدیه بیش از حد طولانی است')
  return raw.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim()
}

export type ScheduledGiftView = { id: number; lineId: number; username: string; releaseAt: string; canCancel: boolean }
export type ReceivedGiftView = { id: number; name: string; variant: string; message: string; releaseAt: string }
export type ReceivedGiftDetail = ReceivedGiftView & { codes: string[]; files: { id: number; label: string; sizeBytes: string }[] }
