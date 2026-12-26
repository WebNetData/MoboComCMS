import { DomUtils, parseDocument } from 'htmlparser2'
import { DOCUMENT_VERSION, type MoboComBlock, type MoboComDocument } from '@/modules/editor/domain/document'
import { legacyGroupImage, legacyTextGroupClass, normalizeRichText, safeLinkHref, TEXT_DIRECTIONS, type RichTextMark, type RichTextNode } from '@/modules/editor/domain/rich-text'
import { TABLE_LIMITS, validTable } from '@/modules/editor/domain/rich-table'
import { FORM_SHORTCODE } from '@/modules/forms/domain/embed'
import { parseContentTypography } from '@/shared/content/fonts'
import { renderBBCode } from '@/shared/content/bbcode'
import { cleanRichText } from '@/shared/content/sanitize'
import { editorialMedia, editorialMediaHtml, embedOf, LEGACY_FRAME_ATTRIBUTES, legacyFrameEmbed, type EditorialMedia } from '@/shared/media/editorial'

type HtmlNode = ReturnType<typeof parseDocument>['children'][number]
type HtmlTag = Extract<HtmlNode, { attribs: Record<string, string> }>

const inlineMarks: Record<string, string> = {
  strong: 'bold', b: 'bold', em: 'italic', i: 'italic', u: 'underline', s: 'strike', del: 'strike',
  code: 'code', mark: 'highlight', sub: 'subscript', sup: 'superscript',
}
const blockTags = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'pre', 'hr', 'table'])
const insignificant = (node: HtmlNode) => node.type === 'comment' || (DomUtils.isText(node) && !node.data.trim())
const invalid = () => { throw new Error('Legacy article contains markup that needs an editor conversion') }

function allowAttributes(node: HtmlTag, names: string[]) {
  if (Object.keys(node.attribs).some(name => !names.includes(name))) invalid()
}

function inline(nodes: HtmlNode[], marks: RichTextMark[] = [], depth = 0): RichTextNode[] {
  if (depth > 12) invalid()
  return nodes.flatMap((node): RichTextNode[] => {
    if (node.type === 'comment') return []
    if (DomUtils.isText(node)) return node.data ? [{ type: 'text', text: node.data, ...(marks.length ? { marks } : {}) }] : []
    if (!DomUtils.isTag(node)) return invalid()
    if (node.name === 'a') {
      allowAttributes(node, ['href', 'target', 'rel'])
      const href = safeLinkHref(node.attribs.href)
      if (!href || (node.attribs.target && node.attribs.target !== '_blank' && node.attribs.target !== '_self')) return invalid()
      return inline(node.children, [...marks, { type: 'link', attrs: { href, target: node.attribs.target || '_self' } }], depth + 1)
    }
    if (node.name === 'span') {
      allowAttributes(node, ['style'])
      if (node.attribs.style === undefined) return inline(node.children, marks, depth + 1)
      const style = parseContentTypography(node.attribs.style)
      if (!style || style.alignment || !style.typography) return invalid()
      const parent = marks.find(mark => mark.type === 'contentTypography')
      const typography = { ...(parent?.attrs?.typography as object | undefined), ...style.typography }
      return inline(node.children, [...marks.filter(mark => mark !== parent), { type: 'contentTypography', attrs: { typography } }], depth + 1)
    }
    allowAttributes(node, node.name === 'mark' && node.attribs.class === 'mc-highlight' ? ['class'] : [])
    if (node.name === 'br') return [{ type: 'hardBreak' }]
    if (!Object.hasOwn(inlineMarks, node.name)) return invalid()
    return inline(node.children, [...marks, { type: inlineMarks[node.name] }], depth + 1)
  })
}

const paragraph = (content: RichTextNode[]): RichTextNode => ({ type: 'paragraph', content })
const isClassicMediaFigure = (node: HtmlTag) => node.name === 'figure' && Object.hasOwn(node.attribs, 'data-mc-media')
const isBlock = (node: HtmlNode) => DomUtils.isTag(node) && blockTags.has(node.name)

function legacyDirection(node: HtmlTag) {
  const dir = node.attribs.dir
  if (dir !== undefined && !TEXT_DIRECTIONS.some(direction => direction === dir)) invalid()
  return dir
}

function typographyAttributes(node: HtmlTag) {
  const dir = legacyDirection(node)
  const style = node.attribs.style === undefined ? undefined : parseContentTypography(node.attribs.style)
  if (style === null) return invalid()
  return { ...(style?.alignment && { textAlign: style.alignment }), ...(style?.typography && { typography: style.typography }), ...(dir && { dir }) }
}

