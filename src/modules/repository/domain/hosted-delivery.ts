export type HostedDeliveryView = {
  activeSite: string | null
  activeAt: string | null
  delivered: { site: string; at: string } | null
  canConfirm: boolean
}

export function isHostedDeliveryView(value: unknown): value is HostedDeliveryView {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  if (typeof record.canConfirm !== 'boolean' || (record.activeSite !== null && typeof record.activeSite !== 'string') ||
      (record.activeAt !== null && (typeof record.activeAt !== 'string' || !Number.isFinite(Date.parse(record.activeAt))))) return false
  if (record.delivered === null) return true
  if (typeof record.delivered !== 'object' || record.delivered === null) return false
  const delivered = record.delivered as Record<string, unknown>
  return typeof delivered.site === 'string' && typeof delivered.at === 'string' && Number.isFinite(Date.parse(delivered.at))
}
