import { PACKAGE_LIMITS, PackageError, isEditable, validPackagePath } from '@/modules/packages/domain/format'
import type { StoredPackage } from '../store'
import { savePackage, type PackageReader } from './persistence'
import { manifestFrom, settingDefaults, totalBytes } from './files'
import { syncSiteTheme } from './themes'
import { assertPackageIdle } from '@/modules/packages/domain/apply-operation'
import { assertPackageCompatibility, type PackageCompatibilityReader } from '../compatibility'
import { getSiteConfigFrom } from '@/modules/site/config/store'
import { assertThemeScopeUnchanged, themeDesign } from './theme-design'
import { assertSectionChild } from '../section-themes'

export function assertPackageEditableTextPath(pkg: StoredPackage, path: string) {
  if (pkg.manifest.design?.distribution === 'repository') throw new PackageError('برای تغییر قالب امضاشده، نسخهٔ تازه را از مخزن نصب کنید.')
  if (!validPackagePath(path, pkg.manifest.runtime) || !isEditable(path)) throw new PackageError(`"${path}" cannot be edited here`)
}

function assertEditableFile(pkg: StoredPackage, path: string, content: string) {
  assertPackageIdle(pkg)
  assertPackageEditableTextPath(pkg, path)
  if (content.length > PACKAGE_LIMITS.maxTextFileChars) throw new PackageError('the file is too long')
}

async function prepareFileEdit(reader: PackageCompatibilityReader, pkg: StoredPackage, path: string, content: string) {
  const files = { ...pkg.files, [path]: { text: content } }
  if (Object.keys(files).length > PACKAGE_LIMITS.maxEntries || totalBytes(files) > PACKAGE_LIMITS.maxTotalBytes) throw new PackageError('the package would exceed its size limit')
  const manifest = manifestFrom(files)
  if (manifest.id !== pkg.manifest.id) throw new PackageError('the package id cannot be changed in the editor; export and upload a copy instead')
  if (manifest.kind !== pkg.manifest.kind || manifest.runtime !== pkg.manifest.runtime) throw new PackageError('"kind" and "runtime" cannot be changed in the editor')
  assertThemeScopeUnchanged(pkg.manifest, manifest)
  await assertPackageCompatibility(manifest, reader, pkg.enabled || manifest.kind === 'theme' && (await getSiteConfigFrom(reader, true)).themeId === manifest.id)
  const childTheme = path === 'manifest.json' ? await assertSectionChild(manifest, reader) : undefined
  return { files, manifest, childTheme }
}

export async function inspectManifestDraft(reader: PackageCompatibilityReader, pkg: StoredPackage, content: string) {
  assertEditableFile(pkg, 'manifest.json', content)
  const { manifest, childTheme } = await prepareFileEdit(reader, pkg, 'manifest.json', content)
  const design = manifest.design
  if (childTheme) return { palette: childTheme }
  if (design?.sectionParent !== undefined) return { palette: null }
  return { palette: design?.sectionTarget ? themeDesign(manifest, design) : null }
}

/** Create or change one text file; manifest edits are validated before they are saved. */
export async function writeFile(reader: PackageCompatibilityReader, pkg: StoredPackage, path: string, content: string, actor: string) {
  assertEditableFile(pkg, path, content)
  const previous = pkg.files[path]?.text ?? null
  if (previous === content) return pkg
  const { files, manifest } = await prepareFileEdit(reader, pkg, path, content)
  pkg.files = files
  pkg.manifest = manifest
  if (manifest.solutionPack) pkg.enabled = false
  pkg.settings = settingDefaults(manifest, pkg.settings)
  pkg.updatedAt = new Date().toISOString()
  pkg.revisions = [{ at: pkg.updatedAt, path, content: previous, actor, note: previous === null ? 'created' : 'edited' }, ...pkg.revisions].slice(0, PACKAGE_LIMITS.maxRevisions)
  if (pkg.manifest.runtime === 'code') pkg.codeStatus = 'staged'
  if (manifest.kind === 'theme' && manifest.runtime === 'declarative') await syncSiteTheme(reader, manifest)
  await savePackage(reader, pkg)
  return pkg
}

export async function deleteFile(reader: PackageReader, pkg: StoredPackage, path: string, actor: string) {
  assertPackageIdle(pkg)
  if (pkg.manifest.design?.distribution === 'repository') throw new PackageError('برای تغییر قالب امضاشده، نسخهٔ تازه را از مخزن نصب کنید.')
  if (path === 'manifest.json') throw new PackageError('manifest.json cannot be deleted')
  const file = pkg.files[path]
  if (!file) throw new PackageError(`"${path}" does not exist`)
  const files = { ...pkg.files }
  delete files[path]
  manifestFrom(files) // refuses to drop a file the manifest still references
  pkg.files = files
  pkg.updatedAt = new Date().toISOString()
  pkg.revisions = [{ at: pkg.updatedAt, path, content: file.text ?? null, actor, note: 'deleted' }, ...pkg.revisions].slice(0, PACKAGE_LIMITS.maxRevisions)
  if (pkg.manifest.runtime === 'code') pkg.codeStatus = 'staged'
  await savePackage(reader, pkg)
  return pkg
}
