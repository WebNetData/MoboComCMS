import { themeSectionTargets, type ThemeSectionTarget } from '../../site/config/types'

export const SECTION_PALETTE_HEADER = 'x-mobocom-repo-formats'
export const SECTION_PALETTE_FORMAT = 'section-palette-v1'

export function supportsSectionPalette(value: string | null) {
  return value?.split(',').some(item => item.trim() === SECTION_PALETTE_FORMAT) === true
}

export function isSectionReleaseTarget(value: unknown): value is ThemeSectionTarget {
  return themeSectionTargets.some(target => target === value)
}

interface SectionReleaseFields {
  slug: string
  version: string
  sha256: string
  size: number
  requiresCore: string
  target: ThemeSectionTarget
  entitlement: 'free' | 'paid'
}
export type SectionReleaseClaim = ReturnType<typeof sectionReleaseClaim>

export function sectionReleaseClaim(fields: SectionReleaseFields) {
  const { slug, version, sha256, size, requiresCore, target, entitlement } = fields
  return { format: SECTION_PALETTE_FORMAT, slug, version, sha256, size, requiresCore, target, entitlement } as const
}

export interface SectionReleasePolicy extends Pick<SectionReleaseFields, 'target' | 'entitlement'> {
  signature: string
}

export function sectionReleasePolicy(value: unknown): SectionReleasePolicy | undefined {
  if (!value || typeof value !== 'object') return
  const { target, entitlement, signature } = value as Record<string, unknown>
  if (isSectionReleaseTarget(target) && (entitlement === 'free' || entitlement === 'paid')
      && typeof signature === 'string' && /^[A-Za-z0-9_-]{86}$/.test(signature)) {
    return { target, entitlement, signature }
  }
}

export interface SectionRepositoryReceipt {
  claim: SectionReleaseClaim
  signature: string
  repository: string
  fingerprint: string
  site: string
  licenseId?: number
}

export function isSectionRepositoryReceipt(value: unknown): value is SectionRepositoryReceipt {
  if (!value || typeof value !== 'object') return false
  const { claim, signature, repository, fingerprint, site, licenseId } = value as Record<string, unknown>
  if (!claim || typeof claim !== 'object') return false
  const fields = claim as Record<string, unknown>
  const policy = sectionReleasePolicy({ target: fields.target, entitlement: fields.entitlement, signature })
  return !!policy && fields.format === SECTION_PALETTE_FORMAT
    && typeof fields.slug === 'string' && /^[a-z][a-z0-9-]{1,49}$/.test(fields.slug)
    && typeof fields.version === 'string' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(fields.version)
    && typeof fields.sha256 === 'string' && /^[a-f0-9]{64}$/.test(fields.sha256)
    && typeof fields.size === 'number' && Number.isSafeInteger(fields.size) && fields.size > 0
    && typeof fields.requiresCore === 'string' && fields.requiresCore.length <= 60
    && typeof repository === 'string' && /^https?:\/\//.test(repository) && repository.length <= 400
    && typeof fingerprint === 'string' && /^(?:[A-F0-9]{4}-){7}[A-F0-9]{4}$/.test(fingerprint)
    && typeof site === 'string' && site.length > 0 && site.length <= 300
    && (policy.entitlement === 'paid' ? typeof licenseId === 'number' && Number.isSafeInteger(licenseId) && licenseId > 0 : licenseId === undefined)
}