function legacyImage(node: HtmlTag, type: 'legacyGroupImage' | 'legacyInlineImage'): RichTextNode {
  allowAttributes(node, ['src', 'alt', 'width', 'height', 'loading'])
  if (node.attribs.loading && node.attribs.loading !== 'lazy') return invalid()
  const attrs = legacyGroupImage(node.attribs)
  if (!attrs) return invalid()
  return { type, attrs }
}

function richBlocks(nodes: HtmlNode[], depth = 0, inListItem = false): RichTextNode[] {
  if (depth > 12) invalid()
  const blocks: RichTextNode[] = []
  let text: HtmlNode[] = []
  const flush = () => {
    if (text.some(node => !insignificant(node))) blocks.push(paragraph(inline(text)))
    text = []
  }
  for (const node of nodes) {
    if (DomUtils.isTag(node) && isClassicMediaFigure(node)) {
      flush()
      blocks.push(...legacyMediaSequence(node, depth).map(media => ({ type: 'editorialMedia', attrs: { media } })))
    } else if (inListItem && DomUtils.isTag(node) && node.name === 'div') {
      flush()
      allowAttributes(node, ['class'])
      const className = legacyTextGroupClass(node.attribs.class)
      const children = node.children.filter(child => !insignificant(child))
      if (!className) return invalid()
      const content = children.map((child): RichTextNode => {
        if (!DomUtils.isTag(child)) return invalid()
        if (child.name === 'img') return legacyImage(child, 'legacyGroupImage')
        if (!/^(?:p|h[1-6])$/.test(child.name)) return invalid()
        return richBlock(child, depth + 1)
      })
      blocks.push({ type: 'legacyTextGroup', attrs: { className }, content })
    } else if (DomUtils.isTag(node) && isBlock(node)) {
      flush()
      blocks.push(richBlock(node, depth))
    } else text.push(node)
  }
  flush()
  return blocks
}

function richBlock(node: HtmlTag, depth: number): RichTextNode {
  const name = node.name
  if (name === 'table') return richTable(node, depth)
  if (name === 'ul' && node.attribs['data-type'] === 'taskList') return legacyTaskList(node, depth)
  if (name === 'ol' || name === 'ul') {
    allowAttributes(node, name === 'ol' ? ['start', 'dir'] : ['dir'])
    const dir = legacyDirection(node)
    const items = node.children.filter(child => !insignificant(child)).map(child => {
      if (!DomUtils.isTag(child) || child.name !== 'li') return invalid()
      allowAttributes(child, ['dir', 'style'])
      return { type: 'listItem', attrs: typographyAttributes(child), content: richBlocks(child.children, depth + 1, true) }
    })
    if (!items.length) return invalid()
    const start = node.attribs.start === undefined ? 1 : Number(node.attribs.start)
    if (!Number.isSafeInteger(start) || start < 1 || start >= 100_000) return invalid()
    const attrs = { ...(name === 'ol' && { start }), ...(dir && { dir }) }
    return { type: name === 'ol' ? 'orderedList' : 'bulletList', attrs, content: items }
  }
  if (name === 'p' || /^h[1-6]$/.test(name)) {
    allowAttributes(node, ['dir', 'style'])
    const attrs = typographyAttributes(node)
    if (name === 'p') {
      const children = node.children.filter(child => !insignificant(child))
      const image = children[0]
      if (children.length === 1 && DomUtils.isTag(image) && image.name === 'img') {
        return { type: 'paragraph', attrs, content: [legacyImage(image, 'legacyInlineImage')] }
      }
    }
    const content = inline(node.children)
    if (name === 'p') return { type: 'paragraph', attrs, content }
    return { type: 'heading', attrs: { level: Math.max(2, Number(name[1])), ...attrs }, content }
  }
  if (name === 'pre') {
    // The CMS sanitizer adds this exact accessibility markup to saved code.
    const attrs = node.attribs
    const sanitized = Object.keys(attrs).length === 3 && attrs.tabindex === '0' && attrs.role === 'region' && attrs['aria-label'] === 'بلوک کد'
    if (!sanitized) allowAttributes(node, [])
    const body = node.children.filter(child => child.type !== 'comment')
    const payload = body.length === 1 && DomUtils.isTag(body[0]) && body[0].name === 'code' ? body[0] : null
    if (payload) allowAttributes(payload, [])
    const text = (payload?.children ?? body).map(child => DomUtils.isText(child) ? child.data : invalid()).join('')
    return { type: 'codeBlock', content: text ? [{ type: 'text', text }] : [] }
  }
  if (name === 'blockquote') {
    allowAttributes(node, ['dir'])
    const dir = legacyDirection(node)
    return { type: 'blockquote', ...(dir && { attrs: { dir } }), content: richBlocks(node.children, depth + 1) }
  }
  allowAttributes(node, [])
  if (name === 'hr') return { type: 'horizontalRule' }
  return invalid()
}

