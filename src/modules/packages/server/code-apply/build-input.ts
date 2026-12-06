import { PackageError } from '@/modules/packages/domain/format'
import { writeZip } from '@/modules/packages/domain/zip'
import { applyStatus, applyTarget, sourceDirectory } from '../code-apply'
import { assertStoredPackageCompatibility } from '../compatibility'
import { packageCommandActor, type PackageCommandContext } from '../store/authority'
import { loadPackageFrom, mustLoad, packageTransaction } from '../store/persistence'
import { PackageEditConflict } from '../store/revision-tokens'
import { fileFingerprint, packageFiles, requireApplyIntent, reviewToken } from './operation'

/** Export exactly the reviewed bytes. Compression works on the detached snapshot. */
export async function exportCodeBuildInput(id: string, reviewed: string, context: PackageCommandContext) {
  const status = await applyStatus()
  const target = applyTarget(status)
  const snapshot = await packageTransaction(async tx => {
    await packageCommandActor(context, tx, 'extensions.code')
    if (status.mode !== 'git' || !status.ready || !status.repo || !status.branch) {
      throw new PackageError('دریافت ورودی ساخت به مقصد Git آماده نیاز دارد.')
    }

    const pkg = mustLoad(await loadPackageFrom(id, tx, true), id)
    if (pkg.manifest.runtime !== 'code') throw new PackageError('ورودی ساخت فقط برای بستهٔ کددار در دسترس است.')
    await assertStoredPackageCompatibility(pkg, tx)
    requireApplyIntent(pkg)

    const files = packageFiles(pkg)
    if (reviewed !== reviewToken(id, fileFingerprint(files), target)) {
      throw new PackageEditConflict('فایل‌های بسته یا مقصد اعمال تغییر کرده‌اند. نسخه را دوباره بررسی کنید.')
    }

    const { kind, version } = pkg.manifest
    return {
      files,
      descriptor: {
        profile: 'mobocom.package-build-input.v1' as const,
        packageId: id,
        kind,
        version,
        reviewed,
        target,
        destination: { repo: status.repo, branch: status.branch, directory: sourceDirectory(kind, id) },
      },
    }
  })

  return {
    filename: `${snapshot.descriptor.packageId}-${snapshot.descriptor.version}.zip`,
    data: writeZip(snapshot.files),
    descriptor: snapshot.descriptor,
  }
}
