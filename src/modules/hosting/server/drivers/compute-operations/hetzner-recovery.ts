import { recoveryImageId, type RecoveryImage, type RecoveryInventory } from '@/modules/hosting/domain/recovery'
import type { CloudOperationInput, CloudOperationResult } from '../operations'

type Server = {
  id: number
  status: string
  locked?: boolean
  protection?: { rebuild?: boolean }
  primary_disk_size?: number
  server_type?: { architecture?: string }
}
type Image = {
  id?: number
  type?: string
  status?: string
  created?: string
  created_from?: { id?: number } | null
  bound_to?: number | null
  disk_size?: number
  architecture?: string
  deleted?: string | null
}
type Action = {
  id?: number
  command?: string
  status?: string
  resources?: { type: string; id: number }[]
}
type Reply = {
  image?: Image
  images?: Image[]
  action?: Action
  meta?: { pagination?: { next_page?: number | null } }
}
type Call = (path: string, method?: 'GET' | 'POST', body?: unknown) => Promise<Reply>
const uncertain = (): CloudOperationResult => ({ state: 'UNKNOWN', code: 'RESTORE_RESULT_UNKNOWN' })

function readiness(server: Server): RecoveryInventory['readiness'] {
  if (server.protection?.rebuild === true) return 'protected'
  if (server.locked !== false || server.protection?.rebuild !== false) return 'unavailable'
  if (server.status === 'running') return 'server-on'
  return server.status === 'off' ? 'ready' : 'unavailable'
}

function eligibleImage(server: Server, image: Image): RecoveryImage | null {
  const kind = image.type
  const id = String(image.id)
  if (!recoveryImageId(id) || image.status !== 'available' || image.deleted || !image.created ||
      !Number.isFinite(Date.parse(image.created)) || !image.architecture ||
      image.architecture !== server.server_type?.architecture || typeof image.disk_size !== 'number' ||
      !(image.disk_size > 0 && image.disk_size <= (server.primary_disk_size ?? 0))) return null
  if (kind === 'backup' && image.bound_to === server.id || kind === 'snapshot' && image.created_from?.id === server.id)
    return { id, kind, createdAt: new Date(image.created).toISOString() }
  return null
}

export async function hetznerRecoveryInventory(call: Call, server: Server, snapshotPage: number): Promise<RecoveryInventory> {
  async function read(kind: RecoveryImage['kind']) {
    const params = new URLSearchParams({ type: kind, status: 'available', sort: 'created:desc', per_page: '30' })
    if (kind === 'backup') params.set('bound_to', String(server.id))
    else params.set('page', String(snapshotPage))
    const page = await call('/images?' + params)
    if (!Array.isArray(page.images)) throw Error('IMAGE_LIST_INVALID')
    return { images: page.images.flatMap(item => eligibleImage(server, item) ?? []), next: page.meta?.pagination?.next_page }
  }
  const [backups, snapshots] = await Promise.all([read('backup'), read('snapshot')])
  return {
    images: [...backups.images, ...snapshots.images].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    snapshotPage, hasOlderSnapshots: snapshots.next === snapshotPage + 1, readiness: readiness(server),
  }
}

function isBoundAction(
  action: Action | undefined,
  command: 'rebuild_server' | 'shutdown_server',
  serverId: number,
  reference?: string,
): action is Action & { id: number } {
  return !!action && recoveryImageId(String(action.id)) && (!reference || String(action.id) === reference) &&
    action.command === command && Array.isArray(action.resources) &&
    action.resources.some(resource => resource.id === serverId && resource.type === 'server')
}

const STOP_STAGE = 'RESTORE_KEEP_STOPPED'
const confirmed = (resourceId: string, powerState: 'RUNNING' | 'STOPPED'): CloudOperationResult =>
  ({ state: 'DONE', code: 'RESTORE_CONFIRMED', resourceId, data: { powerState } })

