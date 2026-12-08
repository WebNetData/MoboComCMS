import { createPublicKey } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { getExtensionState } from '@/extensions/server/state'
import { certificateProblem, isCertificate, normalizeSiteHost } from '@/modules/repository/domain/repository'
import { siteBaseUrl } from '@/modules/site/server/site-url'
import { fingerprintOf, verifyPayload } from '../crypto'
import { LICENSES_KEY } from './entitlement'
import { CONFIG_KEY } from './storage-keys'

const maximumChecked = 100
const objectValue = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)

export type RepositoryLicenseHealth =
  | { state: 'disabled' | 'disconnected' | 'unavailable' }
  | {
    state: 'connected'
    total: number
    checked: number
    valid: number
    expired: number
    revoked: number
    invalid: number
    unreachable: number
    lastAttempt: string | null
  }

type Reader = Pick<Prisma.TransactionClient, 'setting'>

/** Counts saved site-local licenses without exposing their key, receipt, product, or vendor URL. */
export async function savedRepositoryLicenseHealth(reader: Reader, now = new Date()): Promise<RepositoryLicenseHealth> {
  if (!(await getExtensionState('repository', [], reader, true)).enabled) return { state: 'disabled' }
  const rows = await reader.setting.findMany({ where: { key: { in: [CONFIG_KEY, LICENSES_KEY] } }, select: { key: true, value: true } })
  const configRow = rows.find(row => row.key === CONFIG_KEY)
  if (!configRow) return { state: 'disconnected' }
  const licenseRow = rows.find(row => row.key === LICENSES_KEY)

  let publicKey: string
  let licenses: Record<string, unknown>
  try {
    const config: unknown = JSON.parse(configRow.value)
    if (objectValue(config) && Object.keys(config).length === 0) return { state: 'disconnected' }
    if (!objectValue(config) || typeof config.url !== 'string' || !config.url || typeof config.publicKey !== 'string'
        || config.fingerprint !== fingerprintOf(config.publicKey) || createPublicKey(config.publicKey).asymmetricKeyType !== 'ed25519') {
      return { state: 'unavailable' }
    }
    publicKey = config.publicKey
    const data: unknown = licenseRow ? JSON.parse(licenseRow.value) : {}
    if (!objectValue(data)) return { state: 'unavailable' }
    licenses = data
  } catch {
    return { state: 'unavailable' }
  }

  const entries = Object.entries(licenses)
  const counts = { valid: 0, expired: 0, revoked: 0, invalid: 0, unreachable: 0 }
  if (!entries.length) return { state: 'connected', total: 0, checked: 0, ...counts, lastAttempt: null }
  const site = normalizeSiteHost(await siteBaseUrl(reader))
  const clock = now.getTime()
  let lastAttempt = 0
  const checked = entries.slice(0, maximumChecked)
  for (const [product, stored] of checked) {
    if (!objectValue(stored) || !isCertificate(stored.certificate) || typeof stored.signature !== 'string'
        || typeof stored.state !== 'string' || !['active', 'revoked', 'unreachable'].includes(stored.state)
        || !verifyPayload(stored.certificate, stored.signature, publicKey)) {
      counts.invalid++
      continue
    }
    const problem = certificateProblem(stored.certificate, { product, site }, now)
    if (problem && !['expired', 'subscription-expired', 'revoked'].includes(problem)) {
      counts.invalid++
      continue
    }
    const attempt = typeof stored.checkedAt === 'string' ? Date.parse(stored.checkedAt) : NaN
    if (Number.isFinite(attempt) && attempt <= clock) lastAttempt = Math.max(lastAttempt, attempt)
    if (stored.state === 'unreachable') counts.unreachable++
    if (stored.state === 'revoked' || problem === 'revoked') counts.revoked++
    else if (problem === 'expired' || problem === 'subscription-expired') counts.expired++
    else counts.valid++
  }
  return {
    state: 'connected', total: entries.length, checked: checked.length, ...counts,
    lastAttempt: lastAttempt ? new Date(lastAttempt).toISOString() : null,
  }
}