function legacyTaskList(node: HtmlTag, depth: number): RichTextNode {
  allowAttributes(node, ['data-type'])
  const items = node.children.filter(child => !insignificant(child))
  if (!items.length) return invalid()
  return { type: 'taskList', content: items.map(item => {
    if (!DomUtils.isTag(item) || item.name !== 'li' || item.attribs['data-type'] !== 'taskItem') return invalid()
    allowAttributes(item, ['data-type', 'data-checked'])
    const checked = item.attribs['data-checked']
    if (checked !== 'true' && checked !== 'false') return invalid()
    const parts = item.children.filter(child => !insignificant(child))
    const [label, body] = parts
    if (parts.length !== 2 || !DomUtils.isTag(label) || label.name !== 'label' || !DomUtils.isTag(body) || body.name !== 'div') return invalid()
    allowAttributes(label, [])
    allowAttributes(body, [])
    const controls = label.children.filter(child => !insignificant(child))
    const [input, tick] = controls
    if (controls.length !== 2 || !DomUtils.isTag(input) || input.name !== 'input' || input.attribs.type !== 'checkbox'
      || !DomUtils.isTag(tick) || tick.name !== 'span' || tick.children.some(child => !insignificant(child))) return invalid()
    allowAttributes(input, ['type', 'checked', 'disabled'])
    allowAttributes(tick, [])
    if (Object.hasOwn(input.attribs, 'checked') !== (checked === 'true')) return invalid()
    return { type: 'taskItem', attrs: { checked: checked === 'true' }, content: richBlocks(body.children, depth + 1) }
  }) }
}

function richTable(node: HtmlTag, depth: number): RichTextNode {
  allowAttributes(node, [])
  const rowsFrom = (nodes: HtmlNode[], headersOnly = false): RichTextNode[] => {
    const rows = nodes.filter(child => !insignificant(child))
    if (!rows.length || rows.length > TABLE_LIMITS.rows) return invalid()
    return rows.map(row => {
      if (!DomUtils.isTag(row) || row.name !== 'tr') return invalid()
      allowAttributes(row, [])
      const cells = row.children.filter(child => !insignificant(child))
      if (!cells.length || cells.length > TABLE_LIMITS.columns) return invalid()
      return { type: 'tableRow', content: cells.map(cell => {
        if (!DomUtils.isTag(cell) || (cell.name !== 'th' && (headersOnly || cell.name !== 'td'))) return invalid()
        allowAttributes(cell, ['colspan', 'rowspan'])
        const colspan = Number(cell.attribs.colspan ?? 1)
        const rowspan = Number(cell.attribs.rowspan ?? 1)
        if (!Number.isSafeInteger(colspan) || colspan < 1 || colspan > TABLE_LIMITS.columns
          || !Number.isSafeInteger(rowspan) || rowspan < 1 || rowspan > TABLE_LIMITS.rows) return invalid()
        return { type: cell.name === 'th' ? 'tableHeader' : 'tableCell', attrs: { colspan, rowspan },
          content: richBlocks(cell.children, depth + 1) }
      }) }
    })
  }
  const children = node.children.filter(child => !insignificant(child))
  const grouped = children.every(child => DomUtils.isTag(child) && ['thead', 'tbody'].includes(child.name))
  let rows: RichTextNode[]
  if (grouped) {
    const groups = children.map((child, index) => {
      if (!DomUtils.isTag(child) || (child.name === 'thead' && index !== 0)) return invalid()
      allowAttributes(child, [])
      const group = rowsFrom(child.children, child.name === 'thead')
      if (!validTable(group)) return invalid()
      return group
    })
    rows = groups.flat()
  } else rows = rowsFrom(children)
  if (!validTable(rows)) return invalid()
  return { type: 'table', content: rows }
}

