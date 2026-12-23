import { createHash } from 'node:crypto'
import { BLOCK_ID, DOCUMENT_LIMITS, walkBlocks, type MoboComBlock, type MoboComDocument } from '@/modules/editor/domain/document'
import type { TranslationSection } from '../../domain/translation-text'

type Details = { title: string; summary: string }
type BlockState = { id: string; parent: string | null; digest: string }
type LayoutNode = { id: string; children: LayoutNode[] }
type DocumentState = { title: string; summary: string; blocks: BlockState[] }
export type TranslationSourceState = DocumentState & { stamp: string }
export type TranslationBaseline = { version: 1; source: TranslationSourceState; draft: DocumentState }

export class TranslationMergeConflict extends Error {}

function digest(value: unknown) {
  const json = JSON.stringify(value, (_key, item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item
    return Object.fromEntries(Object.entries(item).sort(([first], [second]) => first < second ? -1 : first > second ? 1 : 0))
  })
  return createHash('sha256').update(json).digest('hex')
}

function documentState(document: MoboComDocument, details: Details): DocumentState {
  const blocks: BlockState[] = []
  walkBlocks(document.blocks, (block, _, __, parent) => {
    const { type, version, props, lock } = block
    blocks.push({ id: block.id, parent: parent?.id ?? null, digest: digest({ type, version, props, lock }) })
  })
  return { title: digest(details.title.trim()), summary: digest(details.summary.trim()), blocks }
}

export function translationSourceState(stamp: string, document: MoboComDocument, details: Details): TranslationSourceState {
  return { ...documentState(document, details), stamp }
}

export function serializeTranslationBaseline(source: TranslationSourceState, document: MoboComDocument, details: Details,
  preserved?: { baseline: TranslationBaseline; changed: (section: TranslationSection) => boolean }) {
  const draft = documentState(document, details)
  if (preserved) {
    const previous = new Map(preserved.baseline.draft.blocks.map(block => [block.id, block.digest]))
    draft.blocks = draft.blocks.map(block => {
      const earlier = previous.get(block.id)
      return earlier && !preserved.changed({ blockId: block.id }) ? { ...block, digest: earlier } : block
    })
    for (const field of ['title', 'summary'] as const) {
      if (!preserved.changed(field)) draft[field] = preserved.baseline.draft[field]
    }
  }
  return JSON.stringify({ version: 1, source, draft } satisfies TranslationBaseline)
}

const isDigest = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)

function isDocumentState(input: unknown): input is DocumentState {
  if (!input || typeof input !== 'object') return false
  const value = input as Partial<DocumentState>
  if (!isDigest(value.title) || !isDigest(value.summary) || !Array.isArray(value.blocks) || value.blocks.length > DOCUMENT_LIMITS.maxBlocks) return false
  const seen = new Set<string>()
  return value.blocks.every(block => {
    if (!block || typeof block.id !== 'string' || !BLOCK_ID.test(block.id) || seen.has(block.id)
      || (block.parent !== null && !seen.has(block.parent)) || !isDigest(block.digest)) return false
    seen.add(block.id)
    return true
  })
}

export function readTranslationBaseline(raw: string): TranslationBaseline | null {
  if (!raw || raw.length > 1024 * 1024) return null
  try {
    const value = JSON.parse(raw)
    return value?.version === 1 && isDocumentState(value.source) && isDigest(value.source.stamp) && isDocumentState(value.draft)
      ? value : null
  } catch { return null }
}

function childrenByParent(state: DocumentState) {
  const result = new Map<string | null, string[]>()
  for (const block of state.blocks) {
    const group = result.get(block.parent) ?? []
    group.push(block.id)
    result.set(block.parent, group)
  }
  return result
}

const equalOrder = (first: readonly string[], second: readonly string[]) =>
  first.length === second.length && first.every((id, index) => second[index] === id)

