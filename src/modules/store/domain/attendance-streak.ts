import { isoDay, parseIsoDay } from '@/shared/time/jalali'

/** Yesterday's streak is still active until the member has had all of today to claim. */
export function attendanceStreak(today: string, claimedDays: readonly string[]): number {
  const date = parseIsoDay(today)
  if (!date) return 0

  const claims = new Set(claimedDays)
  const previousDay = () => date.setUTCDate(date.getUTCDate() - 1)
  if (!claims.has(today)) previousDay()

  let count = 0
  while (claims.has(isoDay(date))) {
    count++
    previousDay()
  }
  return count
}