export async function hetznerRestoreOperation(
  call: Call,
  server: Server,
  input: CloudOperationInput,
  inspect: boolean,
  reference: string,
  readOwnedServer: () => Promise<Server | null>,
): Promise<CloudOperationResult> {
  const { restoreImageId: imageId, restoreKeepStopped, stage } = input
  const resourceId = String(server.id)
  const base = '/servers/' + resourceId + '/actions/'
  if (stage === STOP_STAGE) {
    const rebuildReference = input.state?.rebuildReference
    if (!restoreKeepStopped || !recoveryImageId(rebuildReference)) return uncertain()
    const { action: rebuild } = await call(base + rebuildReference)
    if (!isBoundAction(rebuild, 'rebuild_server', server.id, rebuildReference) || rebuild.status !== 'success') return uncertain()

    let shutdownAccepted = false
    if (inspect && reference) {
      if (!recoveryImageId(reference)) return uncertain()
      const { action } = await call(base + reference)
      if (!isBoundAction(action, 'shutdown_server', server.id, reference)) return uncertain()
      if (action.status === 'running') return { state: 'PENDING', code: 'RESTORE_SHUTDOWN_PENDING', reference }
      if (action.status !== 'success' && action.status !== 'error') return uncertain()
      shutdownAccepted = action.status === 'success'
    }

    const current = await readOwnedServer()
    if (current?.status === 'off') return confirmed(resourceId, 'STOPPED')
    if (shutdownAccepted && current?.status === 'running')
      return { state: 'PENDING', code: 'RESTORE_SHUTDOWN_PENDING', reference }
    if (inspect || current?.status !== 'running' || current.locked !== false) return uncertain()

    try {
      const { action } = await call(base + 'shutdown', 'POST')
      return isBoundAction(action, 'shutdown_server', server.id)
        ? { state: 'PENDING', code: 'RESTORE_SHUTDOWN_PENDING', reference: String(action.id) }
        : uncertain()
    } catch { return uncertain() }
  }
  if (stage !== undefined) return uncertain()

  if (inspect) {
    if (!recoveryImageId(reference)) return uncertain()
    const { action } = await call(base + reference)
    if (!isBoundAction(action, 'rebuild_server', server.id, reference) || action.status === 'error') return uncertain()
    if (action.status === 'running') return { state: 'PENDING', code: 'RESTORE_IN_PROGRESS', reference }
    if (action.status !== 'success') return uncertain()
    const current = await readOwnedServer()
    if (current?.status === 'off') return confirmed(resourceId, 'STOPPED')
    if (current?.status !== 'running') return uncertain()
    if (!restoreKeepStopped) return confirmed(resourceId, 'RUNNING')
    if (current.locked !== false) return { state: 'PENDING', code: 'RESTORE_IN_PROGRESS', reference }
    return { state: 'NEXT', code: 'RESTORE_KEEP_STOPPED', next: { stage: STOP_STAGE, state: { rebuildReference: reference } } }
  }
  if (!recoveryImageId(imageId)) return { state: 'FAILED', code: 'RESTORE_IMAGE_INVALID' }
  const ready = readiness(server)
  if (ready !== 'ready') return { state: 'FAILED', code: ready === 'server-on' ? 'SERVER_MUST_BE_OFF' : 'RESTORE_SERVER_UNAVAILABLE' }
  const { image } = await call('/images/' + imageId)
  if (!image || String(image.id) !== imageId || !eligibleImage(server, image)) return { state: 'FAILED', code: 'RESTORE_IMAGE_INELIGIBLE' }
  try {
    const { action } = await call(base + 'rebuild', 'POST', { image: Number(imageId) })
    return isBoundAction(action, 'rebuild_server', server.id)
      ? { state: 'PENDING', code: 'RESTORE_IN_PROGRESS', reference: String(action.id), resourceId } : uncertain()
  } catch { return uncertain() }
}
