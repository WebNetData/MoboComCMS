import type { Prisma } from '@prisma/client'
import { extensionCatalog } from '@/extensions/generated/catalog'
import { assertUniqueExtensionIds, assertValidExtensionManifest, type ExtensionManifest } from '@/platform/extensions/contracts'
import { compatibilityIssue } from '@/platform/extensions/compatibility'
import { coreVersion } from '@/platform/extensions/version'
import { PackageError, PackageCompatibilityError, parseManifest, type PackageManifest } from '@/modules/packages/domain/format'
import type { ExtensionPublicState } from '@/platform/extensions/contracts'
import { COMPONENTS_KEY, normalizeLibrary, packageComponentId } from '@/modules/site/domain/components'
import { db } from '@/platform/database/prisma'
import { referencedBuilderComponentIds } from '@/modules/site/server/builder'
import { packageComponentOwners } from './store/persistence'

export type PackageCompatibilityReader = Pick<Prisma.TransactionClient, 'setting' | 'contentRevision'>
import { assertPackageComponentFields } from './store/files'

/** Component IDs are persisted in existing pages. Reserve the IDs across
 * retained packages as well as installed packages so an old page cannot
 * resolve to a different package when either package is restored. */
async function assertPackageComponentIds(manifest: PackageManifest, reader: PackageCompatibilityReader = db) {
  if (manifest.runtime !== 'declarative' || !manifest.components?.length) return
  const incoming = new Map<string, string>()
  for (const component of manifest.components) {
    const id = packageComponentId(manifest.id, component.name)
    if (incoming.has(id)) throw new PackageCompatibilityError(
      `Component identity conflict: ${manifest.id}/${incoming.get(id)} and ${manifest.id}/${component.name}`,
    )
    incoming.set(id, component.name)
  }
  const owners = await packageComponentOwners(reader)
  const libraryRow = await reader.setting.findUnique({ where: { key: COMPONENTS_KEY } })
  let customIds: Set<string>
  try {
    const stored: unknown = libraryRow ? JSON.parse(libraryRow.value) : {}
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) throw new Error('library shape')
    if ('components' in stored && !Array.isArray(stored.components)) throw new Error('component list')
    customIds = new Set(normalizeLibrary(stored).components.map(component => component.id))
  } catch {
    throw new PackageCompatibilityError('The stored component library needs review before installing package components.')
  }
  for (const [id, name] of incoming) {
    if (customIds.has(id)) throw new PackageCompatibilityError(
      `Component identity conflict: ${manifest.id}/${name} and custom component ${id}`,
    )
    const conflict = owners.get(id)?.find(owner => owner.packageId !== manifest.id || owner.name !== name)
    if (conflict) throw new PackageCompatibilityError(
      `Component identity conflict: ${manifest.id}/${name} and ${conflict.packageId}/${conflict.name}`,
    )
  }
  const unclaimed = new Set([...incoming.keys()].filter(id => !owners.has(id)))
  const [reference] = await referencedBuilderComponentIds(reader, unclaimed)
  if (reference) throw new PackageCompatibilityError(
    `Component identity conflict: ${manifest.id}/${incoming.get(reference)} matches an unowned saved design reference (${reference}).`,
  )
}

export function publicPackageCompatible(pkg: { manifest: PackageManifest; files: Record<string, unknown> }, runtime: Readonly<Record<string, ExtensionPublicState>>) {
  try {
    const manifest = parseManifest(pkg.manifest, new Set(Object.keys(pkg.files)))
    return !compatibilityIssue(manifest, extensionCatalog, coreVersion) && (manifest.requires || []).every(id => runtime[id]?.enabled === true)
  } catch (error) { if (error instanceof PackageError) return false; throw error }
}

export async function assertPackageCompatibility(manifest: PackageManifest, reader?: PackageCompatibilityReader, activating = false) {
  const issue = compatibilityIssue(manifest, extensionCatalog, coreVersion)
  if (issue) throw new PackageCompatibilityError(issue)
  await assertPackageComponentIds(manifest, reader)
  if (manifest.runtime === 'code') {
    try { assertValidExtensionManifest(manifest as unknown as ExtensionManifest) }
    catch (error) { throw new PackageError(error instanceof Error ? error.message : 'invalid extension contract') }
  }
  if (manifest.runtime === 'code' && manifest.kind === 'plugin') {
    try { assertUniqueExtensionIds([...extensionCatalog.filter(item => item.id !== manifest.id), manifest as unknown as ExtensionManifest]) }
    catch (error) { throw new PackageError(error instanceof Error ? error.message : 'invalid extension contract') }
  }
  if (activating && manifest.requires?.length) {
    const { getExtensionState } = await import('@/extensions/server/state')
    for (const dependency of manifest.requires) {
    if (!(await getExtensionState(dependency, [], reader, true)).enabled) throw new PackageCompatibilityError(`ابتدا ماژول «${dependency}» را فعال کنید`)
    }
  }
}

/** Stored manifests from previous releases must pass the same current parser. */
export async function assertStoredPackageCompatibility(pkg: { manifest: PackageManifest; files: Record<string, unknown> }, reader?: PackageCompatibilityReader, activating = false) {
  const manifest = parseManifest(pkg.manifest, new Set(Object.keys(pkg.files)))
  assertPackageComponentFields(manifest)
  await assertPackageCompatibility(manifest, reader, activating)
}
