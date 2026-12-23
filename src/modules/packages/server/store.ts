import { extensionCatalog } from '@/extensions/generated/catalog'
import { createHash } from 'node:crypto'
import { codeThemeCatalog } from '@/themes/generated/catalog'
import { bundledThemeCatalog } from '@/themes/registry'
import type { Prisma } from '@prisma/client'
import { assertPackageIdle, type CodeApplyOperation } from '@/modules/packages/domain/apply-operation'
import { assertPackageCompatibility, assertStoredPackageCompatibility } from './compatibility'
import { getSiteConfig, getSiteConfigFrom } from '@/modules/site/config/store'
import { readZip, writeZip, ZipError } from '@/modules/packages/domain/zip'
import type { SolutionApplyReceipt } from '@/modules/packages/domain/solution-receipt'
import { archiveTrial, type ArchiveTrialLocale } from '@/modules/packages/domain/archive-trial'
import { isSectionRepositoryReceipt, type SectionRepositoryReceipt } from '@/modules/repository/domain/section-release'
import {
  PACKAGE_LIMITS, PackageError, isEditable, isTextFile, normalizeEntries, validPackagePath,
  type PackageManifest, type SectionPaletteOverrides, type StagedPermissionConflict,
} from '@/modules/packages/domain/format'

// Uploaded packages live in namespaced Setting rows, like extension state:
//   package.<id>.v1     → manifest, files, activation, settings, revisions
//   packages.index.v1   → installed ids + a revision counter that lets the
//                          public runtime cache rendered output between edits.

export interface StoredFile { text?: string; base64?: string }
export interface PackageRevision { at: string; path: string; content: string | null; actor: string; note: string }
export interface StoredPackage {
  manifest: PackageManifest
  files: Record<string, StoredFile>
  enabled: boolean
  settings: Record<string, string>
  installedAt: string
  updatedAt: string
  /** Retained uninstall: bytes/settings/history stay private; ordinary readers return null. */
  uninstalledAt?: string
  revisions: PackageRevision[]
  /** Names previously admitted for this package, including retired components. */
  componentNames?: string[]
  /** Code packages: 'staged' until applied to the source tree and rebuilt. */
  codeStatus?: 'staged' | 'applied'
  codeApply?: CodeApplyOperation
  solutionApply?: SolutionApplyReceipt
  /** Set by the host after admitting a Section palette. */
  sectionThemeSource?: 'local-zip' | SectionRepositoryReceipt
}
export interface PackageSummary {
  id: string
  manifest: PackageManifest
  enabled: boolean
  settings: Record<string, string>
  files: { path: string; bytes: number; editable: boolean }[]
  bytes: number
  installedAt: string
  updatedAt: string
  uninstalledAt?: string
  revisions: number
  codeStatus?: StoredPackage['codeStatus']
  active?: boolean
  codeApply?: Pick<CodeApplyOperation, 'id' | 'mode' | 'phase' | 'deploy' | 'intent'>
  solutionApply?: SolutionApplyReceipt
}

export { fileText, fileBuffer } from './store/files'
export { packageComponentOwners } from './store/persistence'
import { fileBytes, fileBuffer, manifestFrom, settingDefaults, totalBytes } from './store/files'
import { loadPackageFrom, mustLoad, packageTransaction, readIndex, savePackage, writeIndex } from './store/persistence'
import { syncSiteTheme } from './store/themes'
import { assertThemeScopeUnchanged } from './store/theme-design'
import { assertPackageFileToken, PackageEditConflict, packageRevisionToken } from './store/revision-tokens'
import type { SiteConfig, ThemeManifest, ThemeSectionTarget } from '@/modules/site/config/types'
import { assertSectionChild } from './section-themes'
import { writeFile, deleteFile, inspectManifestDraft } from './store/editor'
import { clearMatchingPackageDraft } from './store/drafts'
import { applyEnabled, applySettings } from './store/fields'
import { stagedPermissionConflicts } from './store/staged-permissions'
export { discardPackageDraft, readPackageDraft, savePackageDraft } from './store/drafts'
export { patchPackage, type PackagePatch } from './store/patch'
export { PackageAuthorityError, type PackageCommandContext } from './store/authority'
export { isPackageEditToken, PackageEditConflict, packageFileToken, packageRevisionToken } from './store/revision-tokens'
import { packageCommandActor, auditPackageCommand, type PackageCommandContext } from './store/authority'

