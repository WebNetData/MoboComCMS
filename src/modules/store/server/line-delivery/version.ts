import { DELIVERY_CORRECTION_REASONS, revisionFileIds } from '@/modules/store/domain/delivery-revisions'

type Revision = { version: number; reason: string; digitalDelivery?: string; fileIds?: string; createdAt: Date; erasedAt: Date | null }
type Receipt = { version: number; digitalDelivery?: string; deliveredAt: Date; expiresAt: Date | null; erasedAt: Date | null; revisions?: Revision[] }
export type DeliveryVersionSummary = { version: number; reason: string; deliveredAt: string; current: boolean }

export function deliveryVersion(receipt: Receipt, selected?: number) {
  const revisions = receipt.revisions || []
  const published = revisions.reduce<Revision | undefined>((latest, item) => !latest || item.version > latest.version ? item : latest, undefined)
  const currentVersion = published?.version || 1
  const version = selected ?? currentVersion
  const revision = version === 1 ? undefined : revisions.find(item => item.version === version)
  if (version !== 1 && !revision) return null
  return {
    version, currentVersion,
    valid: !receipt.erasedAt && receipt.version === currentVersion && !revision?.erasedAt,
    digitalDelivery: (revision ? revision.digitalDelivery : receipt.digitalDelivery) || '',
    deliveredAt: revision?.createdAt || receipt.deliveredAt,
    fileIds: revision ? revisionFileIds(revision.fileIds || '[]') : null,
    versions: [
      { version: 1, reason: 'تحویل نخست', deliveredAt: receipt.deliveredAt.toISOString(), current: currentVersion === 1 },
      ...revisions.map(item => ({ version: item.version, reason: DELIVERY_CORRECTION_REASONS[item.reason as keyof typeof DELIVERY_CORRECTION_REASONS] || 'اصلاحیه', deliveredAt: item.createdAt.toISOString(), current: item.version === currentVersion })),
    ].sort((a, b) => b.version - a.version) satisfies DeliveryVersionSummary[],
  }
}
