import type { Prisma } from '@prisma/client'
import type { VocabularySection } from '@/modules/vocabulary/domain/registry'

export const vocabularyOrder: Prisma.VocabularyOrderByWithRelationInput[] = [{ sortOrder: 'asc' }, { id: 'asc' }]

/**
 * Names an item is saved with, for name lists that also take what imports bring in English: a wanted name matches an
 * entry by its code or its English name (case-insensitive), and is saved as the code ("Drama" → "درام"). Otherwise as
 * knownCodes: inactive entries only where the item already had them, unknown names dropped, in the list's order.
 */
export async function knownNames(tx: Pick<Prisma.TransactionClient, 'vocabulary'>, section: VocabularySection, list: string, wanted: string[], had: string[]) {
  const key = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase()
  const want = new Set(wanted.map(key)), kept = new Set(had)
  const rows = await tx.vocabulary.findMany({ where: { section, list }, orderBy: vocabularyOrder, select: { code: true, nameEn: true, active: true } })
  return [...new Set(rows.filter((row) => (want.has(key(row.code)) || (row.nameEn && want.has(key(row.nameEn)))) && (row.active || kept.has(row.code))).map((row) => row.code))]
}
