/**
 * Rich text is stored as Tiptap (ProseMirror) JSON, checked against a closed list of nodes, marks
 * and attributes. HTML from a browser is never stored and never trusted: what is rendered is built
 * here from the checked JSON, with every piece of text escaped.
 */
import type { DocumentIssue } from '@/modules/editor/domain/document'
import { TABLE_LIMITS, validTable } from '@/modules/editor/domain/rich-table'
import { contentTypographyStyle, normalizeContentTypography } from '@/shared/content/fonts'
import { editorialMedia, editorialMediaHtml, safeMediaSrc } from '@/shared/media/editorial'

export interface RichTextMark { type: string; attrs?: Record<string, unknown> }
export interface RichTextNode { type: string; attrs?: Record<string, unknown>; content?: RichTextNode[]; text?: string; marks?: RichTextMark[] }
export interface RichTextDoc { type: 'doc'; content: RichTextNode[] }

export const RICH_TEXT_LIMITS = { maxNodes: 5000, maxDepth: 16, maxText: 200_000 } as const
export const TEXT_ALIGNS = ['start', 'center', 'end', 'justify', 'left', 'right'] as const
export const TEXT_DIRECTIONS = ['rtl', 'ltr', 'auto'] as const
/** Text colours are names of theme tokens, never colour values typed by a user. */
export const TEXT_COLORS = ['accent', 'muted', 'success', 'warning', 'danger'] as const
export const CODE_LANGUAGES = ['plain', 'bash', 'json', 'javascript', 'typescript', 'html', 'css', 'sql', 'python', 'php', 'yaml', 'ini', 'nginx'] as const

