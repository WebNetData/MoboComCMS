import { randomBytes } from 'node:crypto'
import type { PackageDraft, Prisma } from '@prisma/client'
import { PACKAGE_LIMITS, PackageError } from '@/modules/packages/domain/format'
import { auditPackageCommand, PackageAuthorityError, packageCommandActor, type PackageCommandContext } from './authority'
import { assertPackageEditableTextPath } from './editor'
import { loadPackageFrom, packageTransaction } from './persistence'
import { packageFileToken, PackageEditConflict } from './revision-tokens'

type DraftInput = { path: string; content: string; baseToken: string; expectedDraft: string | null }
type DraftKey = { userId: number; packageId: string; path: string }

function draftConflict() {
  return new PackageEditConflict('پیش‌نویس در پنجره‌ای دیگر تغییر کرده است. تازه‌ترین نسخه را بررسی کنید.')
}

function draftView(draft: PackageDraft, fileToken: string) {
  const { content, baseToken, version, updatedAt } = draft
  return { content, baseToken, version, updatedAt: updatedAt.toISOString(), stale: baseToken !== fileToken }
}

async function draftAccess(tx: Prisma.TransactionClient, packageId: string, path: string, context: PackageCommandContext) {
  const actor = await packageCommandActor(context, tx)
  if (!actor) throw new PackageAuthorityError()
  const pkg = await loadPackageFrom(packageId, tx, true)
  if (!pkg) return null
  assertPackageEditableTextPath(pkg, path)
  const key: DraftKey = { userId: actor.id, packageId, path }
  return { actor, key, fileToken: packageFileToken(pkg, path) }
}

export async function readPackageDraft(packageId: string, path: string, context: PackageCommandContext) {
  return packageTransaction(async tx => {
    const access = await draftAccess(tx, packageId, path, context)
    if (!access) return null
    const draft = await tx.packageDraft.findUnique({ where: { userId_packageId_path: access.key } })
    return { draft: draft ? draftView(draft, access.fileToken) : null }
  })
}

export async function savePackageDraft(packageId: string, input: DraftInput, context: PackageCommandContext) {
  const { path, baseToken, expectedDraft, content } = input
  const bytes = Buffer.byteLength(content)
  if (content.length > PACKAGE_LIMITS.maxTextFileChars || bytes > PACKAGE_LIMITS.maxEntryBytes) throw new PackageError('پیش‌نویس از حد مجاز اندازهٔ فایل می‌گذرد.')
  if (/[\u0000\uD800-\uDFFF]/u.test(content)) throw new PackageError('پیش‌نویس باید متن معتبر UTF-8 باشد.')

  return packageTransaction(async tx => {
    const access = await draftAccess(tx, packageId, path, context)
    if (!access) return null
    const { actor, key, fileToken } = access
    const where = { userId_packageId_path: key }
    const previous = await tx.packageDraft.findUnique({ where, select: { version: true, bytes: true } })
    if ((previous?.version ?? null) !== expectedDraft) throw draftConflict()

    const totals = await tx.packageDraft.aggregate({ where: { userId: actor.id }, _sum: { bytes: true }, _count: { _all: true } })
    if ((totals._sum.bytes ?? 0) - (previous?.bytes ?? 0) + bytes > PACKAGE_LIMITS.maxTotalBytes
      || (!previous && totals._count._all >= PACKAGE_LIMITS.maxEntries)) throw new PackageError('فضای پیش‌نویس‌های شما پر است.')

    const data = { content, bytes, baseToken, version: randomBytes(32).toString('hex') }
    const draft = await tx.packageDraft.upsert({ where, create: { ...key, ...data }, update: data })
    await auditPackageCommand(tx, context, actor, 'draft.save', packageId, { path, bytes })
    return { draft: draftView(draft, fileToken) }
  })
}

/** A file save only clears the draft version seen by that editor. */
export async function clearMatchingPackageDraft(tx: Prisma.TransactionClient, key: DraftKey, version: string) {
  return (await tx.packageDraft.deleteMany({ where: { ...key, version } })).count === 1
}

export async function discardPackageDraft(packageId: string, path: string, version: string, context: PackageCommandContext) {
  return packageTransaction(async tx => {
    const access = await draftAccess(tx, packageId, path, context)
    if (!access) return null
    if (!await clearMatchingPackageDraft(tx, access.key, version)) throw draftConflict()
    await auditPackageCommand(tx, context, access.actor, 'draft.discard', packageId, { path })
    return { deleted: true as const }
  })
}
