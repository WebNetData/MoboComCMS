import { createPublicKey, verify } from 'node:crypto'
import { PackageError } from '@/modules/packages/domain/format'
import type { CodeBuildProof } from '@/modules/packages/domain/apply-operation'
import { PackageEditConflict } from '../store/revision-tokens'

const PROFILE = 'mobocom.package-isolated-build.v1'
const MAX_AGE_MS = 24 * 60 * 60_000
const CLOCK_SKEW_MS = 60_000
const hash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const gitSha = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)
const PROOF_LENGTH = 2048

type Payload = CodeBuildProof & { profile: typeof PROFILE; reviewed: string }

/** A configured key activates the Git admission gate. An invalid key fails closed. */
export function configuredBuildProofKey() {
  return process.env.PACKAGE_BUILD_PROOF_PUBLIC_KEY?.trim() || null
}

export function verifyPackageBuildProof(value: unknown, key: string, reviewed: string, now = Date.now()): CodeBuildProof {
  if (typeof value !== 'string' || value.length > PROOF_LENGTH) throw new PackageError('رسید ساخت ایزوله معتبر نیست.')
  const [encoded, signature, ...rest] = value.split('.')
  if (rest.length || !/^[A-Za-z0-9_-]+$/.test(encoded) || !/^[A-Za-z0-9_-]{86}$/.test(signature ?? '')) {
    throw new PackageError('رسید ساخت ایزوله معتبر نیست.')
  }
  let payload: Payload
  try {
    const publicKey = createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' })
    if (publicKey.asymmetricKeyType !== 'ed25519' || !verify(null, Buffer.from(encoded, 'ascii'), publicKey, Buffer.from(signature, 'base64url'))) throw Error()
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
  } catch {
    throw new PackageError('امضای رسید ساخت ایزوله معتبر نیست.')
  }
  if (!payload || Object.keys(payload).length !== 6 || payload.profile !== PROFILE || !hash(payload.reviewed)
    || !gitSha(payload.base) || !hash(payload.artifact) || !hash(payload.dependencies)
    || typeof payload.validatedAt !== 'string' || !Number.isFinite(Date.parse(payload.validatedAt))) {
    throw new PackageError('محتوای رسید ساخت ایزوله معتبر نیست.')
  }
  const age = now - Date.parse(payload.validatedAt)
  if (payload.reviewed !== reviewed || age > MAX_AGE_MS || age < -CLOCK_SKEW_MS) {
    throw new PackageEditConflict('رسید ساخت برای این نسخه معتبر نیست یا زمان اعتبارش گذشته است.')
  }
  return { base: payload.base, artifact: payload.artifact, dependencies: payload.dependencies, validatedAt: payload.validatedAt }
}
