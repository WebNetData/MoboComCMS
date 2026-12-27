import { parseJson, type AttributeField } from '@/modules/catalog/server/product-config'
import { colorSwatch } from '@/modules/store/domain/colors'
import type { ShopQuery } from '@/modules/store/domain/store'
import { destinationPauseNotice } from '@/modules/store/server/order-acceptance'
import { db } from '@/platform/database/prisma'

type Summary = { price: number; inStock: boolean; discount: number; rating: number; instant: boolean }
type SpecRow = Parameters<typeof destinationPauseNotice>[0] & {
  categoryId: number | null
  specifications: string
  variants: { id: number; active: boolean; stock: number; attributes: string }[]
}

function readSpecs(value: string): Record<string, string> {
  const raw = parseJson<unknown>(value, null)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(Object.entries(raw).flatMap(([key, item]) =>
    typeof item === 'string' && item.trim() ? [[key, item.trim()]] : [],
  ))
}

function specsFor(row: SpecRow, now: number) {
  const product = readSpecs(row.specifications)
  const variants = row.variants.filter(variant => variant.active).map(variant => ({
    values: readSpecs(variant.attributes),
    available: variant.stock !== 0 && !destinationPauseNotice(row, variant.id, now),
  }))
  const offered = new Map<string, Set<string>>()
  for (const values of [product, ...variants.map(variant => variant.values)]) {
    for (const [key, value] of Object.entries(values)) {
      const entries = offered.get(key) ?? new Set<string>()
      entries.add(value)
      offered.set(key, entries)
    }
  }
  return { product, variants, offered }
}

/** Counts a product once, and requires one active variant to satisfy all variant-level filters. */
function matchesSpecs(specs: ReturnType<typeof specsFor>, tests: [string, string[]][], available: boolean) {
  const variantTests: [string, string[]][] = []
  for (const [key, values] of tests) {
    if (specs.variants.some(variant => Object.hasOwn(variant.values, key))) variantTests.push([key, values])
    else if (!Object.hasOwn(specs.product, key) || !values.includes(specs.product[key])) return false
  }
  return !variantTests.length || specs.variants.some(variant =>
    (!available || variant.available) && variantTests.every(([key, values]) => values.includes(variant.values[key])),
  )
}

export async function listingFacets(query: ShopQuery, now: Date) {
  const categories = await db.productCategory.findMany({ select: { id: true, parentId: true, attributeGroupId: true } }).catch(() => [])
  const byCategory = new Map(categories.map(row => [row.id, row]))
  const groups = await db.productAttributeGroup.findMany({
    where: { id: { in: [...new Set(categories.flatMap(row => row.attributeGroupId ? [row.attributeGroupId] : []))] } },
    select: { id: true, fields: true },
    orderBy: { id: 'asc' },
  }).catch(() => [])
  const definitions = groups.map(group => {
    const raw = parseJson<AttributeField[]>(group.fields, [])
    return { id: group.id, fields: Array.isArray(raw) ? raw.filter(field => field?.key) : [] }
  })
  const activeGroups = new Set<number>()
  const visitedCategories = new Set<number>()
  const knownSpecs = new Set(definitions.flatMap(group => group.fields.map(field => field.key)))
  const choices = new Set(definitions.flatMap(group => group.fields.filter(field => field.kind === 'color' || field.kind === 'select').map(field => field.key)))
  const rawValues = new Map<string, Set<string>>()
  const facets = new Map<string, Map<string, number>>()
  const selected = Object.entries(query.specs)
  const toggles = { available: 0, discounted: 0, instant: 0, rating4: 0, rating3: 0 }

  function visitCategory(categoryId: number | null) {
    if (!categoryId || visitedCategories.has(categoryId)) return
    visitedCategories.add(categoryId)
    for (let at = byCategory.get(categoryId), depth = 0; at && depth < 20; at = at.parentId ? byCategory.get(at.parentId) : undefined, depth++) {
      if (at.attributeGroupId) {
        activeGroups.add(at.attributeGroupId)
        break
      }
    }
  }

  function observe(row: SpecRow, card: Summary) {
    visitCategory(row.categoryId)
    const hasSpecs = row.specifications !== '{}' || row.variants.some(variant => variant.active && variant.attributes !== '{}')
    const specs = selected.length || (knownSpecs.size && hasSpecs) ? specsFor(row, now.getTime()) : null
    function keep(skip = '', facet?: [string, string]) {
      if (skip !== 'price' && ((query.min && card.price < query.min) || (query.max && card.price > query.max))) return false
      if (skip !== 'available' && query.available && !card.inStock) return false
      if (skip !== 'discounted' && query.discounted && card.discount <= 0) return false
      if (skip !== 'instant' && query.instant && !card.instant) return false
      if (skip !== 'rating' && card.rating < query.rating) return false
      if (!specs) return true
      const tests = facet ? [...selected.filter(([key]) => key !== facet[0]), [facet[0], [facet[1]]] as [string, string[]]] : selected
      return matchesSpecs(specs, tests, skip !== 'available' && query.available)
    }
    for (const [key, values] of specs?.offered ?? []) {
      if (!knownSpecs.has(key)) continue
      const counts = facets.get(key) ?? new Map<string, number>()
      const seen = rawValues.get(key) ?? new Set<string>()
      for (const value of values) {
        if (seen.size < 13) seen.add(value)
        // A text-only field with more than 12 values is omitted from the UI.
        if (!choices.has(key) && seen.size > 12) {
          counts.clear()
          continue
        }
        if (keep('', [key, value])) counts.set(value, (counts.get(value) ?? 0) + 1)
      }
      facets.set(key, counts)
      rawValues.set(key, seen)
    }
    if (card.inStock && keep('available') && (!specs || matchesSpecs(specs, selected, true))) toggles.available++
    if (card.discount > 0 && keep('discounted')) toggles.discounted++
    if (card.instant && keep('instant')) toggles.instant++
    if (card.rating >= 3 && keep('rating')) {
      toggles.rating3++
      if (card.rating >= 4) toggles.rating4++
    }
    return { matches: keep(), matchesWithoutPrice: keep('price') }
  }

  function result() {
    const seen = new Set<string>()
    const fields: AttributeField[] = []
    for (const group of definitions) {
      if (!activeGroups.has(group.id)) continue
      for (const field of group.fields) {
        if (seen.has(field.key)) continue
        seen.add(field.key)
        if (field.kind === 'select' || field.kind === 'color') fields.push(field)
        else {
          const size = rawValues.get(field.key)?.size ?? 0
          if (size >= 2 && size <= 12) fields.push({ ...field, options: [] })
        }
      }
    }
    const specFacets = fields.slice(0, 10).map(field => {
      const counts = facets.get(field.key) ?? new Map<string, number>()
      const order = (value: string) => {
        const index = field.options.indexOf(value)
        return index < 0 ? 999 : index
      }
      const values = [...new Set([...counts.keys(), ...(query.specs[field.key] || [])])]
        .map(value => ({ value, count: counts.get(value) ?? 0 }))
        .sort((a, b) => order(a.value) - order(b.value) || b.count - a.count || a.value.localeCompare(b.value, 'fa'))
      return { key: field.key, label: field.label, color: field.kind === 'color' || (values.length > 0 && values.every(item => !!colorSwatch(item.value))), values }
    }).filter(facet => facet.values.length > 1 || (query.specs[facet.key]?.length ?? 0) > 0)
    return { specFacets, toggles }
  }

  return { observe, result }
}