function singleImage(node: HtmlNode) {
  if (!DomUtils.isTag(node)) return null
  const children = node.children.filter(child => !insignificant(child))
  const captionElement = node.name === 'figure' && children.length === 2 && DomUtils.isTag(children[1]) && children[1].name === 'figcaption' ? children[1] : null
  const wrapped = ['p', 'figure', 'a'].includes(node.name) && (children.length === 1 || captionElement) ? children[0] : node
  if (!DomUtils.isTag(wrapped)) return null
  const nestedAnchor = wrapped !== node && (node.name === 'figure' || node.name === 'p') && wrapped.name === 'a'
  const anchor = nestedAnchor ? wrapped : node.name === 'a' ? node : null
  const media = nestedAnchor ? wrapped.children.filter(child => !insignificant(child)) : [wrapped]
  const image = media[0]
  if (media.length !== 1 || !DomUtils.isTag(image) || image.name !== 'img') return null
  const href = anchor ? safeLinkHref(anchor.attribs.href) : ''
  if (anchor) {
    allowAttributes(anchor, nestedAnchor ? ['href', 'target'] : ['href', 'target', 'rel'])
    if (!href || (nestedAnchor && anchor.attribs.target && anchor.attribs.target !== '_self')) return invalid()
  }
  let align
  if (wrapped !== node && node !== anchor) {
    allowAttributes(node, ['style'])
    if (node.attribs.style) {
      const parsed = parseContentTypography(node.attribs.style)
      if (!parsed || parsed.typography || !['left', 'center', 'right'].includes(parsed.alignment ?? '')) return invalid()
      align = parsed.alignment
    }
  }
  allowAttributes(image, ['src', 'alt', 'width', 'height', 'loading', 'decoding'])
  if (!image.attribs.src) return invalid()
  if (captionElement) allowAttributes(captionElement, [])
  const styledCaption = captionElement?.children.some(DomUtils.isTag) ? richDocument(captionElement.children) : undefined
  if (styledCaption?.content.some(node => node.type !== 'paragraph')) return invalid()
  const caption = styledCaption ? '' : (captionElement ? DomUtils.textContent(captionElement).trim() : '')
  return { image: {
    src: image.attribs.src, alt: image.attribs.alt || '', caption, ...(styledCaption && { captionRich: styledCaption }), ...(align && { align }),
    width: Number(image.attribs.width) || 0, height: Number(image.attribs.height) || 0,
  }, link: href || '' }
}

function richDocument(nodes: HtmlNode[]) {
  const { doc, issues } = normalizeRichText({ type: 'doc', content: richBlocks(nodes) })
  if (issues.length || !doc.content.length) return invalid()
  return doc
}

function legacyColumnContent(nodes: HtmlNode[], id: string): MoboComBlock[] {
  const blocks: MoboComBlock[] = []
  let text: HtmlNode[] = []
  let textCount = 0
  const flush = () => {
    if (text.some(node => !insignificant(node))) {
      textCount += 1
      const suffix = textCount === 1 ? '_text' : '_text_' + textCount
      blocks.push({ id: id + suffix, type: 'content.richText', version: 2, props: { content: richDocument(text) } })
    }
    text = []
  }
  for (const node of nodes) {
    const image = singleImage(node)
    if (!image) {
      text.push(node)
      continue
    }
    flush()
    blocks.push({ id: `${id}_image_${blocks.length}`, type: 'content.image', version: 1, props: image })
  }
  flush()
  if (!blocks.length || blocks.length > 100) return invalid()
  return blocks
}

function decorationTitle(nodes: HtmlNode[], max: number) {
  const meaningful = nodes.filter(node => !insignificant(node))
  const wrapper = meaningful.length === 1 && DomUtils.isTag(meaningful[0]) && meaningful[0].name === 'strong'
    ? meaningful[0] : null
  if (wrapper) allowAttributes(wrapper, [])
  const value = (wrapper?.children ?? nodes).filter(node => node.type !== 'comment')
    .map(node => DomUtils.isText(node) ? node.data : invalid()).join('').trim()
  if (!value || value.length > max) return invalid()
  return value
}