/** Trusted owner composition: database-only work, repeated on transaction conflict. */
export type PackageInstallCommit = (tx: Prisma.TransactionClient, pkg: StoredPackage, upgraded: boolean, actor: Awaited<ReturnType<typeof packageCommandActor>>) => Promise<void | SectionRepositoryReceipt>

export async function packageRevision() { return (await readIndex()).rev }
export async function packageIds() { return (await readIndex()).ids }
export async function loadPackage(id: string, reader?: Prisma.TransactionClient): Promise<StoredPackage | null> { return loadPackageFrom(id, reader, !!reader) }

function reservedIds() {
  // These names belong to fixed admin routes.
  return new Set([...extensionCatalog.map(item => item.id), ...bundledThemeCatalog.map(entry => entry.theme.id), 'source', 'editor', 'developer'])
}
/** A code package may carry the id of a built-in plugin/theme of the same kind: applying it edits that source. */
export function builtinKind(id: string): 'plugin' | 'theme' | 'module' | null {
  const extension = extensionCatalog.find(item => item.id === id)
  if (extension) return extension.kind === 'module' ? 'module' : 'plugin'
  return codeThemeCatalog.some(theme => theme.id === id) ? 'theme' : null
}

export async function activateTheme(id: string) {
  return packageTransaction(async tx => {
    const pkg = mustLoad(await loadPackageFrom(id, tx, true), id)
    if (pkg.manifest.kind !== 'theme') throw new PackageError('only theme packages can be activated as the site theme')
    assertPackageIdle(pkg)
    await assertStoredPackageCompatibility(pkg, tx, true)
    await syncSiteTheme(tx, pkg.manifest, { activate: true })
    await writeIndex(tx, () => {})
  })
}

// ---- install / update ----------------------------------------------------------

function packageArchive(upload: Buffer) {
  if (upload.length > PACKAGE_LIMITS.uploadBytes) throw new PackageError(`the file is larger than ${PACKAGE_LIMITS.uploadBytes / 1024 / 1024} MB`)
  try {
    const raw = readZip(upload, PACKAGE_LIMITS)
    return { entries: normalizeEntries(raw), rawEntryCount: raw.size }
  } catch (error) {
    throw new PackageError(error instanceof ZipError ? error.message : 'the file is not a valid zip archive')
  }
}

const digestArchive = (upload: Buffer) => createHash('sha256').update(upload).digest('hex')

/** Bind confirmation to the archive, installed revision and observed staged permission conflicts. */
const archiveReviewToken = (digest: string, previous: StoredPackage | null, conflicts: StagedPermissionConflict[]) => createHash('sha256')
  .update(JSON.stringify([digest, previous?.updatedAt, previous?.uninstalledAt, previous?.manifest.version, previous?.enabled, ...conflicts]))
  .digest('hex')

export async function reviewPackageArchive(upload: Buffer, context: PackageCommandContext, trialLocale?: ArchiveTrialLocale) {
  const { entries, rawEntryCount } = packageArchive(upload)
  const { manifest, files } = prepareInstallEntries(entries, rawEntryCount)
  const digest = digestArchive(upload)
  const review = await packageTransaction(async tx => {
    await packageCommandActor(context, tx)
    const previous = await loadPackageFrom(manifest.id, tx, true, true)
    await checkInstallTarget(manifest, previous, tx)
    const permissionConflicts = await stagedPermissionConflicts(manifest, tx)
    return {
      id: manifest.id, name: manifest.name, version: manifest.version, kind: manifest.kind,
      runtime: manifest.runtime, files: entries.size, token: archiveReviewToken(digest, previous, permissionConflicts),
      installedVersion: previous?.manifest.version ?? null, enabled: previous?.enabled === true,
      uninstalled: !!previous?.uninstalledAt, permissionConflicts,
    }
  })
  return trialLocale ? { ...review, trial: archiveTrial(manifest, path => files[path]?.text ?? '', trialLocale) } : review
}

export async function installPackage(upload: Buffer, actor: string, context?: PackageCommandContext, commit?: PackageInstallCommit, expectedReview?: string): Promise<{ pkg: StoredPackage; upgraded: boolean }> {
  const { entries, rawEntryCount } = packageArchive(upload)
  const review = expectedReview === undefined ? undefined : { token: expectedReview, digest: digestArchive(upload) }
  return persistEntries(entries, actor, undefined, context, undefined, commit, rawEntryCount, false, review)
}

