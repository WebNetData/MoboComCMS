import { tabResolver, tabRows } from '@/modules/site/domain/builder-embeds'
import { projectTab } from '@/modules/site/domain/builder-tab-copy'
import { socialDestination, type BuilderDoc } from '@/modules/site/domain/builder'
import { builderWidgetModule, linkedTemplates } from '@/modules/site/domain/builder-content'

const attribute = (value: string) => value.slice(0, 2048).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/** Project authored references for the checklist parser. This markup is never served or executed. */
export function builderPublicationHtml(doc: BuilderDoc, modules: Record<string, boolean>, templates: ReadonlyMap<string, BuilderDoc>, retired?: ReadonlySet<string>) {
  const resolveTab = tabResolver(templates, retired, doc)
  const parts: string[] = []
  let length = 0
  let visited = 0
  const add = (html: string) => {
    if (length > 192_000) return
    parts.push(html.slice(0, 192_001 - length))
    length += parts.at(-1)!.length
  }
  const link = (href: unknown) => { if (typeof href === 'string' && href) add(`<a href="${attribute(href)}"></a>`) }
  const image = (src: unknown, alt: unknown) => {
    if (typeof src === 'string' && src) add(`<img src="${attribute(src)}" alt="${attribute(typeof alt === 'string' ? alt : '')}">`)
  }
  const visit = (design: BuilderDoc, depth: number) => {
    if (depth === 0 && design.mode === 'code') { add(design.code.html); return }
    for (const section of design.sections) for (const column of section.columns) for (const widget of column.widgets) {
      if (++visited > 1000) { add(' '.repeat(192_001)); return }
      const owner = builderWidgetModule(widget)
      if (owner && modules[owner] === false) continue
      const props = widget.props
      if (widget.type === 'tabs') {
        for (const row of tabRows(props.items)) {
          const child = resolveTab(row.designKey, depth)
          if (child) visit(projectTab(child, row), depth + 1)
        }
        continue
      }
      if (depth < 3) for (const id of linkedTemplates(widget)) {
        const nested = widget.type === 'nav' ? resolveTab(id, depth, true) : templates.get(id)
        if (nested) visit(nested, depth + 1)
      }
      if (widget.type === 'html' || widget.type === 'text') add(props.html || '')
      if (widget.type === 'countdown') {
        if (props.expiry === 'button' && (props.label || props.labelEn) && props.href !== '#'
          && Number.isFinite(Date.parse(props.until))) link(props.href)
      } else link(props.href || props.link)
      link(props.secondaryHref)
      if (widget.type === 'image' || widget.type === 'hero' || widget.type === 'hotspots') image(props.src, props.alt)
      if (widget.type === 'before-after' && props.before && props.after) {
        image(props.before, props.alt)
        image(props.after, props.alt)
      }
      if (['gallery', 'filter-gallery', 'hotspots', 'carousel', 'list', 'pricing', 'social', 'testimonials', 'team', 'logos'].includes(widget.type) && props.items) {
        try {
          const items: unknown = JSON.parse(props.items)
          if (Array.isArray(items)) for (const item of items.slice(0, 100)) {
            if (!item || typeof item !== 'object') continue
            if (widget.type === 'social') {
              link(socialDestination(item.network, item.href))
              continue
            }
            if (widget.type === 'pricing' && (!(item.title || item.titleEn) || !(item.label || item.labelEn))) continue
            if (widget.type === 'testimonials') {
              if (item.quote || item.quoteEn) image(item.avatar, item.name)
              continue
            }
            if (widget.type === 'team') image(item.photo, item.name)
            if (widget.type === 'logos') {
              if (!item.src && !item.alt) continue
              image(item.src, item.alt)
            }
            if (widget.type !== 'gallery') link(item.href)
            if (widget.type === 'gallery' || widget.type === 'filter-gallery' || widget.type === 'carousel') image(item.src, item.alt)
          }
        } catch { /* Invalid optional item lists do not render. */ }
      }
    }
  }
  visit(doc, 0)
  return parts.join('')
}
