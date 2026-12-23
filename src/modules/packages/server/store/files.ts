import { PackageError, parseManifest, type PackageManifest } from '@/modules/packages/domain/format'
import { normalizeField } from '@/modules/site/domain/components'
import type { StoredFile, StoredPackage } from '../store'

export const fileBytes = (file: StoredFile) => file.text !== undefined ? Buffer.byteLength(file.text) : Math.floor((file.base64?.length || 0) * 3 / 4)
export const totalBytes = (files: Record<string, StoredFile>) => Object.values(files).reduce((sum, file) => sum + fileBytes(file), 0)
export function fileText(pkg: StoredPackage, path: string) { return pkg.files[path]?.text ?? null }
export function fileBuffer(pkg: StoredPackage, path: string) {
  const file = pkg.files[path]
  if (!file) return null
  return file.text !== undefined ? Buffer.from(file.text, 'utf8') : Buffer.from(file.base64 || '', 'base64')
}

export function manifestFrom(files: Record<string, StoredFile>): PackageManifest {
  const source = files['manifest.json']?.text
  if (source === undefined) throw new PackageError('manifest.json is missing')
  let raw: unknown
  try { raw = JSON.parse(source) } catch (error) { throw new PackageError(`manifest.json is not valid JSON: ${error instanceof Error ? error.message : ''}`) }
  const manifest = parseManifest(raw, new Set(Object.keys(files)))
  assertPackageComponentFields(manifest)
  return manifest
}

/** Admission and activation validation. Legacy retained data keeps its
 * historical normalization when read until the manifest is corrected. */
export function assertPackageComponentFields(manifest: PackageManifest) {
  for (const component of manifest.components || []) {
    const keys = new Set<string>()
    for (const input of component.fields || []) {
      const field = normalizeField(input)
      if (!field) throw new PackageError(`Invalid field in component "${component.name}"`)
      if (keys.has(field.key)) throw new PackageError(`Duplicate field key "${field.key}" in component "${component.name}"`)
      keys.add(field.key)
    }
  }
}

export function settingDefaults(manifest: PackageManifest, current: Record<string, string> = {}) {
  return Object.fromEntries((manifest.settings || []).map(setting => [setting.key, current[setting.key] ?? setting.default ?? '']))
}
