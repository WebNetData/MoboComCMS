export const coreWebVitals = ['LCP', 'INP', 'CLS'] as const
export const vitalKinds = [...coreWebVitals, 'FCP', 'TTFB'] as const
export type CoreWebVital = typeof coreWebVitals[number]

export type VitalGroup = {
  locale: string
  section: string
  name: string
  metrics: Record<CoreWebVital, { count: number; p75: number | null }>
}

export function percentile(values: number[], p: number) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))]
}
