import { trackTemplate, validWidths } from '@/modules/site/domain/builder-tracks'

export type GridPreview = {
  source: 'happ-builder-editor'; type: 'grid-preview'; pageId: string
  sectionId?: string; columnId?: string; groupId?: string; device: string; widths: unknown; commit?: boolean
}

/** Transient widths are scoped to this frame. Only the editor writes the document. */
export function createGridPreview(doc: Document, safeId: (value: unknown) => string | null) {
  let target: HTMLElement | null = null
  let property = 'grid-template-columns'
  let clearTimer: ReturnType<typeof setTimeout> | undefined
  function clear() {
    clearTimeout(clearTimer)
    target?.style.removeProperty(property)
    target = null
  }
  function apply(data: GridPreview) {
    if (data.widths === null) return clear()
    const viewport = matchMedia('(max-width:767px)').matches ? 'mobile' : matchMedia('(max-width:1024px)').matches ? 'tablet' : 'desktop'
    if (!Array.isArray(data.widths) || !validWidths(data.widths, data.widths.length)) return
    const section = safeId(data.sectionId), column = safeId(data.columnId), group = safeId(data.groupId)
    if (!section || !column || (data.groupId !== undefined && !group)) return
    const parent = doc.querySelector<HTMLElement>(`[data-sid="${section}"] .br-col[data-cid="${column}"]`)
    const shell = group ? parent?.querySelector<HTMLElement>(`.br-group[data-layout-parent="${group}"]`) : parent
    const inner = shell?.querySelector<HTMLElement>(':scope > .br-responsive-grid')
    const el = inner ?? shell
    if (!el?.classList.contains('br-flow-grid')) return
    const active = inner ? getComputedStyle(inner).getPropertyValue('--bl-device').trim() : viewport
    if (active !== data.device) return clear()
    const next = inner ? '--bl-live-' + active : 'grid-template-columns'
    if (el !== target || property !== next) {
      clear()
      // A stale frame may still have the previous number of columns.
      if (el.style.gridTemplateColumns || getComputedStyle(el).gridTemplateColumns.split(' ').length !== data.widths.length) return
      target = el
      property = next
    }
    clearTimeout(clearTimer)
    el.style.setProperty(property, trackTemplate(data.widths.length, data.widths))
    clearTimer = setTimeout(clear, data.commit === true ? 2500 : 15000)
  }
  return { apply, clear }
}
