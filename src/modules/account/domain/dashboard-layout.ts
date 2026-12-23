export const dashboardLayoutDefaults = {
  classic: {
    main: ['shortcuts', 'metrics', 'prompts'],
    cards: ['activity', 'community', 'orders', 'inbox', 'games', 'favorites'],
  },
  command: {
    main: ['metrics', 'panels', 'shortcuts'],
    cards: ['activity', 'inbox'],
  },
} as const

export type DashboardVariant = keyof typeof dashboardLayoutDefaults
export type DashboardZone = keyof typeof dashboardLayoutDefaults.classic
export type DashboardWidget = typeof dashboardLayoutDefaults[DashboardVariant][DashboardZone][number]
export type DashboardOrder = Record<DashboardZone, DashboardWidget[]>
export type DashboardLayout = {
  memberId: number
  orders: Record<DashboardVariant, DashboardOrder>
  revision: string | null
}

export const dashboardZones = ['main', 'cards'] as const
export const isDashboardVariant = (value: unknown): value is DashboardVariant =>
  typeof value === 'string' && Object.hasOwn(dashboardLayoutDefaults, value)

export const isDashboardRevision = (value: unknown): value is string | null =>
  value === null || (typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value))

export function normalizeDashboardOrder(variant: DashboardVariant, value: unknown, strict = false): DashboardOrder | null {
  if (strict && (!value || typeof value !== 'object' || Array.isArray(value))) return null
  const source = value as Partial<Record<DashboardZone, unknown>> | null
  const order: DashboardOrder = { main: [], cards: [] }
  for (const zone of dashboardZones) {
    const expected: readonly DashboardWidget[] = dashboardLayoutDefaults[variant][zone]
    const part = source?.[zone]
    if (strict && (!Array.isArray(part) || part.length > expected.length)) return null
    const known = Array.isArray(part)
      ? part.filter((id): id is DashboardWidget => expected.includes(id))
      : []
    if (strict && new Set(known).size !== (part as unknown[]).length) return null
    order[zone] = [...new Set([...known, ...expected])]
  }
  return order
}

export function readDashboardLayout(memberId: number, raw: string): DashboardLayout {
  let saved: { revision?: unknown; orders?: Partial<Record<DashboardVariant, unknown>> } | null = null
  try { saved = JSON.parse(raw) } catch { /* The default layout needs no stored preference. */ }
  return {
    memberId,
    revision: isDashboardRevision(saved?.revision) ? saved.revision : null,
    orders: {
      classic: normalizeDashboardOrder('classic', saved?.orders?.classic)!,
      command: normalizeDashboardOrder('command', saved?.orders?.command)!,
    },
  }
}
