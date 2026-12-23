import { proxmoxArchiveId, proxmoxSnapshotId, proxmoxSnapshotName, type RecoveryImage, type RecoveryInventory } from '@/modules/hosting/domain/recovery'
import type { CloudOperationResult } from '../operations'
import { listProxmoxArchives, verifyProxmoxArchive, type ProxmoxArchiveGuest, type ProxmoxRecoveryCall } from './proxmox-archive'

type Config = { description?: unknown; lock?: unknown; protection?: unknown; template?: unknown }
type Snapshot = { name?: string; description?: string; parent?: string; snaptime?: number; snapstate?: string; vmstate?: boolean | number }
type Task = { upid?: string; id?: string | number; node?: string; type?: string; status?: string; exitstatus?: string }
type Guest = ProxmoxArchiveGuest & { prefix: string; config: Config }
type RecoveryTask = 'qmrestore' | 'qmrollback'
const uncertain = (): CloudOperationResult => ({ state: 'UNKNOWN', code: 'RESTORE_RESULT_UNKNOWN' })
const pageSize = 30

async function listSnapshots(call: ProxmoxRecoveryCall, guest: Guest): Promise<Snapshot[]> {
  const rows = await call(guest.prefix + '/snapshot')
  if (!Array.isArray(rows)) throw Error('PVE_SNAPSHOT_LIST')
  const snapshots = rows.filter(row => row && typeof row.name === 'string')
  if (new Set(snapshots.map(row => row.name)).size !== snapshots.length) throw Error('PVE_SNAPSHOT_LIST')
  return snapshots
}

function eligible(snapshot: Snapshot): RecoveryImage | null {
  const id = snapshot.description
  if (!proxmoxSnapshotId(id) || snapshot.name !== proxmoxSnapshotName(id) || snapshot.snapstate ||
      !(snapshot.vmstate === 0 || snapshot.vmstate === false) || typeof snapshot.snaptime !== 'number' ||
      !Number.isSafeInteger(snapshot.snaptime) || snapshot.snaptime <= 0) return null
  const stamp = new Date(snapshot.snaptime * 1000)
  return Number.isFinite(stamp.getTime()) ? { id, kind: 'snapshot', createdAt: stamp.toISOString() } : null
}

async function readiness(call: ProxmoxRecoveryCall, guest: Guest): Promise<RecoveryInventory['readiness']> {
  if (guest.config.protection) return 'protected'
  if (guest.config.lock || guest.config.template) return 'unavailable'
  const status = await call(guest.prefix + '/status/current') as { status?: string } | null
  if (status?.status === 'running') return 'server-on'
  return status?.status === 'stopped' ? 'ready' : 'unavailable'
}

export async function proxmoxRecoveryInventory(call: ProxmoxRecoveryCall, guest: Guest, snapshotPage: number): Promise<RecoveryInventory> {
  const [snapshots, state, { archives, unavailable }] = await Promise.all([
    listSnapshots(call, guest), readiness(call, guest), listProxmoxArchives(call, guest),
  ])
  const byId = new Map(archives.map(archive => [archive.image.id, archive]))
  const versions = [...snapshots.flatMap(row => eligible(row) ?? []), ...archives.map(archive => archive.image)]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
  const end = snapshotPage * pageSize
  const page = await Promise.allSettled(versions.slice(end - pageSize, end).map(async image => {
    const archive = byId.get(image.id)
    if (!archive || await verifyProxmoxArchive(call, guest, archive)) return image
    return null
  }))
  return {
    images: page.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []),
    snapshotPage, hasOlderSnapshots: versions.length > end, readiness: state,
    ...(unavailable || page.some(item => item.status === 'rejected') ? { archivesUnavailable: true } : {}),
  }
}

function isRecoveryTask(reference: unknown, guest: Guest, type: RecoveryTask): reference is string {
  if (typeof reference !== 'string' || reference.length > 512) return false
  const fields = /^UPID:([A-Za-z0-9_-]+):[0-9a-f]{8}:[0-9a-f]{8,9}:[0-9a-f]{8}:(qmrollback|qmrestore):([1-9][0-9]*):[^:/\s]+:$/i.exec(reference)
  return !!fields && fields[1] === guest.node && fields[2] === type && fields[3] === String(guest.vmid)
}

export async function proxmoxRestoreOperation(call: ProxmoxRecoveryCall, guest: Guest, imageId: unknown, inspect: boolean, reference: string): Promise<CloudOperationResult> {
  const snapshot = proxmoxSnapshotId(imageId)
  if (!snapshot && !proxmoxArchiveId(imageId)) return inspect ? uncertain() : { state: 'FAILED', code: 'RESTORE_IMAGE_INVALID' }
  const name = snapshot ? proxmoxSnapshotName(imageId) : null
  const taskType = snapshot ? 'qmrollback' : 'qmrestore'
  const resourceId = String(guest.vmid)
  if (inspect) {
    if (!isRecoveryTask(reference, guest, taskType)) return uncertain()
    const task = await call('/nodes/' + encodeURIComponent(guest.node) + '/tasks/' + encodeURIComponent(reference) + '/status') as Task | null
    if (!task || task.upid !== reference || task.node !== guest.node || task.type !== taskType || String(task.id) !== resourceId) return uncertain()
    if (task.status === 'running') return { state: 'PENDING', code: 'RESTORE_IN_PROGRESS', reference }
    if (task.status !== 'stopped' || task.exitstatus !== 'OK') return uncertain()
    const [rows, current] = await Promise.all([
      name ? listSnapshots(call, guest) : [], call(guest.prefix + '/status/current') as Promise<{ status?: string } | null>,
    ])
    if (current?.status !== 'stopped' || (!name && guest.config.lock) || (name && (
      !rows.some(row => row.name === 'current' && row.parent === name) || !rows.some(row => eligible(row)?.id === imageId)
    ))) return uncertain()
    return { state: 'DONE', code: 'RESTORE_CONFIRMED', resourceId, data: { powerState: 'STOPPED' } }
  }

  const state = await readiness(call, guest)
  if (state !== 'ready') return { state: 'FAILED', code: state === 'server-on' ? 'SERVER_MUST_BE_OFF' : 'RESTORE_SERVER_UNAVAILABLE' }
  let path: string
  let fields: Record<string, string>
  if (name) {
    const rows = await listSnapshots(call, guest)
    if (!rows.some(row => eligible(row)?.id === imageId)) return { state: 'FAILED', code: 'RESTORE_IMAGE_INELIGIBLE' }
    path = guest.prefix + '/snapshot/' + encodeURIComponent(name) + '/rollback'
    fields = { start: '0' }
  } else {
    const { archives } = await listProxmoxArchives(call, guest)
    const archive = archives.find(item => item.image.id === imageId)
    if (!archive || !await verifyProxmoxArchive(call, guest, archive)) return { state: 'FAILED', code: 'RESTORE_IMAGE_INELIGIBLE' }
    const config = await call(guest.prefix + '/config') as Config | null
    if (!config || config.description !== guest.namespace || await readiness(call, { ...guest, config }) !== 'ready')
      return { state: 'FAILED', code: 'RESTORE_SERVER_UNAVAILABLE' }
    path = '/nodes/' + encodeURIComponent(guest.node) + '/qemu'
    fields = { vmid: resourceId, archive: archive.volume, force: '1', start: '0' }
  }
  try {
    const task = await call(path, 'POST', fields)
    return isRecoveryTask(task, guest, taskType)
      ? { state: 'PENDING', code: 'RESTORE_IN_PROGRESS', reference: task, resourceId } : uncertain()
  } catch { return uncertain() }
}
