import { readWeeklyDisplay, type WeeklyDisplay, type WeeklyWindow } from '@/modules/site/domain/builder-weekly'

export const weeklyDays = [
  ['Sunday', 'یکشنبه'], ['Monday', 'دوشنبه'], ['Tuesday', 'سه‌شنبه'], ['Wednesday', 'چهارشنبه'],
  ['Thursday', 'پنج‌شنبه'], ['Friday', 'جمعه'], ['Saturday', 'شنبه'],
] as const
const digits = (number: number) => String(number).padStart(2, '0')
export const weeklyClock = (minutes: number) => digits(Math.floor(minutes / 60)) + ':' + digits(minutes % 60)
export const weeklyWindows = (value: WeeklyDisplay): WeeklyWindow[] => value.windows ?? [{ from: value.from, until: value.until }]

export function invalidTemplateWeek(weekly?: WeeklyDisplay) {
  if (!weekly) return false
  try {
    readWeeklyDisplay(weekly)
    return false
  } catch {
    return true
  }
}
