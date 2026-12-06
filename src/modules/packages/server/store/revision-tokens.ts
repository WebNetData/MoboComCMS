import { createHash } from 'node:crypto'
import { PackageError } from '@/modules/packages/domain/format'
import type { PackageRevision, StoredPackage } from '../store'

export class PackageEditConflict extends PackageError {}

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')

export const isPackageEditToken = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)

export function packageFileToken(pkg: StoredPackage, path: string) {
  const file = Object.hasOwn(pkg.files, path) ? pkg.files[path] : undefined
  return digest([pkg.manifest.id, path, file?.text ?? null, file?.base64 ?? null])
}

export function packageRevisionToken(id: string, revision: PackageRevision) {
  const { at, path, actor, note, content } = revision
  return digest([id, at, path, actor, note, content])
}

export function assertPackageFileToken(pkg: StoredPackage, path: string, expected?: string) {
  if (expected !== undefined && expected !== packageFileToken(pkg, path)) {
    throw new PackageEditConflict('این فایل در پنجره‌ای دیگر تغییر کرده است. تغییرات خود را کپی کنید و فایل را دوباره باز کنید.')
  }
}
