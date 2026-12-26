import { DomUtils, parseDocument } from 'htmlparser2'
import sanitizeHtml from 'sanitize-html'
import { protectTranslationText } from '../../domain/translation-text'

export const CATALOG_BODY_MAX = 12000
const markup = /<[a-z][^>]*>/i
const tags = [
  'p', 'div', 'span', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code',
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark', 'sub', 'sup', 'ul', 'ol', 'li',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'a', 'img', 'figure', 'figcaption',
]
const supportedTags = new Set(tags)
export const CATALOG_FRAGMENT_MAX = 120
const safeHtml = (html: string) => sanitizeHtml(html, {
  allowedTags: tags,
  allowedAttributes: {
    '*': ['dir'],
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    ol: ['start'], td: ['rowspan', 'colspan'], th: ['rowspan', 'colspan', 'scope'],
  },
  allowedSchemes: ['https', 'http', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['https', 'http'] },
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: attribs.target === '_blank' ? { ...attribs, rel: 'noopener noreferrer' } : attribs,
    }),
  },
})

export function catalogBodyInput(value: unknown, limit = CATALOG_BODY_MAX): string | null {
  if (typeof value !== 'string' || value.length > limit || value.includes('\u0000')) return null
  if (!markup.test(value)) return /[<>]/.test(value) ? null : value.trim()
  const html = safeHtml(value).trim()
  return html && html.length <= limit ? html : null
}

export function catalogBodyHtml(value: string): string {
  return markup.test(value) ? safeHtml(value) : ''
}

function catalogTree(source: string) {
  const original = parseDocument(source)
  const nodes = original.children.map(node => ({ node, depth: 1 }))
  while (nodes.length) {
    const { node, depth } = nodes.pop()!
    if (depth > 40 || (DomUtils.isTag(node) && !supportedTags.has(node.name))) return null
    if (DomUtils.hasChildren(node)) nodes.push(...node.children.map(child => ({ node: child, depth: depth + 1 })))
  }
  return parseDocument(safeHtml(source))
}

type CatalogBodyFormat = 'html' | 'text'
type BodyPart = { kind: string; value: string; literal?: boolean }
const containers = new Set(['div', 'blockquote', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr'])
const bodyBlockTags = new Set([...containers, 'p', 'th', 'td', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figure', 'pre'])
const serialization = { encodeEntities: 'utf8' as const }

function htmlBodyParts(tree: NonNullable<ReturnType<typeof catalogTree>>) {
  const parts: BodyPart[] = []
  function visit(node: typeof tree.children[number]) {
    if (parts.length > CATALOG_FRAGMENT_MAX) return
    const value = DomUtils.getOuterHTML(node, serialization)
    if (DomUtils.isTag(node) && containers.has(node.name)
      && node.children.some(child => DomUtils.isTag(child) && bodyBlockTags.has(child.name))) {
      const closing = `</${node.name}>`
      const inner = DomUtils.getInnerHTML(node, serialization)
      parts.push({ kind: `${node.name}:open`, value: value.slice(0, value.length - inner.length - closing.length), literal: true })
      node.children.forEach(visit)
      parts.push({ kind: `${node.name}:close`, value: closing, literal: true })
    } else {
      parts.push({ kind: DomUtils.isTag(node) ? node.name : node.type, value })
    }
  }
  tree.children.forEach(visit)
  return parts
}

export function splitCatalogBody(source: string) {
  if (source.length > CATALOG_BODY_MAX) return null
  if (!source) return { format: 'text' as const, parts: [] as BodyPart[] }
  if (!markup.test(source)) {
    const parts: BodyPart[] = source.split(/\r?\n/).map(value => ({ kind: 'text', value }))
    return parts.length <= CATALOG_FRAGMENT_MAX ? { format: 'text' as const, parts } : null
  }
  const tree = catalogTree(source)
  if (!tree || tree.children.length > CATALOG_FRAGMENT_MAX) return null
  const parts = htmlBodyParts(tree)
  return parts.length <= CATALOG_FRAGMENT_MAX ? { format: 'html' as const, parts } : null
}

export function prepareCatalogBody(source: string, format?: CatalogBodyFormat) {
  if (source.length > CATALOG_BODY_MAX) return null
  const isHtml = format === undefined ? markup.test(source) : format === 'html'

  const fragments: Array<{ id: number; context: string; text: string; apply: (text: string) => boolean }> = []
  const collect = (value: string, context: string, max: number, save: (text: string) => void) => {
    const fragment = protectTranslationText(value, max, save)
    if (fragment) fragments.push({ id: fragments.length, context, ...fragment })
  }
  if (!isHtml) {
    const lines = source.split(/(\r?\n)/)
    lines.forEach((value, index) => collect(value, `Line ${Math.floor(index / 2) + 1}`, CATALOG_BODY_MAX, text => { lines[index] = text }))
    return { fragments, read: () => {
      const text = lines.join('')
      return /[<>]/.test(text)
        ? '<p>' + text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/\r?\n/g, '<br>') + '</p>'
        : text
    } }
  }

  const tree = catalogTree(source)
  if (!tree) return null
  type Node = typeof tree.children[number]
  let block = 0
  const blocks = new Set(['p', 'div', 'li', 'blockquote', 'td', 'th', 'caption', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])
  const visit = (node: Node, context: string) => {
    if (DomUtils.isText(node)) {
      collect(node.data, context, CATALOG_BODY_MAX, text => { node.data = text })
      return
    }
    if (!DomUtils.isTag(node) || node.name === 'pre' || node.name === 'code') return
    if (node.attribs.dir === 'rtl' || node.attribs.dir === 'ltr') node.attribs.dir = 'auto'
    for (const attribute of ['alt', 'title']) {
      const value = node.attribs[attribute]
      if (value) collect(value, `${node.name} ${attribute}`, 500, text => { node.attribs[attribute] = text })
    }
    const childContext = blocks.has(node.name) ? `${node.name} ${++block}` : context
    node.children.forEach(child => visit(child, childContext))
  }
  tree.children.forEach(node => visit(node, 'Description'))
  return { fragments, read: () => DomUtils.getOuterHTML(tree.children, serialization) }
}
