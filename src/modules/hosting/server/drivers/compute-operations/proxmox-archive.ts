import { createHash } from 'node:crypto'
import type { RecoveryImage } from '@/modules/hosting/domain/recovery'

export type ProxmoxRecoveryCall = (path: string, method?: 'GET' | 'POST', fields?: Record<string, string>) => Promise<unknown>
export type ProxmoxArchiveGuest = { node: string; vmid: number; namespace: string; resourceName: string }

type Archive = { image: RecoveryImage; volume: string }
type VolumeRow = { volid?: unknown; vmid?: unknown; ctime?: unknown; size?: unknown }
export async function listProxmoxArchives(call: ProxmoxRecoveryCall, guest: ProxmoxArchiveGuest) {
  const path = '/nodes/' + encodeURIComponent(guest.node)
  const empty = { archives: [] as Archive[], unavailable: true }
  const result = await call(path + '/storage?content=backup&enabled=1').catch(() => null)
  if (!Array.isArray(result)) return empty
  const stores = result.filter(row => (row?.active === 1 || row?.active === true) &&
    typeof row.storage === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(row.storage))
  const selected = [...new Set<string>(stores.map(row => row.storage))]
  if (selected.length > 12) return empty
  const batches = await Promise.all(selected.map(async storage => {
    const data = await call(path + '/storage/' + encodeURIComponent(storage) + '/content?content=backup&vmid=' + guest.vmid)
      .catch(() => null)
    if (!Array.isArray(data)) return empty
    const file = new RegExp('^backup/vzdump-qemu-' + guest.vmid +
      '-[0-9]{4}_[0-9]{2}_[0-9]{2}-[0-9]{2}_[0-9]{2}_[0-9]{2}\\.vma(?:\\.(?:zst|lzo|gz))?$')
    const pbs = new RegExp('^backup/vm/' + guest.vmid + '/[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$')
    const prefix = storage + ':'
    const volumes = new Map<string, Archive>()
    const duplicates = new Set<string>()
    for (const row of data as (VolumeRow | null)[]) {
      if (!row || row.vmid !== guest.vmid || typeof row.ctime !== 'number' || !Number.isSafeInteger(row.ctime) ||
          row.ctime <= 0 || typeof row.volid !== 'string' || !row.volid.startsWith(prefix)) continue
      const suffix = row.volid.slice(prefix.length)
      if (!file.test(suffix) && !pbs.test(suffix)) continue
      const stamp = new Date(row.ctime * 1_000)
      if (!Number.isFinite(stamp.getTime())) continue
      const volume = row.volid
      if (volumes.has(volume)) duplicates.add(volume)
      const id = 'pve-archive-' + createHash('sha256')
        .update(JSON.stringify([guest.namespace, volume, row.ctime, row.size ?? null])).digest('hex')
      volumes.set(volume, { volume, image: { id, kind: 'backup', createdAt: stamp.toISOString() } })
    }
    return { archives: [...volumes.values()].filter(item => !duplicates.has(item.volume)), unavailable: duplicates.size > 0 }
  }))
  return { archives: batches.flatMap(batch => batch.archives), unavailable: batches.some(batch => batch.unavailable) }
}

export async function verifyProxmoxArchive(call: ProxmoxRecoveryCall, guest: ProxmoxArchiveGuest, archive: Archive) {
  const path = '/nodes/' + encodeURIComponent(guest.node) + '/vzdump/extractconfig?' +
    new URLSearchParams({ volume: archive.volume })
  const raw = await call(path)
  if (typeof raw !== 'string' || raw.length > 128_000) return false
  // PVE writes the active description as comments. Later sections can describe a different snapshot.
  const lines = raw.split(/\r?\n/)
  const section = lines.findIndex(line => line.startsWith('['))
  const active = section === -1 ? lines : lines.slice(0, section)
  const descriptions = active.filter(line => line.startsWith('#') || line.startsWith('description:'))
  const names = active.filter(line => line.startsWith('name:'))
  return descriptions.length === 1 && descriptions[0] === '#' + guest.namespace &&
    names.length === 1 && names[0] === 'name: ' + guest.resourceName &&
    active.every(line => !line.startsWith('template:') || line === 'template: 0')
}
