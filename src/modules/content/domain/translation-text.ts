import type { MoboComBlock, MoboComDocument } from '@/modules/editor/domain/document'
import type { FieldSchema } from '@/modules/editor/domain/fields'
import type { BlockRegistry } from '@/modules/editor/domain/registry'
import type { RichTextDoc, RichTextNode } from '@/modules/editor/domain/rich-text'
import { FORM_SHORTCODE } from '@/modules/forms/domain/embed'
import type { EditorialMedia } from '@/shared/media/editorial'

export type TranslationSection = { blockId: string } | 'title' | 'summary'
type Fragment = { id: number; context: string; text: string; section: TranslationSection; apply: (text: string) => boolean }
const literals = new RegExp(`${FORM_SHORTCODE.source}|${/https?:\/\/[^\s<>"«»]+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\p{Nd}+(?:[.,:/٫٬-]\p{Nd}+)*|⟦[^⟦⟧]*⟧/u.source}`, 'gu')
const token = /⟦\d+⟧/g

export function protectTranslationText(value: string, max: number, save: (text: string) => void) {
  if (!/\p{L}/u.test(value.replace(literals, ''))) return
  const original: string[] = []
  const text = value.trim().replace(literals, match => {
    original.push(match)
    return `⟦${original.length - 1}⟧`
  })
  return { text, apply(candidate: string) {
    const placeholders = candidate.match(token) || []
    const unique = new Set(placeholders)
    if (placeholders.length !== original.length || original.some((_, index) => !unique.has(`⟦${index}⟧`))) return false
    const restored = candidate.trim().replace(token, match => original[Number(match.slice(1, -1))])
    if (!restored || restored.length > max || restored.includes('\u0000')) return false
    save((value.match(/^\s*/)?.[0] || '') + restored + (value.match(/\s*$/)?.[0] || ''))
    return true
  } }
}

export function translationText(source: MoboComDocument, registry: BlockRegistry, title: string, summary: string) {
  const document = structuredClone(source)
  const details = { title, summary }
  const fragments: Fragment[] = []
  let summarySeed = ''
  function collect(value: unknown, context: string, section: TranslationSection, max: number, save: (text: string) => void) {
    if (typeof value !== 'string') return
    const fragment = protectTranslationText(value, max, save)
    if (!fragment) return
    if (context !== 'article title' && summarySeed.length < 320) {
      summarySeed = (summarySeed + ' ' + value).replace(/\s+/g, ' ').trim().slice(0, 320)
    }
    fragments.push({ id: fragments.length, context, section, ...fragment })
  }
  collect(title, 'article title', 'title', 200, text => { details.title = text })

  function rich(node: RichTextNode, context: string, section: TranslationSection) {
    if (node.type === 'codeBlock') return
    if ((node.type === 'legacyGroupImage' || node.type === 'legacyInlineImage') && node.attrs) {
      const image = node.attrs
      collect(image.alt, 'media alternative text', section, 300, text => { image.alt = text })
      return
    }
    if (node.type === 'editorialMedia') {
      const media = node.attrs?.media as EditorialMedia | undefined
      if (media) {
        collect(media.title, 'media title', section, 200, text => { media.title = text })
        collect(media.caption, 'media caption', section, 500, text => { media.caption = text })
      }
      return
    }
    if (node.attrs?.dir === 'rtl' || node.attrs?.dir === 'ltr') node.attrs.dir = 'auto'
    if (node.attrs?.textAlign === 'right' || node.attrs?.textAlign === 'left') node.attrs.textAlign = 'start'
    if (!node.marks?.some(mark => mark.type === 'code')) {
      collect(node.text, context, section, 200_000, text => { node.text = text })
    }
    node.content?.forEach(child => rich(child, context, section))
  }

  function fields(schema: FieldSchema, props: Record<string, unknown>, context: string, section: TranslationSection) {
    for (const [name, field] of Object.entries(schema)) {
      const value = props[name]
      if (field.kind === 'string' && field.role) collect(value, `${context} ${name}`, section, field.max, text => { props[name] = text })
      if (field.kind === 'richText') {
        const doc = value as RichTextDoc | undefined
        doc?.content?.forEach((node, index) => rich(node, `${context} ${name} paragraph ${index + 1}`, section))
      }
      if (field.kind === 'asset' && value && typeof value === 'object') {
        const asset = value as Record<string, unknown>
        collect(asset.alt, 'media alternative text', section, 300, text => { asset.alt = text })
        const formatted = asset.captionRich as RichTextDoc | undefined
        if (formatted?.content?.length) formatted.content.forEach(node => rich(node, 'media caption', section))
        else collect(asset.caption, 'media caption', section, 500, text => { asset.caption = text })
      }
      if (field.kind === 'list' && Array.isArray(value)) {
        value.forEach((item, index) => fields(field.item, item, `${context} ${name} ${index + 1}`, section))
      }
    }
  }
  let blockNumber = 0
  function visit(block: MoboComBlock) {
    const definition = registry.get(block.type)
    if (!definition || definition.dataSource?.kind === 'restricted') return
    if (block.type === 'content.richText') block.props.dir = 'auto'
    fields(definition.fields, block.props, `${block.type} #${++blockNumber}`, { blockId: block.id })
    block.children?.forEach(visit)
  }
  document.blocks.forEach(visit)
  details.summary = (summary.trim() || summarySeed || title).replace(/\s+/g, ' ').slice(0, 320)
  collect(details.summary, 'search description', 'summary', 320, text => { details.summary = text })
  return { document, details, fragments, sourceDetails: { ...details } }
}

export function translatedFragments(batch: readonly Pick<Fragment, 'id' | 'apply'>[], response: string): boolean {
  let data: unknown
  try { data = JSON.parse(response.trim().replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, '')) }
  catch { return false }
  const segments = (data as { segments?: unknown } | null)?.segments
  if (!Array.isArray(segments) || segments.length !== batch.length) return false
  const output = new Map<number, string>()
  for (const segment of segments) {
    if (!Number.isInteger(segment?.id) || typeof segment?.text !== 'string' || output.has(segment.id)) return false
    output.set(segment.id, segment.text)
  }
  return batch.every(item => output.has(item.id) && item.apply(output.get(item.id)!))
}
