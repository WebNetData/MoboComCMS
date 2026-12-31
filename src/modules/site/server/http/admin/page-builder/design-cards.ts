import type { BuilderDoc, BuilderWidget } from '@/modules/site/domain/builder'
import type { DesignFragment } from '@/modules/site/domain/builder-design-file'
import { isModuleEnabled } from '@/extensions/server/modules'
import { builderMediaModule } from '@/modules/site/domain/builder-content'
import { closedSectionPlugins } from '@/modules/site/server/maintenance'
import { BUNDLED_TEMPLATES } from '@/modules/site/domain/builder-templates'
import { isLoopTemplate, usesMediaCards } from '@/modules/site/domain/builder-loop'
import { styleName } from '@/modules/site/domain/builder-linked-styles'
import { builderRevision, listUserTemplates } from '@/modules/site/server/builder'
import { validMappings } from './design-styles'

type CardType = 'posts' | 'products' | 'media'
type CardField = 'cardId' | 'alternateCardId'
export type FileCard = { type: CardType; name: string; refs: { widget: string; field: CardField }[] }
type CardTemplate = { id: string; name: string; doc: BuilderDoc }
const CARD_LIMIT = 64
const fields: CardField[] = ['cardId', 'alternateCardId']

function cardType(widget: BuilderWidget): CardType | undefined {
  if (widget.type === 'posts' || widget.type === 'products') return widget.type
  if (widget.type === 'media' && usesMediaCards(widget)) return 'media'
}

async function catalog() {
  const user = await listUserTemplates()
  const items: CardTemplate[] = [
    ...BUNDLED_TEMPLATES.map(item => ({ id: item.id, name: item.fa, doc: item.doc })),
    ...user.map(item => ({ id: item.id, name: item.name, doc: item.doc })),
  ]
  return new Map(items.map(item => [item.id, item]))
}

function widgets(doc: BuilderDoc) {
  return doc.sections.flatMap(section => section.columns.flatMap(column => column.widgets))
}

async function mediaAvailable(doc: BuilderDoc) {
  const modules = new Set(widgets(doc).filter(usesMediaCards).map(w => builderMediaModule(w.props.source)))
  if (!modules.size) return true
  const closed = await closedSectionPlugins()
  return (await Promise.all([...modules].map(id => !closed.has(id) && isModuleEnabled(id)))).every(Boolean)
}

export async function exportCards(doc: BuilderDoc): Promise<FileCard[] | null | undefined> {
  const candidates = widgets(doc).flatMap(widget => fields
    .filter(field => !!widget.props[field]).map(field => ({ widget, field })))
  if (!candidates.length) return undefined
  if (!await mediaAvailable(doc)) return null
  const templates = await catalog()
  const used = new Map<string, FileCard>()
  for (const { widget, field } of candidates) {
    const type = cardType(widget)
    if (!type) return null
    const id = widget.props[field]
    const template = templates.get(id)
    if (!template || !isLoopTemplate(template.doc, type === 'media')) return null
    const key = type + ':' + id
    const name = styleName(template.name)
    if (!name) return null
    const group: FileCard = used.get(key) ?? { type, name, refs: [] }
    group.refs.push({ widget: widget.id, field })
    used.set(key, group)
    if (used.size > CARD_LIMIT) return null
    widget.props[field] = ''
  }
  return used.size ? [...used.values()] : undefined
}

export function readFileCards(raw: unknown, doc: BuilderDoc): FileCard[] | undefined {
  if (!Array.isArray(raw) || !raw.length || raw.length > CARD_LIMIT) return
  const available = new Map(widgets(doc).flatMap(widget => fields
    .map(field => [widget.id + ':' + field, widget] as const)))
  const result: FileCard[] = []
  for (const item of raw) {
    const name = styleName(item?.name)
    if (!name || !['posts', 'products', 'media'].includes(item.type) || !Array.isArray(item.refs) ||
      !item.refs.length || item.refs.length > available.size) return
    const refs: FileCard['refs'] = []
    for (const ref of item.refs) {
      if (!ref || typeof ref.widget !== 'string' || !['cardId', 'alternateCardId'].includes(ref.field) || Object.keys(ref).length !== 2) return
      const widget = available.get(ref.widget + ':' + ref.field)
      if (!widget || cardType(widget) !== item.type || widget.props[ref.field]) return
      available.delete(ref.widget + ':' + ref.field)
      refs.push({ widget: ref.widget, field: ref.field })
    }
    result.push({ type: item.type, name, refs })
  }
  if (widgets(doc).some(widget => fields.some(field => !!widget.props[field]))) return
  return result
}

export async function mapFileCards(design: DesignFragment, cards: FileCard[], mappings: unknown) {
  if (!await mediaAvailable(design.fragment)) return { unavailableQueries: true }
  const templates = await catalog()
  const types = [...new Set(cards.map(item => item.type))]
  const targets = [...templates.values()].flatMap(template => types
    .filter(type => isLoopTemplate(template.doc, type === 'media'))
    .map(type => ({ id: template.id, name: styleName(template.name) || template.id, type,
      revision: builderRevision(JSON.stringify([template.id, template.name, template.doc])) })))
  if (mappings === undefined) return {
    ...design,
    cardSources: cards.map(({ name, type, refs }) => ({
      name, type, count: refs.length, alternate: refs.filter(ref => ref.field === 'alternateCardId').length,
      firstLayer: refs[0].widget, firstField: refs[0].field,
    })),
    cardTargets: targets,
  }
  if (!validMappings(mappings, cards.length) || mappings.length !== cards.length) return null
  const elements = new Map(widgets(design.fragment).map(widget => [widget.id, widget]))
  for (const { source, target, revision } of mappings) {
    const item = cards[source]
    const destination = targets.find(card => card.id === target && card.type === item.type && card.revision === revision)
    if (!destination) return { changedCards: true }
    for (const ref of item.refs) {
      const widget = elements.get(ref.widget)
      if (!widget || cardType(widget) !== item.type) return null
      widget.props[ref.field] = target
    }
  }
  return design
}