export async function installEntries(entries: Map<string, Buffer>, actor: string, note?: string, context?: PackageCommandContext, commit?: PackageInstallCommit): Promise<{ pkg: StoredPackage; upgraded: boolean }> {
  return persistEntries(entries, actor, note, context, undefined, commit)
}

export async function createSectionChild(input: { id: string; name: string; target: ThemeSectionTarget; parentId: string; overrides: SectionPaletteOverrides }, context: PackageCommandContext) {
  const { id, name, target, parentId, overrides } = input
  const manifest = { id, name, kind: 'theme', version: '1.0.0', design: { sectionTarget: target, sectionParent: parentId, overrides } }
  const entries = new Map([['manifest.json', Buffer.from(JSON.stringify(manifest, null, 2))]])
  const { childTheme } = await persistEntries(entries, context.actor.email, undefined, context, undefined, undefined, entries.size, true)
  return childTheme
}

/** Source imports retain an already staged package, including one created while files were read. */
export async function installSourceEntries(id: string, entries: Map<string, Buffer>, actor: string, note: string, context: PackageCommandContext) {
  return persistEntries(entries, actor, note, context, id)
}

export async function loadSourcePackage(id: string, context: PackageCommandContext) {
  return packageTransaction(async tx => {
    const current = await packageCommandActor(context, tx, 'extensions.code')
    const pkg = await loadPackageFrom(id, tx, true)
    if (pkg) await auditPackageCommand(tx, context, current, 'code.import', id)
    return pkg
  })
}

function prepareInstallEntries(entries: Map<string, Buffer>, rawEntryCount: number, trustedRepository = false) {
  if (entries.size > PACKAGE_LIMITS.maxEntries || [...entries.values()].reduce((sum, data) => sum + data.length, 0) > PACKAGE_LIMITS.maxTotalBytes) throw new PackageError('the package is too large')
  const manifestSource = entries.get('manifest.json')
  if (!manifestSource) throw new PackageError('manifest.json was not found at the root of the zip')
  let runtimeHint: unknown
  try { runtimeHint = JSON.parse(manifestSource.toString('utf8'))?.runtime } catch { /* reported by manifestFrom */ }
  const files: Record<string, StoredFile> = {}
  for (const [path, data] of entries) {
    if (!validPackagePath(path, runtimeHint === 'code' ? 'code' : 'declarative')) throw new PackageError(`"${path}" is not an allowed file (name or type)`)
    if (isTextFile(path)) {
      const text = data.toString('utf8')
      if (text.length > PACKAGE_LIMITS.maxTextFileChars) throw new PackageError(`"${path}" is too long`)
      files[path] = { text }
    } else files[path] = { base64: data.toString('base64') }
  }
  const manifest = manifestFrom(files)
  const sectionTarget = manifest.design?.sectionTarget
  const repositoryPalette = manifest.design?.distribution === 'repository'
  if (repositoryPalette && !trustedRepository) throw new PackageError('این قالب بخش از طریق مخزن امضاشدهٔ موبوکام نصب می‌شود.')
  if (manifest.design?.sectionParent && trustedRepository) throw new PackageError('قالب فرزند از مسیر نصب محلی مدیریت می‌شود.')
  if (sectionTarget && rawEntryCount !== entries.size) throw new PackageError('بستهٔ قالب بخش فقط می‌تواند شامل manifest.json و README باشد.')
  const builtin = builtinKind(manifest.id)
  const overridesBuiltin = manifest.runtime === 'code' && builtin === manifest.kind
  if (reservedIds().has(manifest.id) && !overridesBuiltin) throw new PackageError(`"${manifest.id}" is the id of a built-in extension or theme; choose another id`)
  return { manifest, files, sectionTarget, repositoryPalette }
}

async function checkInstallTarget(manifest: PackageManifest, previous: StoredPackage | null, tx: Prisma.TransactionClient) {
  if (previous && previous.manifest.kind !== manifest.kind) throw new PackageError(`"${manifest.id}" is already installed as a ${previous.manifest.kind}`)
  if (previous) {
    assertPackageIdle(previous)
    assertThemeScopeUnchanged(previous.manifest, manifest)
  }
  const site = manifest.kind === 'theme' ? await getSiteConfigFrom(tx, true) : undefined
  if (manifest.design?.sectionTarget && (site?.themeId === manifest.id || site?.themes.some(theme => theme.id === manifest.id || theme.extends === manifest.id))) {
    throw new PackageError('شناسهٔ بسته در قالب عمومی سایت استفاده شده است؛ برای قالب بخش شناسهٔ دیگری انتخاب کنید.')
  }
  const replacesInstalledDesign = previous?.manifest.runtime === 'declarative' && !previous.uninstalledAt
  if (site && manifest.runtime === 'declarative' && !manifest.design?.sectionTarget && !replacesInstalledDesign
      && site.themes.some(theme => theme.id === manifest.id)) {
    throw new PackageEditConflict(`شناسهٔ «${manifest.id}» متعلق به یک طرح موجود در استودیو است. برای این بسته شناسهٔ دیگری انتخاب کنید.`)
  }
  await assertPackageCompatibility(manifest, tx, previous?.enabled === true || site?.themeId === manifest.id)
  return assertSectionChild(manifest, tx)
}

