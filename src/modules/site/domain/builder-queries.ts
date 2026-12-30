import { QUERY_ID, readFeedQuery, type BuilderDoc, type BuilderWidget } from './builder'
import { styleName } from './builder-linked-styles'

export const QUERY_LIMIT = 48
export type NamedQuery = {
  id: string
  type: 'posts' | 'products'
  name: string
  values: Record<string, string>
  version: number
  archived?: true
}

export function readNamedQuery(input: unknown): NamedQuery | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const { id, type, name, values, version, archived } = input as Record<string, unknown>
  const label = styleName(name)
  if (typeof id !== 'string' || !QUERY_ID.test(id) || !label || (type !== 'posts' && type !== 'products')) return
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1) return
  if (!values || typeof values !== 'object' || Array.isArray(values)) return
  const query = readFeedQuery(type, values, true)
  if (query.category && !/^(@section|@current|[a-zA-Z0-9-]{1,80})$/.test(query.category)) return
  // Missing or invalid settings must not silently broaden a linked public list.
  // Older kit rows and revisions predate the Journal category, tag and author selectors.
  const fields = values as Record<string, unknown>
  const legacyAuthors = !Object.hasOwn(fields, 'authors') && !Object.hasOwn(fields, 'authorMode')
  const legacyTags = !Object.hasOwn(fields, 'tags') && !Object.hasOwn(fields, 'tagMode')
  const legacyEntries = !Object.hasOwn(fields, 'entries') && !Object.hasOwn(fields, 'entryMode')
  if (query.authors === '@missing' || query.tags === '@missing' || query.entries === '@missing') return
  if (Object.entries(query).some(([key, value]) =>
    !(key === 'relationship' && !Object.hasOwn(fields, key)) &&
    !(legacyEntries && (key === 'entries' || key === 'entryMode')) &&
    !(legacyTags && (key === 'tags' || key === 'tagMode')) &&
    !(legacyAuthors && (key === 'authors' || key === 'authorMode')) &&
    !(key === 'facetMode' && !Object.hasOwn(fields, key)) && fields[key] !== value)) return
  return { id, name: label, type, version, values: query, ...(archived === true && { archived: true }) }
}

export function readNamedQueries(input: unknown): NamedQuery[] {
  if (!Array.isArray(input)) return []
  const byId = new Map<string, NamedQuery>()
  for (const raw of input.slice(0, QUERY_LIMIT)) {
    const query = readNamedQuery(raw)
    if (query && !byId.has(query.id)) byId.set(query.id, query)
  }
  return [...byId.values()]
}

/** The document keeps a usable snapshot. Only the query keys are projected.
 * Archived definitions continue to serve existing links. */
export function resolveQuery(widget: BuilderWidget, query?: NamedQuery): BuilderWidget {
  if (!query || query.id !== widget.props.queryId || widget.type !== query.type) return widget
  const overrides = new Set(widget.props.queryOverrides?.split(','))
  const props = { ...widget.props }
  for (const [key, value] of Object.entries(query.values)) if (!overrides.has(key)) props[key] = value
  return { ...widget, props }
}

export function queryResolver(queries: NamedQuery[] = []) {
  const index = new Map(queries.map(query => [query.id, query]))
  return (doc: BuilderDoc): BuilderDoc => {
    if (!index.size || !doc.sections.some(s => s.columns.some(c => c.widgets.some(w => w.props.queryId)))) return doc
    return { ...doc, sections: doc.sections.map(section => ({
      ...section, columns: section.columns.map(column => ({
        ...column, widgets: column.widgets.map(widget => resolveQuery(widget, index.get(widget.props.queryId))),
      })),
    })) }
  }
}

export function detachQuery(widget: BuilderWidget, query?: NamedQuery) {
  const props = { ...resolveQuery(widget, query).props }
  delete props.queryId
  delete props.queryOverrides
  return props
}

export function copyQuery(widget: BuilderWidget, query: NamedQuery) {
  if (widget.type !== query.type || query.archived) return widget.props
  return { ...detachQuery(widget), ...query.values }
}

export function linkQuery(widget: BuilderWidget, query: NamedQuery) {
  if (widget.type !== query.type || query.archived) return widget.props
  return { ...copyQuery(widget, query), queryId: query.id }
}

/** Keep filters and their modes together when overriding or restoring a linked query. */
export function feedFieldGroup(key: string) {
  if (key === 'authors' || key === 'authorMode') return ['authors', 'authorMode']
  if (key === 'entries' || key === 'entryMode') return ['entries', 'entryMode']
  if (key === 'tags' || key === 'tagMode') return ['tags', 'tagMode']
  return [key]
}

export function resetQueryOverrides(widget: BuilderWidget, query: NamedQuery, field?: string) {
  if (widget.props.queryId !== query.id || widget.type !== query.type) return widget.props
  if (field !== undefined) {
    const overrides = new Set(widget.props.queryOverrides?.split(','))
    if (!Object.hasOwn(query.values, field) || !overrides.delete(field)) return widget.props
    const props = { ...widget.props }
    for (const key of feedFieldGroup(field)) {
      overrides.delete(key)
      props[key] = query.values[key]
    }
    if (overrides.size) props.queryOverrides = [...overrides].join(',')
    else delete props.queryOverrides
    return props
  }
  return { ...detachQuery(widget), ...query.values, queryId: query.id }
}

/** Only an explicit edit of a query setting creates a local override. */
export function editFeedField(widget: BuilderWidget, key: string, value: string, resolved = widget) {
  const props = { ...widget.props, [key]: value }
  if (widget.type === 'media') {
    if (key === 'source' && value !== widget.props.source) {
      props.entries = ''
      props.entrySource = ''
      props.entryMode = 'include'
      props.relation = 'all'
    }
    if (key === 'entries') props.entrySource = value ? widget.props.source : ''
    return props
  }
  if (!props.queryId || (widget.type !== 'posts' && widget.type !== 'products')) return props
  if (!Object.hasOwn(readFeedQuery(widget.type, widget.props, true), key)) return props
  const fields = new Set(props.queryOverrides?.split(','))
  for (const field of feedFieldGroup(key)) {
    fields.add(field)
    if (field !== key) props[field] = resolved.props[field]
  }
  props.queryOverrides = [...fields].join(',')
  return props
}