function mergeLayout(before: DocumentState, source: DocumentState, draft: DocumentState) {
  const oldGroups = childrenByParent(before)
  const sourceGroups = childrenByParent(source)
  const merged = childrenByParent(draft)
  for (const parent of new Set([...oldGroups.keys(), ...sourceGroups.keys()])) {
    const old = oldGroups.get(parent) ?? []
    const next = sourceGroups.get(parent) ?? []
    if (equalOrder(old, next)) continue
    const current = merged.get(parent) ?? []
    if (!equalOrder(old, current) && !equalOrder(next, current)) throw new TranslationMergeConflict()
    merged.set(parent, next)
  }
  return merged
}

export function prepareTranslationMerge(baseline: TranslationBaseline, source: TranslationSourceState, document: MoboComDocument, details: Details) {
  const draft = documentState(document, details)
  const earlierSource = new Map(baseline.source.blocks.map(block => [block.id, block]))
  const earlierDraft = new Map(baseline.draft.blocks.map(block => [block.id, block]))
  const currentSource = new Map(source.blocks.map(block => [block.id, block]))
  const currentDraft = new Map(draft.blocks.map(block => [block.id, block]))
  const changedBlocks = new Set<string>()
  const changedDetails = new Set<keyof Details>()

  for (const block of source.blocks) {
    const before = earlierSource.get(block.id)
    if (before?.digest === block.digest) continue
    const current = currentDraft.get(block.id)
    if (before ? !current || current.digest !== earlierDraft.get(block.id)?.digest : !!current) throw new TranslationMergeConflict()
    changedBlocks.add(block.id)
  }
  for (const field of ['title', 'summary'] as const) {
    if (baseline.source[field] === source[field]) continue
    if (baseline.draft[field] !== draft[field]) throw new TranslationMergeConflict()
    changedDetails.add(field)
  }
  const retained = new Set(currentDraft.keys())
  for (const id of earlierSource.keys()) {
    if (currentSource.has(id)) continue
    const current = currentDraft.get(id)
    if (current && current.digest !== earlierDraft.get(id)?.digest) throw new TranslationMergeConflict()
    retained.delete(id)
  }
  for (const id of currentSource.keys()) if (!earlierSource.has(id)) retained.add(id)
  const groups = mergeLayout(baseline.source, source, draft)
  const visited = new Set<string>()
  const layout = (parent: string | null, depth: number): LayoutNode[] =>
    (groups.get(parent) ?? []).map(id => {
      if (!retained.has(id) || visited.has(id) || depth > DOCUMENT_LIMITS.maxDepth) throw new TranslationMergeConflict()
      visited.add(id)
      return { id, children: layout(id, depth + 1) }
    })
  const structure = layout(null, 1)
  if (visited.size !== retained.size || visited.size > DOCUMENT_LIMITS.maxBlocks) throw new TranslationMergeConflict()

  const currentBlocks = new Map<string, MoboComBlock>()
  walkBlocks(document.blocks, block => currentBlocks.set(block.id, block))
  return {
    changed: (section: TranslationSection) => typeof section === 'string' ? changedDetails.has(section) : changedBlocks.has(section.blockId),
    merge(generated: MoboComDocument, copy: Details) {
      const generatedBlocks = new Map<string, MoboComBlock>()
      walkBlocks(generated.blocks, block => generatedBlocks.set(block.id, block))
      function compose(nodes: typeof structure): MoboComBlock[] {
        return nodes.map(({ id, children }) => {
          const block = (changedBlocks.has(id) ? generatedBlocks : currentBlocks).get(id)
          if (!block) throw new TranslationMergeConflict()
          const { children: originalChildren, ...local } = block
          const nested = compose(children)
          return nested.length || originalChildren ? { ...local, children: nested } : local
        })
      }
      return {
        document: { ...generated, blocks: compose(structure) },
        title: changedDetails.has('title') ? copy.title : details.title,
        summary: changedDetails.has('summary') ? copy.summary : details.summary,
      }
    },
  }
}
