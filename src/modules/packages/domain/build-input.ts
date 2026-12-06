import { fileFingerprint, reviewToken } from './code-snapshot'
import { PACKAGE_LIMITS, PackageError, parseManifest, validPackagePath } from './format'
import { readZip } from './zip'

const MAX_COMPRESSED_BYTES = PACKAGE_LIMITS.maxTotalBytes + 128 * 1024
const MAX_DESCRIPTOR_LENGTH = 2048
type GitDestination = { repo: string; branch: string; target: string }

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Verify the transferred archive against an independently pinned destination before materialization. */
export function readBuildInputBundle(value: unknown, pinned: GitDestination) {
  if (!object(value) || Object.keys(value).length !== 2 || typeof value.descriptor !== 'string'
    || value.descriptor.length > MAX_DESCRIPTOR_LENGTH || typeof value.archive !== 'string'
    || value.archive.length > 4 * Math.ceil(MAX_COMPRESSED_BYTES / 3)) {
    throw new PackageError('Invalid package build input')
  }
  const descriptorBytes = Buffer.from(value.descriptor, 'base64url')
  const archive = Buffer.from(value.archive, 'base64')
  if (descriptorBytes.toString('base64url') !== value.descriptor || archive.toString('base64') !== value.archive
    || archive.length > MAX_COMPRESSED_BYTES) throw new PackageError('Invalid package build input encoding')
  const descriptor: unknown = JSON.parse(descriptorBytes.toString('utf8'))
  if (!object(descriptor) || Object.keys(descriptor).length !== 7 || descriptor.profile !== 'mobocom.package-build-input.v1'
    || typeof descriptor.reviewed !== 'string' || !/^[a-f0-9]{64}$/.test(descriptor.reviewed)
    || typeof descriptor.target !== 'string' || !/^[a-f0-9]{64}$/.test(descriptor.target) || descriptor.target !== pinned.target
    || !object(descriptor.destination) || Object.keys(descriptor.destination).length !== 3
    || descriptor.destination.repo !== pinned.repo || descriptor.destination.branch !== pinned.branch) {
    throw new PackageError('Package build input does not match the pinned destination')
  }
  const files = readZip(archive, PACKAGE_LIMITS)
  if ([...files.keys()].some(path => !validPackagePath(path, 'code'))) throw new PackageError('Invalid package build path')
  const manifest = parseManifest(JSON.parse(files.get('manifest.json')?.toString('utf8') ?? 'null'), new Set(files.keys()))
  const directory = manifest.kind === 'theme' ? `src/themes/code/${manifest.id}` : `src/plugins/${manifest.id}`
  if (manifest.runtime !== 'code' || manifest.id !== descriptor.packageId || manifest.kind !== descriptor.kind
    || manifest.version !== descriptor.version || directory !== descriptor.destination.directory) {
    throw new PackageError('Package manifest does not match the reviewed input')
  }
  const fingerprint = fileFingerprint(files)
  if (reviewToken(manifest.id, fingerprint, descriptor.target) !== descriptor.reviewed) {
    throw new PackageError('Package build input differs from the reviewed bytes')
  }
  return { manifest, files, directory, fingerprint, reviewed: descriptor.reviewed }
}