function decorationBlock(node: HtmlTag, id: string): MoboComBlock {
  const kind = node.attribs['data-mc-decoration']
  allowAttributes(node, kind === 'spoiler' ? ['class', 'data-mc-decoration', 'open'] : ['class', 'data-mc-decoration'])
  const classes = new Set((node.attribs.class || '').split(/\s+/))
  if (classes.size !== 2 || !classes.has('mc-decor') || !classes.has(`mc-decor-${kind}`)) return invalid()
  const children = node.children.filter(child => !insignificant(child))
  const [first, second] = children

  if (kind === 'quote' && node.name === 'blockquote') {
    return { id, type: 'content.quote', version: 1, props: { content: richDocument(node.children) } }
  }
  if (kind === 'spoiler' && node.name === 'details') {
    if (children.length !== 2 || !DomUtils.isTag(first) || first.name !== 'summary'
      || !DomUtils.isTag(second) || second.name !== 'div') return invalid()
    allowAttributes(first, [])
    allowAttributes(second, [])
    return { id, type: 'content.faq', version: 1, props: {
      open: Object.hasOwn(node.attribs, 'open') ? 'all' : 'none',
      items: [{ question: decorationTitle(first.children, 300), answer: richDocument(second.children) }],
    } }
  }
  if (kind === 'columns' && node.name === 'div') {
    if (children.length !== 2) return invalid()
    return { id, type: 'layout.columns', version: 1, props: { columns: { desktop: 2, tablet: 2, mobile: 1 } },
      children: children.map((child, index) => {
        if (!DomUtils.isTag(child) || child.name !== 'div') return invalid()
        allowAttributes(child, [])
        const columnId = `${id}_${index}`
        return { id: columnId, type: 'layout.column', version: 1, props: {},
          children: legacyColumnContent(child.children, columnId) }
      }) }
  }
  if (node.name !== 'div' || !['note', 'tip', 'warning', 'success'].includes(kind)) return invalid()
  const label = first && DomUtils.isTag(first) && first.name === 'p' && first.attribs.class === 'mc-decor-label' ? first : null
  if (label) allowAttributes(label, ['class'])
  const tone = kind === 'success' || kind === 'warning' ? kind : 'info'
  return { id, type: 'content.callout', version: 1, props: {
    tone, title: label ? decorationTitle(label.children, 200) : '',
    content: richDocument(label ? node.children.slice(node.children.indexOf(label) + 1) : node.children),
  } }
}

function detailsBlock(node: HtmlTag, id: string): MoboComBlock {
  allowAttributes(node, ['open'])
  const [heading, ...body] = node.children.filter(child => !insignificant(child))
  if (!heading || !DomUtils.isTag(heading) || heading.name !== 'summary' || body.length === 0) return invalid()
  allowAttributes(heading, [])
  return { id, type: 'content.faq', version: 1, props: {
    open: Object.hasOwn(node.attribs, 'open') ? 'all' : 'none',
    items: [{ question: decorationTitle(heading.children, 300), answer: richDocument(body) }],
  } }
}

function isClassicPlayerSlot(node: HtmlNode): node is HtmlTag {
  return DomUtils.isTag(node) && node.name === 'div' && node.attribs.class === 'mc-media-slot'
    && Object.hasOwn(node.attribs, 'data-mc-player') && Object.keys(node.attribs).length === 2
}

function checkedClassicMedia(node: HtmlTag) {
  const attributes = node.attribs
  const caption = node.children.find(child => DomUtils.isTag(child) && child.name === 'figcaption')
  const media = editorialMedia({
    kind: attributes['data-mc-media'],
    src: attributes['data-mc-src'],
    title: attributes['data-mc-title'],
    poster: attributes['data-mc-poster'],
    audioKind: attributes['data-mc-audio-kind'],
    ratio: attributes['data-mc-ratio'],
    caption: caption ? DomUtils.textContent(caption) : '',
  })
  if (!media) return invalid()

  // The classic editor generates this figure. Require the same tree so custom
  // controls, attributes and formatted captions always go through editorial review.
  const shape = (item: HtmlNode, top = false, inPlayer = false): unknown => {
    if (DomUtils.isText(item)) return item.data
    if (!DomUtils.isTag(item)) return invalid()
    let playerSeen = false
    const children = inPlayer ? [] : item.children.filter(child => {
      if (insignificant(child)) return false
      if (!top || !isClassicPlayerSlot(child)) return true
      if (playerSeen) return false
      playerSeen = true
      return true
    })
    return [item.name, Object.entries(item.attribs).sort(([a], [b]) => a.localeCompare(b)),
      children.map(child => shape(child, false, top && isClassicPlayerSlot(child)))]
  }
  const generated = editorialMediaHtml(media)
  const sourceShape = JSON.stringify(shape(node, true))
  const matches = [generated, cleanRichText(generated)].some(html => {
    const expected = parseDocument(html).children[0]
    return expected && sourceShape === JSON.stringify(shape(expected, true))
  })
  if (!matches) return invalid()
  return media
}