async function persistEntries(entries: Map<string, Buffer>, actor: string, note?: string, context?: PackageCommandContext, sourceId?: string, commit?: PackageInstallCommit, rawEntryCount = entries.size, createOnly = false, review?: { digest: string; token: string }): Promise<{ pkg: StoredPackage; upgraded: boolean; childTheme?: ThemeManifest }> {
  const { manifest, files, sectionTarget, repositoryPalette } = prepareInstallEntries(entries, rawEntryCount, !!commit)
  if (sourceId && (manifest.id !== sourceId || manifest.runtime !== 'code')) throw new PackageError('source import must retain its code package id')
  return packageTransaction(async tx => {
    const current = await packageCommandActor(context, tx, sourceId ? 'extensions.code' : 'settings.manage')
    const author = current?.email ?? actor
    const previous = await loadPackageFrom(manifest.id, tx, true, true)
    if (review && review.token !== archiveReviewToken(review.digest, previous, await stagedPermissionConflicts(manifest, tx)))
      throw new PackageEditConflict('فایل، نسخهٔ نصب‌شده یا تداخل مجوزها تغییر کرده است. بسته را دوباره بررسی کنید.')
    if (previous && createOnly) throw new PackageEditConflict('شناسهٔ قالب پیش‌تر ثبت شده است.')
    if (sourceId && previous) {
      await auditPackageCommand(tx, context, current, 'code.import', sourceId)
      return { pkg: previous, upgraded: false }
    }
    const childTheme = await checkInstallTarget(manifest, previous, tx)
    const now = new Date().toISOString()
    const previousPalette = previous?.sectionThemeSource === 'local-zip' ? previous.files['manifest.json']?.text : undefined
    const revisions: PackageRevision[] = previous
      ? [{
        at: now, path: previousPalette ? 'manifest.json' : '*', content: previousPalette ?? null,
        actor: author, note: note || `upgrade ${previous.manifest.version} → ${manifest.version}`,
      }, ...previous.revisions].slice(0, PACKAGE_LIMITS.maxRevisions)
      : [{ at: now, path: '*', content: null, actor: author, note: note || `install ${manifest.version}` }]
    const pkg: StoredPackage = {
      manifest, files,
      enabled: manifest.solutionPack || manifest.runtime === 'code' || previous?.uninstalledAt ? false : previous?.enabled ?? false,
      settings: settingDefaults(manifest, previous?.settings),
      installedAt: previous?.installedAt || now, updatedAt: now, revisions,
      ...(previous?.solutionApply ? { solutionApply: previous.solutionApply } : {}),
      ...(sectionTarget && !commit ? { sectionThemeSource: 'local-zip' as const } : {}),
      ...(manifest.runtime === 'code' ? { codeStatus: 'staged' as const } : {}),
    }
    if (repositoryPalette) {
      const receipt = await commit?.(tx, pkg, !!previous, current)
      if (!isSectionRepositoryReceipt(receipt) || receipt.claim.slug !== manifest.id || receipt.claim.target !== sectionTarget
          || receipt.claim.version !== manifest.version || receipt.claim.requiresCore !== (manifest.requiresCore || '')) {
        throw new PackageError('رسید معتبر نصب مخزن برای قالب بخش لازم است.')
      }
      const prior = previous?.sectionThemeSource
      if (isSectionRepositoryReceipt(prior) && (prior.repository !== receipt.repository || prior.fingerprint !== receipt.fingerprint)) {
        throw new PackageError('مبدأ امضاشدهٔ قالب بخش نصب‌شده قابل تغییر نیست.')
      }
      pkg.sectionThemeSource = receipt
    }
    if (manifest.kind === 'theme' && manifest.runtime === 'declarative') await syncSiteTheme(tx, manifest)
    await savePackage(tx, pkg)
    if (commit) {
      if (!repositoryPalette) await commit(tx, pkg, !!previous, current)
    }
    else if (sourceId) await auditPackageCommand(tx, context, current, 'code.import', sourceId)
    else await auditPackageCommand(tx, context, current, previous ? 'upgrade' : 'install', manifest.id, { version: manifest.version, kind: manifest.kind, runtime: manifest.runtime })
    return { pkg, upgraded: !!previous, childTheme }
  })
}

