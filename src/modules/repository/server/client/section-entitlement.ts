import type { Prisma } from '@prisma/client'
import { getPublicExtensionRuntime } from '@/extensions/server/state'
import { db } from '@/platform/database/prisma'
import { readJsonSetting } from '@/modules/settings/server'
import { siteBaseUrl } from '@/modules/site/server/site-url'
import { certificateProblem, isCertificate, normalizeSiteHost, RepoError } from '@/modules/repository/domain/repository'
import { sectionReleaseClaim, type SectionRepositoryReceipt } from '@/modules/repository/domain/section-release'
import { fingerprintOf, verifyPayload } from '../crypto'
import { LICENSES_KEY } from './entitlement'
import { CONFIG_KEY } from './storage-keys'

/** Render and assignment use locally persisted proof; both avoid vendor I/O. */
export async function sectionRepositoryEntitled(receipt: SectionRepositoryReceipt, reader: Pick<Prisma.TransactionClient, 'setting'> = db) {
  const [state, config] = await Promise.all([
    getPublicExtensionRuntime(reader),
    readJsonSetting(CONFIG_KEY, reader),
  ])
  const publicKey = config?.publicKey
  if (!state.repository?.enabled || config?.url !== receipt.repository || typeof publicKey !== 'string'
      || fingerprintOf(publicKey) !== receipt.fingerprint || !verifyPayload(sectionReleaseClaim(receipt.claim), receipt.signature, publicKey)) return false
  let site
  try { site = normalizeSiteHost(await siteBaseUrl(reader)) }
  catch (error) { if (error instanceof RepoError || error instanceof Error && error.message === 'A valid public HTTPS siteUrl/NEXTAUTH_URL is required') return false; throw error }
  if (site !== receipt.site) return false
  if (receipt.claim.entitlement === 'free') return true

  const licenses = await readJsonSetting(LICENSES_KEY, reader)
  const stored = licenses?.[receipt.claim.slug]
  if (!stored || typeof stored !== 'object') return false
  const { state: status, certificate, signature } = stored as Record<string, unknown>
  return (status === 'active' || status === 'unreachable') && isCertificate(certificate)
    && certificate.license === receipt.licenseId && typeof signature === 'string'
    && verifyPayload(certificate, signature, publicKey)
    && certificateProblem(certificate, { product: receipt.claim.slug, site }, new Date()) === ''
}
