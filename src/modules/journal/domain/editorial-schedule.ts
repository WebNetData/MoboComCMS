import { tehranDay } from '@/shared/time/day'

export const EDITORIAL_WINDOWS = [7, 14, 30] as const
export type EditorialWindow = typeof EDITORIAL_WINDOWS[number]
export type EditorialScheduleFilter = { days: EditorialWindow; day?: string; category?: number; author?: number; page: number }
const DAY = 86_400_000
export const editorialDays = (now: Date, count: EditorialWindow) =>
  Array.from({ length: count }, (_, index) => tehranDay(new Date(now.getTime() + index * DAY)))
export function editorialDayBounds(day: string) {
  const start = new Date(`${day}T00:00:00.000+03:30`)
  return { start, end: new Date(start.getTime() + DAY) }
}

export function readEditorialScheduleFilter(params: URLSearchParams, now: Date): EditorialScheduleFilter | null {
  const days = EDITORIAL_WINDOWS.find(value => value === Number(params.get('days') ?? 14))
  const day = params.get('day') || undefined
  const category = params.has('category') ? Number(params.get('category')) : undefined
  const author = params.has('author') ? Number(params.get('author')) : undefined
  const page = Number(params.get('page') ?? 1)
  const validId = (id: number) => Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647
  if (!days || (day && !editorialDays(now, days).includes(day)) || (category !== undefined && !validId(category)) ||
    (author !== undefined && !validId(author)) || !Number.isSafeInteger(page) || page < 1 || page > 1000) return null
  return { days, day, category, author, page }
}