export async function listPackages(): Promise<PackageSummary[]> {
  const [ids, site] = await Promise.all([packageIds(), getSiteConfig()])
  const result: PackageSummary[] = []
  for (const id of ids) {
    const pkg = await loadPackageFrom(id, undefined, false, true)
    if (pkg) result.push(summarize(pkg, site))
  }
  return result.sort((a, b) => a.manifest.name.localeCompare(b.manifest.name))
}
export function summarize(pkg: StoredPackage, site?: Pick<SiteConfig, 'themeId' | 'sectionThemes'>): PackageSummary {
  const target = pkg.manifest.design?.sectionTarget
  return {
    id: pkg.manifest.id, manifest: pkg.manifest, enabled: pkg.enabled, settings: pkg.settings,
    files: Object.entries(pkg.files).map(([path, file]) => ({ path, bytes: fileBytes(file), editable: pkg.manifest.design?.distribution !== 'repository' && isEditable(path) })).sort((a, b) => a.path.localeCompare(b.path)),
    bytes: totalBytes(pkg.files), installedAt: pkg.installedAt, updatedAt: pkg.updatedAt, revisions: pkg.revisions.length,
    ...(pkg.uninstalledAt ? { uninstalledAt: pkg.uninstalledAt } : {}),
    ...(pkg.codeStatus ? { codeStatus: pkg.codeStatus } : {}),
    ...(pkg.solutionApply ? { solutionApply: pkg.solutionApply } : {}),
    ...(pkg.codeApply ? { codeApply: { id: pkg.codeApply.id, mode: pkg.codeApply.mode, phase: pkg.codeApply.phase, deploy: pkg.codeApply.deploy, intent: pkg.codeApply.intent } } : {}),
    ...(pkg.manifest.kind === 'theme' ? { active: (target ? site?.sectionThemes?.[target] : site?.themeId) === pkg.manifest.id } : {}),
  }
}

export async function setPackageEnabled(id: string, enabled: boolean, reader?: Prisma.TransactionClient) {
  const work = async (tx: Prisma.TransactionClient) => {
    const pkg = mustLoad(await loadPackageFrom(id, tx, true), id)
    assertPackageIdle(pkg)
    if (enabled) await assertStoredPackageCompatibility(pkg, tx, true)
    applyEnabled(pkg, enabled)
    pkg.updatedAt = new Date().toISOString()
    await savePackage(tx, pkg)
    return pkg
  }
  return reader ? work(reader) : packageTransaction(work)
}

export async function savePackageSettings(id: string, input: Record<string, unknown>) {
  return packageTransaction(async tx => {
    const pkg = mustLoad(await loadPackageFrom(id, tx, true), id)
    assertPackageIdle(pkg)
    applySettings(pkg, input)
    pkg.updatedAt = new Date().toISOString()
    await savePackage(tx, pkg)
    return pkg
  })
}

export async function deletePackage(id: string, context?: PackageCommandContext) {
  return packageTransaction(async tx => {
    const current = await packageCommandActor(context, tx)
    const pkg = await loadPackageFrom(id, tx, true, true)
    if (!pkg) throw new PackageError(`package "${id}" is not installed`)
    if (pkg.uninstalledAt) return
    assertPackageIdle(pkg)
    const target = pkg.manifest.design?.sectionTarget
    const site = pkg.manifest.kind === 'theme' ? await getSiteConfigFrom(tx, true) : undefined
    if (target && site?.sectionThemes?.[target] === id) throw new PackageError('ابتدا قالب بخش را در استودیو بردارید؛ داده‌ای حذف نشد.')
    if (pkg.enabled || site?.themeId === id) throw new PackageError('ابتدا بسته را غیرفعال کنید یا قالب دیگری انتخاب کنید؛ داده‌ای حذف نشد')
    if (pkg.manifest.runtime === 'code' && pkg.codeStatus === 'applied') throw new PackageError('حذف کد اعمال‌شده به نسخهٔ بازبینی‌شده و build/deploy نیاز دارد؛ رسید اعمال حفظ شد')
    if (!target && pkg.manifest.kind === 'theme' && pkg.manifest.runtime === 'declarative') await syncSiteTheme(tx, null, { removeId: id })
    pkg.enabled = false; pkg.uninstalledAt = new Date().toISOString(); pkg.updatedAt = pkg.uninstalledAt
    await savePackage(tx, pkg)
    await auditPackageCommand(tx, context, current, 'uninstall', id, { retained: true })
  })
}

