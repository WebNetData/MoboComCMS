export const PLATFORM_PRODUCT_SLUG = 'mobocom-core-magazine'

export type PlatformMonths = 1 | 12

export function isPlatformMonths(value: unknown): value is PlatformMonths {
  return value === 1 || value === 12
}

/** Calendar periods use UTC and end on the last day when the target month is shorter. */
export function platformPeriodEnd(from: Date, months: PlatformMonths) {
  const end = new Date(from)
  const day = end.getUTCDate()
  end.setUTCMonth(end.getUTCMonth() + months + 1, 0)
  end.setUTCDate(Math.min(day, end.getUTCDate()))
  return end
}
