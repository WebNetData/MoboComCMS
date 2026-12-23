import type { HostingDriver } from '@/modules/hosting/server/drivers/contract'
import type { RecoveryInventory } from '@/modules/hosting/domain/recovery'

export type CloudAction =
  | 'CREATE'
  | 'SUSPEND'
  | 'UNSUSPEND'
  | 'TERMINATE'
  | 'START'
  | 'STOP'
  | 'SHUTDOWN'
  | 'REBOOT'
  | 'SNAPSHOT'
  | 'ENABLE_BACKUP'
  | 'RESTORE_BACKUP'
  | 'SYNC_PLAN'
  | 'REGISTER'
  | 'SET_NAMESERVERS'
  | 'RENEW'
export const isStaffMaintenanceCommand = (command: string) => ['SNAPSHOT', 'ENABLE_BACKUP', 'SYNC_PLAN', 'RESTORE_BACKUP'].includes(command)
export type RegistrarContact = {
  firstName: string
  lastName: string
  organization?: string
  email: string
  phone: string
  street: string
  city: string
  postalCode: string
  state?: string
  country: string
}
/** Encrypted and persisted by Hosting before an external write. Never a browser DTO. */
export type ResourceReading = {
  status:string
  metrics?: import('@/modules/hosting/domain/resource-usage').ResourceMetrics
  includedTraffic?: import('@/modules/hosting/domain/resource-usage').IncludedTraffic
  accountTraffic?: import('@/modules/hosting/domain/resource-usage').AccountTraffic
  capacityPercent?: { memory?: number; disk?: number }
  plan?:string
  memoryMB?:number
  cpu?:number
  uptimeSeconds?:number
  snapshots?:number
  automaticBackup?:boolean
  reverseDns?:string
  expiresAt?:string
  diskUsed?:string
  diskLimit?:string
  nameservers?:string[]
}

export type CloudOperationInput = {
  observe?:boolean
  recoverySnapshotPage?: number
  metricsOnly?: boolean
  operationId: string
  action: CloudAction
  namespace: string
  resourceName: string
  name: string
  serviceId?: number
  domainId?: number
  resourceId?: string
  restoreImageId?: string
  restoreBackupSession?: string
  restoreKeepStopped?: true
  plan?: string
  username?: string
  password?: string
  email?: string
  years?: number
  nameservers?: string[]
  contact?: RegistrarContact
  config: Record<string, unknown>
  stage?: string
  state?: Record<string, string | number | boolean | null>
}
export type CloudOperationResult = {
  reading?:ResourceReading
  recovery?: RecoveryInventory
  state: 'DONE' | 'PENDING' | 'NEXT' | 'FAILED' | 'UNKNOWN'
  code: string
  reference?: string
  resourceId?: string
  data?: {
    ipv4?: string
    ipv6?: string
    username?: string
    password?: string
    panelUrl?: string
    expiresAt?: string
    nameservers?: string[]
    powerState?: 'RUNNING' | 'STOPPED'
  }
  next?: { stage: string; state?: Record<string, string | number | boolean | null> }
}
/** Each perform is a claimed write phase; inspection must be read-only.
 * NEXT asks the owner to persist a new phase before dispatch. UNKNOWN never
 * causes an automatic repeated write; caller may only inspect its frozen input.
 */
export interface CloudOperationsDriver extends HostingDriver {
  performOperation(input: CloudOperationInput): Promise<CloudOperationResult>
  inspectOperation(input: CloudOperationInput, reference: string): Promise<CloudOperationResult>
}
export function hasCloudOperations(driver: HostingDriver): driver is CloudOperationsDriver {
  const candidate = driver as Partial<CloudOperationsDriver>
  return typeof candidate.performOperation === 'function' && typeof candidate.inspectOperation === 'function'
}