export async function exportPackage(id: string) {
  const pkg = mustLoad(await loadPackage(id), id)
  const files = new Map(Object.keys(pkg.files).sort().map(path => [path, fileBuffer(pkg, path)!]))
  return { filename: `${pkg.manifest.id}-${pkg.manifest.version}.zip`, data: writeZip(files) }
}

// ---- editor ------------------------------------------------------------------

export async function previewPackageManifest(id: string, content: string, expected: string, context: PackageCommandContext) {
  return packageTransaction(async tx => {
    await packageCommandActor(context, tx)
    const stored = await loadPackageFrom(id, tx, true)
    if (!stored) return null
    assertPackageFileToken(stored, 'manifest.json', expected)
    return inspectManifestDraft(tx, stored, content)
  })
}

/** Edit only the selected field of the current aggregate, retaining concurrent edits. */
export async function writePackageFile(id: string, path: string, content: string, actor: string, context?: PackageCommandContext, expected?: string, draftVersion?: string) {
  return packageTransaction(async tx => {
    const current = await packageCommandActor(context, tx)
    const stored = mustLoad(await loadPackageFrom(id, tx, true), id)
    assertPackageFileToken(stored, path, expected)
    const pkg = await writeFile(tx, stored, path, content, current?.email ?? actor)
    if (current && draftVersion) await clearMatchingPackageDraft(tx, { userId: current.id, packageId: id, path }, draftVersion)
    await auditPackageCommand(tx, context, current, 'file.write', id, { path, bytes: content.length })
    return pkg
  })
}

export async function deletePackageFile(id: string, path: string, actor: string, context?: PackageCommandContext, expected?: string) {
  return packageTransaction(async tx => {
    const current = await packageCommandActor(context, tx)
    const stored = mustLoad(await loadPackageFrom(id, tx, true), id)
    assertPackageFileToken(stored, path, expected)
    const pkg = await deleteFile(tx, stored, path, current?.email ?? actor)
    await auditPackageCommand(tx, context, current, 'file.delete', id, { path })
    return pkg
  })
}

/** Keep the originally selected revision; a concurrent prepend must not change the selection. */
export async function restoreRevision(id: string, index: number, actor: string, context?: PackageCommandContext, expected?: string) {
  if (!Number.isInteger(index) || index < 0) throw new PackageError('this revision cannot be restored')
  let selected = expected
  return packageTransaction(async tx => {
    const current = await packageCommandActor(context, tx)
    const pkg = mustLoad(await loadPackageFrom(id, tx, true), id), revision = pkg.revisions[index]
    if (selected !== undefined && (!revision || selected !== packageRevisionToken(id, revision))) {
      if (expected === undefined) throw new PackageError('revision history changed; reload it before restoring')
      throw new PackageEditConflict('تاریخچه تغییر کرده است. آن را دوباره بارگیری کنید و نسخه را بررسی کنید.')
    }
    if (!revision || !isEditable(revision.path)) throw new PackageError('this revision cannot be restored')
    const fingerprint = packageRevisionToken(id, revision)
    selected = fingerprint
    const restored = revision.content === null ? await deleteFile(tx, pkg, revision.path, current?.email ?? actor) : await writeFile(tx, pkg, revision.path, revision.content, current?.email ?? actor)
    await auditPackageCommand(tx, context, current, 'file.restore', id, { index })
    return restored
  })
}

export async function markCodeApplied(id: string, actor: string, note: string, applied?: StoredPackage) {
  return packageTransaction(async tx => {
    const pkg = mustLoad(await loadPackageFrom(id, tx, true), id)
    if (pkg.manifest.runtime !== 'code') throw new PackageError('only code packages can be marked applied')
    if (applied && JSON.stringify(pkg.files) !== JSON.stringify(applied.files)) throw new PackageError('package files changed during apply; the current package remains staged')
    pkg.codeStatus = 'applied'
    pkg.updatedAt = new Date().toISOString()
    pkg.revisions = [{ at: pkg.updatedAt, path: '*', content: null, actor, note }, ...pkg.revisions]
    await savePackage(tx, pkg)
    return pkg
  })
}
