export const recoveryActionLabel = 'بازیابی سرویس'

export type RecoveryImage = { id: string; kind: 'backup' | 'snapshot'; createdAt: string }
export type RecoveryInventory = {
  images: RecoveryImage[]
  snapshotPage: number
  hasOlderSnapshots: boolean
  readiness: 'ready' | 'server-on' | 'protected' | 'unavailable'
  archivesUnavailable?: boolean
}

export function recoveryImageId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9][0-9]{0,15}$/.test(value) && Number.isSafeInteger(Number(value))
}

export function proxmoxSnapshotId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
}

export const proxmoxSnapshotName = (id: string) => 'mc' + id.replace(/-/g, '').slice(0, 28)

export function proxmoxArchiveId(value: unknown): value is string {
  return typeof value === 'string' && /^pve-archive-[a-f0-9]{64}$/.test(value)
}

export function whmBackupSessionId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9]{12,128}$/.test(value)
}

export function recoveryBindingSupported(driver: string, resourceId: string, cycle: string, powerState: string, operator?: string) {
  if (driver === 'CPANEL') return operator === 'root' && cycle !== 'HOURLY' && /^mc[0-9][a-z0-9]{2,13}$/.test(resourceId)
  if (!recoveryImageId(resourceId) || (cycle === 'HOURLY' && powerState !== 'STOPPED')) return false
  return driver === 'HETZNER_CLOUD' || (driver === 'PROXMOX' && /^[1-9][0-9]{2,8}$/.test(resourceId))
}

export function recoveryTargetId(driver: string, value: unknown): value is string {
  if (driver === 'PROXMOX') return proxmoxSnapshotId(value) || proxmoxArchiveId(value)
  if (driver === 'CPANEL') return proxmoxSnapshotId(value)
  return driver === 'HETZNER_CLOUD' && recoveryImageId(value)
}
