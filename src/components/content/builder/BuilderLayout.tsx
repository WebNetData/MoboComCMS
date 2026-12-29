import type { CSSProperties, ReactNode } from 'react'
import type { BuilderWidget } from '@/modules/site/domain/builder'
import { gridBreakpoints, type GridBreakpoints } from '@/modules/site/domain/grid-breakpoints'
import { trackTemplate } from '@/modules/site/domain/builder-tracks'
import { DEFAULT_TRACKS, DEFAULT_SPAN, gridItem, gridRows, planGrid, type ColumnLayout, type LayoutItem } from '@/modules/site/domain/builder-layout'
import './builder-layout.css'

export function flowClass(layout?: ColumnLayout) {
  const limits = layout?.dir === 'grid' && gridBreakpoints(layout.breakpoints)
  if (limits) return ' br-grid-shell br-grid-' + limits.basis
  return layout ? ` br-flow-${layout.dir} br-cgap-${layout.gap} br-cjust-${layout.justify} br-calign-${layout.align}${layout.wrap && layout.dir === 'row' ? ' br-cwrap' : ''}` : ''
}

export function trackStyle(layout?: ColumnLayout): CSSProperties | undefined {
  if (layout?.dir !== 'grid') return
  const tracks = layout.tracks || DEFAULT_TRACKS
  return {
    '--bl-d': trackTemplate(tracks.desktop, layout.widths?.desktop),
    '--bl-t': trackTemplate(tracks.tablet, layout.widths?.tablet),
    '--bl-m': trackTemplate(tracks.mobile, layout.widths?.mobile),
  } as CSSProperties
}

function gridStyles(items: LayoutItem[], layout?: ColumnLayout) {
  if (layout?.dir !== 'grid') return []
  const tracks = layout.tracks || DEFAULT_TRACKS
  const spans = items.map(item => gridItem(item).span)
  const styles: Record<string, string>[] = items.map(() => ({}))
  for (const [device, suffix] of [['desktop', 'd'], ['tablet', 't'], ['mobile', 'm']] as const) {
    const cells = planGrid(spans, tracks, device)
    spans.forEach((span = DEFAULT_SPAN, index) => {
      const cell = cells[index]
      const width = Math.min(span[device], tracks[device])
      // Always set both axes. A nested group otherwise inherits its parent's placement.
      styles[index]['--bl-column-' + suffix] = (cell?.column ?? 'auto') + ' / span ' + width
      styles[index]['--bl-row-' + suffix] = (cell?.row ?? 'auto') + ' / span ' + gridRows(span, device)
    })
  }
  return styles as CSSProperties[]
}

type RenderWidget = (widget: BuilderWidget) => { className: string; content: ReactNode }

export function renderLayoutItems(items: LayoutItem[], layout: ColumnLayout | undefined, editable: boolean, render: RenderWidget): ReactNode {
  const styles = gridStyles(items, layout)
  const children = items.map((item, index) => {
    if ('widget' in item) {
      const { widget } = item
      const { className, content } = render(widget)
      return <div key={widget.id} className={'br-cell' + className} data-layout-item={editable ? widget.id : undefined}
        style={styles[index]}>{content}</div>
    }
    const { group, children } = item
    const style = {
      ...styles[index], ...trackStyle(group.layout),
      padding: group.inset, borderRadius: group.radius,
    }
    return <div key={'group:' + group.id} data-layout-parent={editable ? group.id : undefined} className={'br-group br-group-' + group.tone + flowClass(group.layout)} style={style}>
      {renderLayoutItems(children, group.layout, editable, render)}
    </div>
  })
  const limits = layout?.dir === 'grid' && gridBreakpoints(layout.breakpoints)
  if (!limits || !layout) return children
  const name = `br-bands-${limits.basis}-${limits.mobile}-${limits.tablet}`
  return <>
    <style>{breakpointRules(name, limits)}</style>
    <div className={name + ' br-responsive-grid' + flowClass({ ...layout, breakpoints: undefined })}>
      {children}
    </div>
  </>
}

// Only canonical integer limits and fixed tokens enter the stylesheet. Each
// container query sees the nearest shell, including in a nested saved template.
function breakpointRules(name: string, limits: GridBreakpoints) {
  const selector = '.br-responsive-grid.br-flow-grid.' + name
  function band(device: 'tablet' | 'mobile', suffix: 't' | 'm') {
    return `${selector}{--bl-device:${device};grid-template-columns:var(--bl-live-${device},var(--bl-${suffix}))}` +
      `${selector}>:is(.br-cell,.br-group){grid-column:var(--bl-column-${suffix},auto);grid-row:var(--bl-row-${suffix},auto)}`
  }
  const rules = (prefix: string) => `${prefix} (max-width:${limits.tablet}px){${band('tablet', 't')}}` +
    `${prefix} (max-width:${limits.mobile}px){${band('mobile', 'm')}}`
  if (limits.basis === 'viewport') return rules('@media')
  return rules('@container br-grid') + `@supports not (container-type:inline-size){${rules('@media')}}`
}
