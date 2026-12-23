import { isModuleEnabled } from '@/extensions/server/modules'
import type { MoboComBlock, MoboComDocument } from '@/modules/editor/domain/document'
import type { BlockRegistry } from '@/modules/editor/domain/registry'
import { documentFacts } from '@/modules/editor/domain/render'
import { readDocument } from '@/modules/editor/domain/validate'
import { editorRegistry } from '@/modules/editor/server/blocks/registry'
import { db } from '@/platform/database/prisma'
import { normalizePersian } from '@/shared/text/persian'

/** Published editorial prose is searchable by guests without resolving any dynamic or restricted blocks. */
export function publicationBodyText(document: MoboComDocument, registry: BlockRegistry) {
  function publicBlocks(blocks: readonly MoboComBlock[]): MoboComBlock[] {
    return blocks.flatMap(block => {
      const definition = registry.get(block.type)
      if (!definition || definition.kind !== 'static' || definition.owner || definition.dataSource) return []
      return [block.children ? { ...block, children: publicBlocks(block.children) } : block]
    })
  }
  return documentFacts({ ...document, blocks: publicBlocks(document.blocks) }, registry).text
}

export function createPublicationBodyReader() {
  const registry = editorRegistry()
  return (stored: string) => publicationBodyText(readDocument(stored, registry).document, registry)
}

/** Fill earlier publications in batches without touching the editor's optimistic revision. */
export async function backfillPublicationSearchText() {
  if (!await isModuleEnabled('search')) return 0
  const rows = await db.contentTranslation.findMany({
    where: { liveSearchText: null, publishedAt: { not: null }, publicationUpdated: { not: null } },
    select: { id: true, updatedAt: true, publicationUpdated: true, liveDocument: true },
    orderBy: { id: 'asc' }, take: 32,
  })
  if (!rows.length) return 0
  const textOf = createPublicationBodyReader()
  let indexed = 0
  for (const row of rows) {
    const result = await db.contentTranslation.updateMany({
      where: {
        id: row.id, updatedAt: row.updatedAt, publicationUpdated: row.publicationUpdated,
        publishedAt: { not: null }, liveSearchText: null,
      },
      data: { liveSearchText: normalizePersian(textOf(row.liveDocument)), updatedAt: row.updatedAt },
    })
    indexed += result.count
  }
  return indexed
}
