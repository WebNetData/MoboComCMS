import { createHash } from 'node:crypto'
import type { ItemCard } from '../registry'
import { CATALOG_FRAGMENT_MAX, splitCatalogBody } from './catalog-body'

type Copy = { title: string; summary: string; body: string }
type Body = NonNullable<ReturnType<typeof splitCatalogBody>>
type Unit = { source: string; draft: string; kind: string }
type Baseline = {
  version: 1
  stamp: string
  source: Copy
  draft: Copy
  body: { format: Body['format']; units: Unit[] } | null
}

export class CatalogRefreshConflict extends Error {
  constructor(readonly section: keyof Copy = 'body') { super('Catalog translation needs review') }
}

const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const isHash = (value: unknown) => typeof value === 'string' && /^[a-f\d]{64}$/.test(value)
const digestCopy = (copy: Copy) => ({ title: hash(copy.title), summary: hash(copy.summary), body: hash(copy.body) })
const digestSource = (source: ItemCard) => ({
  title: hash(source.title),
  summary: hash([source.subtitle, source.summary, source.subtitle || source.summary ? '' : source.title]),
  body: hash(source.catalogBody ?? ''),
})
const split = (text: string) => splitCatalogBody(text.trim())

export function catalogTranslationBaseline(stamp: string, source: ItemCard, draft: Copy): string {
  const original = split(source.catalogBody ?? '')
  const translated = split(draft.body)
  const aligned = original && translated && original.format === translated.format
    && original.parts.length === translated.parts.length
    && original.parts.every((part, index) => part.kind === translated.parts[index].kind)
  const baseline: Baseline = {
    version: 1,
    stamp,
    source: digestSource(source),
    draft: digestCopy(draft),
    body: aligned ? {
      format: original.format,
      units: original.parts.map((part, index) => ({
        source: hash(part.value), draft: hash(translated.parts[index].value), kind: part.kind,
      })),
    } : null,
  }
  return JSON.stringify(baseline)
}

export function readCatalogTranslationBaseline(raw: string): Baseline | null {
  if (!raw || raw.length > 25000) return null
  try {
    const data = JSON.parse(raw) as Partial<Baseline> | null
    if (!data || data.version !== 1 || !isHash(data.stamp)) return null
    for (const copy of [data.source, data.draft]) {
      if (!copy || !isHash(copy.title) || !isHash(copy.summary) || !isHash(copy.body)) return null
    }
    const { body } = data
    if (body !== null && (!body || !['text', 'html'].includes(body.format)
      || !Array.isArray(body.units) || body.units.length > CATALOG_FRAGMENT_MAX
      || !body.units.every(unit => unit && typeof unit.kind === 'string' && isHash(unit.source) && isHash(unit.draft)))) return null
    return data as Baseline
  } catch {
    return null
  }
}

function planBody(baseline: Baseline, source: string, draft: string) {
  const next = split(source)
  const current = split(draft)
  const before = baseline.body
  if (!next || !current || !before || current.format !== before.format
    || current.parts.length !== before.units.length
    || current.parts.some((part, index) => part.kind !== before.units[index].kind)) throw new CatalogRefreshConflict()

  const originalByHash = new Map<string, number[]>()
  const edited = before.units.map((unit, index) => hash(current.parts[index].value) !== unit.draft)
  if (before.format === next.format) {
    before.units.forEach((unit, index) => {
      const positions = originalByHash.get(unit.source)
      if (positions) positions.push(index)
      else originalByHash.set(unit.source, [index])
    })
    const counts = new Map<string, number>()
    next.parts.forEach(part => {
      const digest = hash(part.value)
      counts.set(digest, (counts.get(digest) ?? 0) + 1)
    })
    for (const [digest, positions] of originalByHash) {
      if (positions.length > 1 && (counts.get(digest) ?? 0) !== positions.length
        && new Set(positions.map(index => current.parts[index].value)).size > 1) throw new CatalogRefreshConflict()
    }
  }

  const matched = new Set<number>()
  const parts = next.parts.map(part => {
    const position = originalByHash.get(hash(part.value))?.shift()
    if (position === undefined) return part.literal ? { translated: part.value } : { source: part.value }
    matched.add(position)
    return { translated: current.parts[position].value }
  })
  if (edited.some((changed, index) => changed && !matched.has(index))) throw new CatalogRefreshConflict()
  return { format: next.format, parts }
}

export function prepareCatalogRefresh(baseline: Baseline, source: ItemCard, draft: Copy) {
  const current = digestSource(source)
  const target = digestCopy(draft)
  const metadata = (['title', 'summary'] as const).filter(field => current[field] !== baseline.source[field])
  const overlap = metadata.find(field => target[field] !== baseline.draft[field])
  if (overlap) throw new CatalogRefreshConflict(overlap)
  const body = current.body !== baseline.source.body
    ? planBody(baseline, source.catalogBody ?? '', draft.body)
    : undefined
  return { metadata, body }
}