const BLOCK_NODES = new Set(['paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'legacyTextGroup', 'legacyGroupImage', 'legacyInlineImage', 'taskList', 'taskItem', 'blockquote', 'codeBlock', 'horizontalRule', 'hardBreak', 'text', 'table', 'tableRow', 'tableCell', 'tableHeader', 'editorialMedia'])
const MARKS = new Set(['bold', 'italic', 'underline', 'strike', 'code', 'link', 'highlight', 'textStyle', 'subscript', 'superscript', 'contentTypography'])
export const LIST_ITEM_BLOCKS = ['paragraph', 'heading', 'bulletList', 'orderedList', 'taskList', 'blockquote', 'codeBlock', 'editorialMedia', 'legacyTextGroup'] as const
const CHILDREN: Record<string, readonly string[]> = {
  doc: ['paragraph', 'heading', 'bulletList', 'orderedList', 'taskList', 'blockquote', 'codeBlock', 'horizontalRule', 'table', 'editorialMedia'],
  paragraph: ['text', 'hardBreak', 'legacyInlineImage'], heading: ['text', 'hardBreak', 'legacyInlineImage'],
  bulletList: ['listItem'], orderedList: ['listItem'], taskList: ['taskItem'],
  listItem: LIST_ITEM_BLOCKS,
  legacyTextGroup: ['paragraph', 'heading', 'legacyGroupImage'],
  taskItem: ['paragraph', 'bulletList', 'orderedList', 'taskList'],
  blockquote: ['paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'codeBlock'],
  codeBlock: ['text'],
  table: ['tableRow'], tableRow: ['tableCell', 'tableHeader'],
  tableCell: ['paragraph', 'heading', 'bulletList', 'orderedList', 'taskList', 'blockquote', 'codeBlock'],
  tableHeader: ['paragraph', 'heading', 'bulletList', 'orderedList', 'taskList', 'blockquote', 'codeBlock'],
}

export const emptyRichText = (): RichTextDoc => ({ type: 'doc', content: [] })

const LETTER = /\p{Letter}/u
const RTL_LETTER = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/, LTR_LETTER = /[A-Za-z\u00c0-\u024f\u0370-\u03ff\u0400-\u052f]/

/**
 * The direction a piece of text reads in. A Persian sentence stays a Persian sentence when it opens with a
 * product name or an abbreviation ("X1 بهترین انتخاب است"), so **any right-to-left letter makes the text right
 * to left**; it reads left to right only when its letters are all Latin, Greek or Cyrillic. Digits, spaces and
 * punctuation say nothing: text with no letter has no direction of its own (null) and takes the page's.
 */
export function textDirection(text: unknown): 'rtl' | 'ltr' | null {
  if (typeof text !== 'string') return null
  let other = false
  for (const char of text) {
    // Script ranges also contain punctuation, digits and marks; only letters decide direction.
    if (!LETTER.test(char)) continue
    if (RTL_LETTER.test(char)) return 'rtl'
    if (LTR_LETTER.test(char)) other = true
  }
  return other ? 'ltr' : null
}

const DIRECTED = /<(p|h[1-6]|li|blockquote)(\s[^>]*)?>/gi

/**
 * Stored HTML (the older editor, descriptions, changelogs) carries no direction: each paragraph, heading, list
 * item and quote is given the one its own text reads in, by the same rule as a block document. A direction
 * already written on the element is the writer's choice and is kept. Used where the HTML is shown, never where
 * it is saved, so a later change of the rule reaches everything already stored.
 */
export function withTextDirections(html: string | null | undefined): string {
  if (!html) return ''
  return html.replace(DIRECTED, (open: string, tag: string, attrs: string | undefined, offset: number) => {
    if (attrs && /\sdir\s*=/i.test(attrs)) return open
    const rest = html.slice(offset + open.length, offset + open.length + 4000)
    const end = rest.search(new RegExp(`</${tag}\\s*>`, 'i'))
    const text = (end < 0 ? rest : rest.slice(0, end)).replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ')
    const dir = textDirection(text)
    return dir ? `<${tag}${attrs || ''} dir="${dir}">` : open
  })
}

/** A paragraph choice wins over the containing block; otherwise infer from the first letter. */
export function resolveTextDirection(chosen: unknown, inherited: unknown, text: unknown): 'rtl' | 'ltr' | null {
  if (chosen === 'rtl' || chosen === 'ltr') return chosen
  if (inherited === 'rtl' || inherited === 'ltr') return inherited
  return textDirection(text)
}

/** A link target a page may carry: http(s), a site path, an anchor, mail or phone. Nothing that runs. */
export function safeLinkHref(value: unknown): string | null {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw || raw.length > 2048 || /[\u0000-\u001f\u007f\s]/.test(raw)) return null
  if (raw.startsWith('#')) return /^#[A-Za-z0-9_\-:.%]{1,200}$/.test(raw) ? raw : null
  if (raw.startsWith('/')) return raw.startsWith('//') || raw.includes('\\') ? null : raw
  let url: URL
  try { url = new URL(raw) } catch { return null }
  if (url.protocol === 'http:' || url.protocol === 'https:') return url.username || url.password ? null : url.toString()
  if (url.protocol === 'mailto:' || url.protocol === 'tel:') return raw
  return null
}

const oneOf = <T extends string>(list: readonly T[], value: unknown): T | null => (typeof value === 'string' && (list as readonly string[]).includes(value) ? (value as T) : null)

export function legacyTextGroupClass(value: unknown): string | null {
  return typeof value === 'string' && value.length <= 256 && value === value.trim()
    && /^[a-z_][a-z0-9_-]{0,63}(?:[ \t]+[a-z_][a-z0-9_-]{0,63}){0,7}$/i.test(value) ? value : null
}

export function legacyGroupImage(attrs: Record<string, unknown>) {
  const src = safeMediaSrc(attrs.src)
  const alt = attrs.alt ?? ''
  const width = Number(attrs.width || 0)
  const height = Number(attrs.height || 0)
  if (!src || typeof alt !== 'string' || alt.length > 300
    || ![width, height].every(value => Number.isInteger(value) && value >= 0 && value <= 20_000)) return null
  return { src, alt, ...(width && { width }), ...(height && { height }) }
}

/**
 * The checked copy of a rich text value. Unknown nodes, marks and attributes are left out and
 * reported; the result only ever holds what the renderer knows how to write.
 */
export function normalizeRichText(input: unknown, path = 'content'): { doc: RichTextDoc; issues: DocumentIssue[] } {
  const issues: DocumentIssue[] = []
  const issue = (at: string, code: string, message: string) => { if (issues.length < 50) issues.push({ level: 'error', path: at, code, message }) }
  let nodes = 0, textTotal = 0
  const marksOf = (raw: unknown, at: string): RichTextMark[] | undefined => {
    if (!Array.isArray(raw)) return undefined
    const out: RichTextMark[] = []
    for (const mark of raw as Array<Record<string, unknown>>) {
      const type = mark && typeof mark.type === 'string' ? mark.type : ''
      if (!MARKS.has(type)) { issue(at, 'rich-text.mark', `unknown mark "${type.slice(0, 30)}"`); continue }
      if (out.some((existing) => existing.type === type)) continue
      const attrs = (mark.attrs && typeof mark.attrs === 'object' ? mark.attrs : {}) as Record<string, unknown>
      if (type === 'link') {
        const href = safeLinkHref(attrs.href)
        if (!href) { issue(at, 'rich-text.link', 'a link target is not allowed'); continue }
        out.push({ type, attrs: { href, ...(attrs.target === '_blank' ? { target: '_blank' } : {}) } })
      } else if (type === 'textStyle') {
        const color = oneOf(TEXT_COLORS, attrs.color)
        if (color) out.push({ type, attrs: { color } })
        else if (attrs.color != null) issue(at, 'rich-text.color', 'a text colour is not a theme colour')
      } else if (type === 'contentTypography') {
        const typography = normalizeContentTypography(attrs.typography)
        if (typography) out.push({ type, attrs: { typography } })
        else issue(at, 'rich-text.typography', 'one or more text properties are outside the editor vocabulary')
      } else out.push({ type })
    }
    return out.length ? out : undefined
  }
  const walk = (raw: unknown, parent: string, at: string, depth: number): RichTextNode | null => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { issue(at, 'rich-text.node', 'a node is not an object'); return null }
    const node = raw as Record<string, unknown>
    const type = typeof node.type === 'string' ? node.type : ''
    if (!BLOCK_NODES.has(type)) { issue(at, 'rich-text.node', `unknown node "${type.slice(0, 30)}"`); return null }
    if (!(CHILDREN[parent] || []).includes(type)) { issue(at, 'rich-text.place', `"${type}" cannot sit in "${parent}"`); return null }
    if (depth > RICH_TEXT_LIMITS.maxDepth) { issue(at, 'rich-text.depth', 'rich text is nested too deeply'); return null }
    if (++nodes > RICH_TEXT_LIMITS.maxNodes) { issue(at, 'rich-text.size', 'rich text has too many nodes'); return null }
    const attrsIn = (node.attrs && typeof node.attrs === 'object' ? node.attrs : {}) as Record<string, unknown>
    if (type === 'text') {
      const text = typeof node.text === 'string' ? node.text : ''
      if (!text) return null
      textTotal += text.length
      if (textTotal > RICH_TEXT_LIMITS.maxText) { issue(at, 'rich-text.size', 'rich text is too long'); return null }
      // Inside a code block text carries no marks.
      const marks = parent === 'codeBlock' ? undefined : marksOf(node.marks, at)
      return { type, text, ...(marks ? { marks } : {}) }
    }
    const attrs: Record<string, unknown> = {}
    if (type === 'editorialMedia') {
      const media = editorialMedia(attrsIn.media)
      if (!media) { issue(at, 'rich-text.media', 'the editorial media source is not supported'); return null }
      return { type, attrs: { media } }
    }
    if (type === 'legacyTextGroup') {
      const className = legacyTextGroupClass(attrsIn.className)
      if (!className) { issue(at, 'rich-text.group', 'a legacy text group needs a bounded class list'); return null }
      attrs.className = className
    }
    if (type === 'legacyGroupImage' || type === 'legacyInlineImage') {
      const image = legacyGroupImage(attrsIn)
      if (!image) { issue(at, 'rich-text.image', 'a legacy list image needs a supported source and bounded attributes'); return null }
      return { type, attrs: image }
    }
    if (type === 'paragraph' || type === 'heading' || type === 'listItem') {
      const align = oneOf(TEXT_ALIGNS, attrsIn.textAlign); if (align) attrs.textAlign = align
      if (attrsIn.typography != null) {
        const typography = normalizeContentTypography(attrsIn.typography)
        if (typography) attrs.typography = typography
        else issue(at, 'rich-text.typography', 'one or more block text properties are outside the editor vocabulary')
      }
    }
    if (['paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote'].includes(type)) {
      const dir = oneOf(TEXT_DIRECTIONS, attrsIn.dir); if (dir) attrs.dir = dir
    }
    if (type === 'heading') {
      // H1 is the page's own title; a document starts at H2.
      const level = Number(attrsIn.level)
      if (!Number.isInteger(level) || level < 2 || level > 6) { issue(at, 'rich-text.heading', 'a heading level must be 2 to 6'); attrs.level = 2 } else attrs.level = level
    }
    if (type === 'orderedList') { const start = Number(attrsIn.start); if (Number.isInteger(start) && start > 1 && start < 100000) attrs.start = start }
    if (type === 'taskItem') attrs.checked = attrsIn.checked === true
    if (type === 'codeBlock') attrs.language = oneOf(CODE_LANGUAGES, attrsIn.language) || 'plain'
    if (type === 'tableCell' || type === 'tableHeader') {
      for (const [key, max] of [['colspan', TABLE_LIMITS.columns], ['rowspan', TABLE_LIMITS.rows]] as const) {
        const value = attrsIn[key] == null ? 1 : Number(attrsIn[key])
        if (!Number.isSafeInteger(value) || value < 1 || value > max) issue(at, 'rich-text.table-span', 'a table span is outside its bounds')
        attrs[key] = Number.isSafeInteger(value) && value > 0 && value <= max ? value : 1
      }
    }
    const out: RichTextNode = { type, ...(Object.keys(attrs).length ? { attrs } : {}) }
    if (CHILDREN[type]) {
      const children = Array.isArray(node.content) ? node.content : []
      out.content = children.map((child, index) => walk(child, type, `${at}.content[${index}]`, depth + 1)).filter((child): child is RichTextNode => child !== null)
      if (type === 'table' && !validTable(out.content)) { issue(at, 'rich-text.table', 'a table must be a bounded rectangular grid'); return null }
      if (type === 'listItem' && !out.content.length) out.content = [{ type: 'paragraph', content: [] }]
      if ((type === 'tableCell' || type === 'tableHeader') && !out.content.length) out.content = [{ type: 'paragraph', content: [] }]
    }
    return out
  }
  const root = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  if (input != null && root.type !== 'doc') issue(path, 'rich-text.doc', 'rich text must be a document')
  const content = Array.isArray(root.content) ? root.content : []
  return { doc: { type: 'doc', content: content.map((child, index) => walk(child, 'doc', `${path}.content[${index}]`, 1)).filter((child): child is RichTextNode => child !== null) }, issues }
}

// ------------------------------------------------------------------ reading

export const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const MARK_TAG: Record<string, string> = {
  bold: 'strong', italic: 'em', underline: 'u', strike: 's', code: 'code', highlight: 'mark', subscript: 'sub', superscript: 'sup',
}
// Marks are written in one order whatever order they were stored in, so the same text always gives the same HTML.
const MARK_ORDER = ['link', 'contentTypography', 'textStyle', 'highlight', 'bold', 'italic', 'underline', 'strike', 'subscript', 'superscript', 'code']

function textHtml(node: RichTextNode): string {
  let html = escapeHtml(node.text || '')
  const marks = [...(node.marks || [])].sort((a, b) => MARK_ORDER.indexOf(b.type) - MARK_ORDER.indexOf(a.type))
  for (const mark of marks) {
    if (mark.type === 'link') {
      const href = safeLinkHref(mark.attrs?.href)
      if (!href) continue
      const outside = /^https?:/i.test(href)
      html = `<a href="${escapeHtml(href)}"${mark.attrs?.target === '_blank' || outside ? ' target="_blank"' : ''}${outside ? ' rel="noopener noreferrer nofollow"' : ''}>${html}</a>`
    } else if (mark.type === 'textStyle') {
      const color = oneOf(TEXT_COLORS, mark.attrs?.color)
      if (color) html = `<span class="mcb-color-${color}">${html}</span>`
    } else if (mark.type === 'contentTypography') {
      const style = contentTypographyStyle(mark.attrs?.typography)
      if (style) html = `<span style="${escapeHtml(style)}">${html}</span>`
    } else if (MARK_TAG[mark.type]) html = `<${MARK_TAG[mark.type]}>${html}</${MARK_TAG[mark.type]}>`
  }
  return html
}

const plainOf = (node: RichTextNode): string => (node.type === 'text' ? node.text || '' : (node.content || []).map(plainOf).join(' '))

/** The direction written on a block: the one the writer chose, or the one its own text reads in. Nothing when it has no letter. */
function dirAttr(node: RichTextNode, inherited?: unknown): string {
  const dir = resolveTextDirection(node.attrs?.dir, inherited, plainOf(node))
  return dir ? ` dir="${dir}"` : ''
}

function blockAttrs(node: RichTextNode, inherited?: unknown): string {
  const align = oneOf(TEXT_ALIGNS, node.attrs?.textAlign)
  const style = contentTypographyStyle(node.attrs?.typography)
  return `${align ? ` class="mcb-align-${align}"` : ''}${style ? ` style="${escapeHtml(style)}"` : ''}${dirAttr(node, inherited)}`
}

function nodeHtml(node: RichTextNode, inherited?: unknown): string {
  const inner = () => (node.content || []).map((child) => nodeHtml(child, inherited)).join('')
  switch (node.type) {
    case 'text': return textHtml(node)
    case 'hardBreak': return '<br>'
    case 'horizontalRule': return '<hr>'
    case 'paragraph': return `<p${blockAttrs(node, inherited)}>${inner()}</p>`
    case 'heading': { const level = Math.min(6, Math.max(2, Number(node.attrs?.level) || 2)); return `<h${level}${blockAttrs(node, inherited)}>${inner()}</h${level}>` }
    case 'bulletList': return `<ul${dirAttr(node, inherited)}>${inner()}</ul>`
    case 'orderedList': { const start = Number(node.attrs?.start); return `<ol${Number.isInteger(start) && start > 1 ? ` start="${start}"` : ''}${dirAttr(node, inherited)}>${inner()}</ol>` }
    case 'listItem': return `<li${node.attrs && Object.keys(node.attrs).length ? blockAttrs(node, inherited) : ''}>${inner()}</li>`
    case 'legacyTextGroup': return `<div class="${node.attrs?.className}">${inner()}</div>`
    case 'legacyGroupImage':
    case 'legacyInlineImage': {
      const image = legacyGroupImage(node.attrs || {})
      return image ? `<img src="${escapeHtml(image.src)}" alt="${escapeHtml(image.alt)}"${image.width ? ` width="${image.width}"` : ''}${image.height ? ` height="${image.height}"` : ''} loading="lazy">` : ''
    }
    case 'taskList': return `<ul class="mcb-tasks"${dirAttr(node, inherited)}>${inner()}</ul>`
    case 'taskItem': return `<li class="mcb-task${node.attrs?.checked === true ? ' is-done' : ''}"><input type="checkbox" disabled${node.attrs?.checked === true ? ' checked' : ''}><div>${inner()}</div></li>`
    case 'blockquote': return `<blockquote${dirAttr(node, inherited)}>${inner()}</blockquote>`
    case 'editorialMedia': return editorialMediaHtml(node.attrs?.media)
    case 'codeBlock': { const language = oneOf(CODE_LANGUAGES, node.attrs?.language) || 'plain'; return `<pre dir="ltr" tabindex="0" role="region" aria-label="بلوک کد"><code class="language-${language}">${(node.content || []).map((child) => escapeHtml(child.text || '')).join('')}</code></pre>` }
    case 'table': return `<div class="mcb-table-scroll" tabindex="0" role="region" aria-label="جدول"><table><tbody>${inner()}</tbody></table></div>`
    case 'tableRow': return `<tr>${inner()}</tr>`
    case 'tableCell': case 'tableHeader': { const tag = node.type === 'tableHeader' ? 'th' : 'td'; return `<${tag}${Number(node.attrs?.colspan) > 1 ? ` colspan="${Number(node.attrs?.colspan)}"` : ''}${Number(node.attrs?.rowspan) > 1 ? ` rowspan="${Number(node.attrs?.rowspan)}"` : ''}>${inner()}</${tag}>` }
    default: return ''
  }
}

/** HTML of a rich text value. The value is checked first, whatever it was stored as. */
export function richTextHtml(input: unknown, inheritedDirection?: unknown): string {
  return normalizeRichText(input).doc.content.map((node) => nodeHtml(node, inheritedDirection)).join('')
}

export interface RichTextFacts { text: string; headings: Array<{ level: number; text: string }>; links: Array<{ href: string; text: string }> }

/** Plain text, headings and links of a rich text value, for search and SEO analysis. */
export function richTextFacts(input: unknown): RichTextFacts {
  const facts: RichTextFacts = { text: '', headings: [], links: [] }
  const lines: string[] = []
  const plain = (node: RichTextNode): string => (node.type === 'text' ? node.text || '' : node.type === 'hardBreak' ? '\n' : (node.content || []).map(plain).join(''))
  const walk = (node: RichTextNode) => {
    if (node.type === 'editorialMedia') {
      const media = editorialMedia(node.attrs?.media)
      if (media?.title) lines.push(media.title)
      if (media?.caption) lines.push(media.caption)
      return
    }
    if ((node.type === 'legacyGroupImage' || node.type === 'legacyInlineImage') && typeof node.attrs?.alt === 'string') lines.push(node.attrs.alt)
    if (node.type === 'text') { for (const mark of node.marks || []) if (mark.type === 'link' && typeof mark.attrs?.href === 'string') facts.links.push({ href: mark.attrs.href, text: node.text || '' }); return }
    if (node.type === 'heading') facts.headings.push({ level: Number(node.attrs?.level) || 2, text: plain(node).trim() })
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'codeBlock') { const line = plain(node).trim(); if (line) lines.push(line) }
    for (const child of node.content || []) walk(child)
  }
  for (const node of normalizeRichText(input).doc.content) walk(node)
  facts.text = lines.join('\n')
  return facts
}
