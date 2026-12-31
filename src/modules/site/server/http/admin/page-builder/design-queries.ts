import { isModuleEnabled } from '@/extensions/server/modules'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { readFeedQuery, type BuilderDoc } from '@/modules/site/domain/builder'
import type { DesignFragment } from '@/modules/site/domain/builder-design-file'
import { styleName } from '@/modules/site/domain/builder-linked-styles'
import { loopCardIds } from '@/modules/site/domain/builder-loop'
import { linkQuery, QUERY_LIMIT, type NamedQuery } from '@/modules/site/domain/builder-queries'
import { builderRevision } from '@/modules/site/server/builder'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { validMappings } from './design-styles'

type Feed = NamedQuery['type']
type QueryOverride = Record<string, string>
export type FileQuery = { type: Feed; name: string; widgets: string[]; overrides?: Record<string, QueryOverride> }

// These settings describe presentation and delivery. Selectors containing local
// IDs or slugs stay with the destination query and are never copied between sites.
const PORTABLE_QUERY_FIELDS = new Set([
  'sort', 'featured', 'skip', 'limit', 'kind', 'filter', 'paging', 'pageSize',
  'facetMode', 'relationship',
])

function feeds(doc: BuilderDoc) {
  return doc.sections.flatMap(s => s.columns.flatMap(c => c.widgets.filter(
    w => w.type === 'posts' || w.type === 'products',
  )))
}

// A review snapshot must never turn a missing selection into an unrestricted feed.
const placeholder = (type: Feed) => readFeedQuery(type, { entries: '@missing' }, true)

async function available(queries: FileQuery[]) {
  const closed = await closedSectionPlugins()
  if (queries.some(q => q.type === 'posts') && (closed.has('journal') || !await isModuleEnabled('journal'))) return false
  if (queries.some(q => q.type === 'products') && (closed.has('store') || !await isStoreEnabled())) return false
  return true
}

/** Work on a validated copy. Replace the entire snapshot, including navigation
 * and local numeric selectors. Never guess which overrides should travel. */
export async function exportQueries(doc: BuilderDoc, library: NamedQuery[] = []) {
  const used = new Map<string, FileQuery>()
  for (const widget of feeds(doc)) {
    const { queryId, queryOverrides } = widget.props
    const source = library.find(q => q.id === queryId && q.type === widget.type)
    const fields = typeof queryOverrides === 'string' ? [...new Set(queryOverrides.split(',').filter(Boolean))] : []
    if (!source || loopCardIds(widget).length || fields.some(key =>
      !PORTABLE_QUERY_FIELDS.has(key) || !Object.hasOwn(source.values, key) || typeof widget.props[key] !== 'string' ||
      readFeedQuery(source.type, { entries: '@missing', [key]: widget.props[key] }, true)[key] !== widget.props[key])) return null
    const group = used.get(source.id) ?? { type: source.type, name: source.name, widgets: [] as string[] }
    group.widgets.push(widget.id)
    if (fields.length) {
      group.overrides ??= {}
      group.overrides[widget.id] = Object.fromEntries(fields.sort().map(key => [key, widget.props[key]]))
    }
    used.set(source.id, group)
    delete widget.props.queryId
    delete widget.props.queryOverrides
    Object.assign(widget.props, placeholder(source.type))
  }
  if (!used.size) return undefined
  const queries = [...used.values()]
  return await available(queries) ? queries : null
}

export function readFileQueries(raw: unknown, doc: BuilderDoc): FileQuery[] | undefined {
  if (!Array.isArray(raw) || !raw.length || raw.length > QUERY_LIMIT) return
  const remaining = new Map(feeds(doc).map(w => [w.id, w]))
  const result: FileQuery[] = []
  for (const item of raw) {
    const name = styleName(item?.name)
    if (!name || (item.type !== 'posts' && item.type !== 'products') ||
      !Array.isArray(item.widgets) || !item.widgets.length || item.widgets.length > remaining.size) return
    const rawOverrides = item?.overrides
    if (rawOverrides !== undefined && (!rawOverrides || typeof rawOverrides !== 'object' || Array.isArray(rawOverrides))) return
    const overrides: Record<string, QueryOverride> = {}
    if (rawOverrides && Object.keys(rawOverrides).some(id => !item.widgets.includes(id))) return
    const expected = placeholder(item.type)
    for (const id of item.widgets) {
      const widget = remaining.get(id)
      if (!widget || widget.type !== item.type || widget.props.queryId || loopCardIds(widget).length ||
        Object.entries(expected).some(([key, value]) => widget.props[key] !== value)) return
      const raw = rawOverrides?.[id]
      if (raw !== undefined) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
        const fields = Object.keys(raw)
        const normalized = readFeedQuery(item.type, { entries: '@missing', ...raw }, true)
        if (!fields.length || fields.length > 10 || fields.some(key =>
          !PORTABLE_QUERY_FIELDS.has(key) || typeof raw[key] !== 'string' || normalized[key] !== raw[key])) return
        overrides[id] = Object.fromEntries(fields.sort().map(key => [key, raw[key]]))
      }
      remaining.delete(id)
    }
    result.push({ type: item.type, name, widgets: item.widgets, ...(Object.keys(overrides).length ? { overrides } : {}) })
  }
  if (!remaining.size) return result
}

export async function mapFileQueries(design: DesignFragment, queries: FileQuery[], mappings: unknown, library: NamedQuery[] = []) {
  if (!await available(queries)) return { unavailableQueries: true }
  const targets = library.filter(q => !q.archived && queries.some(source => source.type === q.type))
  const queryTargets = targets.map(({ id, name, type, version, values }) => ({
    id, name, type, revision: builderRevision(JSON.stringify([id, name, type, version, values])),
  }))
  if (mappings === undefined) return {
    ...design, queryTargets,
    querySources: queries.map(({ name, type, widgets }) => ({ name, type, count: widgets.length, firstLayer: widgets[0] })),
  }
  if (!validMappings(mappings, queries.length) || mappings.length !== queries.length) return null
  const widgets = new Map(feeds(design.fragment).map(w => [w.id, w]))
  for (const { source, target, revision } of mappings) {
    const index = queryTargets.findIndex(t => t.id === target && t.type === queries[source].type && t.revision === revision)
    if (index === -1) return { changedQueries: true }
    for (const id of queries[source].widgets) {
      const widget = widgets.get(id)
      if (!widget) return null
      widget.props = linkQuery(widget, targets[index])
      const overrides = queries[source].overrides?.[id]
      if (overrides) widget.props = {
        ...widget.props,
        ...overrides,
        queryOverrides: Object.keys(overrides).sort().join(','),
      }
      if (widget.props.queryId !== target) return null
    }
  }
  return design
}
