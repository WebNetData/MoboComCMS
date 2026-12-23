import type { PackageManifest, StagedPermissionConflict } from '@/modules/packages/domain/format'
import type { ExtensionManifest } from '@/platform/extensions/contracts'
import { loadPackageFrom, readIndex, type PackageReader } from './persistence'

function codePluginPermissions(manifest: PackageManifest): string[] {
  if (manifest.runtime !== 'code' || manifest.kind !== 'plugin') return []
  const permissions = (manifest as unknown as Pick<ExtensionManifest, 'permissions'>).permissions
  return Array.isArray(permissions) ? permissions.map(permission => permission?.id).filter(id => typeof id === 'string') : []
}

/** These packages can coexist in storage, but cannot enter the same extension catalog with a shared permission ID. */
export async function stagedPermissionConflicts(manifest: PackageManifest, reader: PackageReader): Promise<StagedPermissionConflict[]> {
  const incoming = new Set(codePluginPermissions(manifest))
  if (!incoming.size) return []

  const conflicts: StagedPermissionConflict[] = []
  const { ids } = await readIndex(reader, true)
  for (const packageId of [...new Set(ids)].sort()) {
    if (packageId === manifest.id) continue
    const peer = await loadPackageFrom(packageId, reader)
    if (!peer || peer.codeStatus === 'applied') continue
    const permissionIds = [...new Set(codePluginPermissions(peer.manifest).filter(id => incoming.has(id)))].sort()
    if (permissionIds.length) conflicts.push({ packageId, permissionIds })
  }
  return conflicts
}