function legacyMediaSequence(node: HtmlTag, depth: number): EditorialMedia[] {
  if (depth > 12) return invalid()
  const media = [checkedClassicMedia(node)]
  const players = node.children.filter(isClassicPlayerSlot)
  // The public player already replaces its fallback and moves nested, saved media
  // out of that fallback. Use the same reading order for the translated edition.
  const visit = (child: HtmlNode, level: number) => {
    if (!DomUtils.isTag(child)) return
    if (level > 12) return invalid()
    if (isClassicMediaFigure(child)) media.push(...legacyMediaSequence(child, level))
    else child.children.forEach(nested => visit(nested, level + 1))
  }
  for (const player of players) player.children.forEach(child => visit(child, depth + 1))
  return media
}

function classicMediaBlock(media: EditorialMedia, id: string): MoboComBlock {
  const { title, ratio } = media
  if (media.kind === 'embed' && media.caption) {
    return { id, type: 'content.richText', version: 2, props: {
      content: { type: 'doc', content: [{ type: 'editorialMedia', attrs: { media } }] },
    } }
  }
  if (media.kind === 'embed') {
    return { id, type: 'content.embed', version: 1, props: { embed: embedOf(media.src), title, ratio } }
  }
  return { id, type: media.kind === 'audio' ? 'content.audio' : 'content.video', version: 1, props: {
    title, file: { src: media.src, caption: media.caption },
    ...(media.kind === 'audio' ? { audioKind: media.audioKind } : { ratio }),
    poster: { src: media.poster },
  } }
}

/** Convert common legacy article markup into the canonical editor without changing the original. */
function legacyTranslationDocument(html: string): MoboComDocument {
  if (html.length > 160_000 || /\[(?:form|فرم)\s/i.test(html.replace(FORM_SHORTCODE, ''))) return invalid()
  const root = parseDocument(renderBBCode(html))
  const blocks: MoboComBlock[] = []
  let text: HtmlNode[] = []
  const append = (type: string, version: number, props: Record<string, unknown>) => {
    blocks.push({ id: `legacy_translation_${blocks.length}`, type, version, props })
  }
  const flush = () => {
    if (text.some(node => !insignificant(node))) {
      append('content.richText', 2, { content: richDocument(text) })
    }
    text = []
  }
  function walk(nodes: HtmlNode[], depth: number) {
    if (depth > 12) invalid()
    for (const node of nodes) {
      // Attribute-free containers have no presentation or interaction to migrate.
      // Keep their text boundaries so adjacent containers cannot form one paragraph.
      if (DomUtils.isTag(node) && node.name === 'div' && Object.keys(node.attribs).length === 0) {
        flush()
        walk(node.children, depth + 1)
        flush()
        continue
      }
      if (DomUtils.isTag(node) && Object.hasOwn(node.attribs, 'data-mc-decoration')) {
        flush()
        blocks.push(decorationBlock(node, `legacy_translation_${blocks.length}`))
        continue
      }
      if (DomUtils.isTag(node) && node.name === 'details') {
        flush()
        blocks.push(detailsBlock(node, `legacy_translation_${blocks.length}`))
        continue
      }
      if (DomUtils.isTag(node) && isClassicMediaFigure(node)) {
        flush()
        for (const media of legacyMediaSequence(node, depth)) blocks.push(classicMediaBlock(media, `legacy_translation_${blocks.length}`))
        continue
      }
      if (DomUtils.isTag(node) && node.name === 'iframe') {
        allowAttributes(node, LEGACY_FRAME_ATTRIBUTES)
        if (node.children.some(child => !insignificant(child))) invalid()
        const video = legacyFrameEmbed(node.attribs.src, node.attribs.width, node.attribs.height, node.attribs.title)
        if (!video) return invalid()
        flush()
        append('content.embed', 1, video)
        continue
      }
      const image = singleImage(node)
      if (image) {
        flush()
        append('content.image', 1, image)
      } else {
        text.push(node)
      }
      if (blocks.length > 100) invalid()
    }
  }
  walk(root.children, 0)
  flush()
  if (!blocks.length || blocks.length > 100) return invalid()
  return { version: DOCUMENT_VERSION, blocks }
}

export function scheduledLegacyDocument(html: string): MoboComDocument | null {
  try {
    const document = legacyTranslationDocument(html)
    return document.blocks.length ? document : null
  } catch {
    return null
  }
}
