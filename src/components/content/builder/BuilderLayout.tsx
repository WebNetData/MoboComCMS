import type { CSSProperties, ReactNode } from 'react'
import type { BuilderWidget } from '@/modules/site/domain/builder'
import { DEFAULT_TRACKS, DEFAULT_SPAN, type ColumnLayout, type LayoutItem } from '@/modules/site/domain/builder-layout'
import './builder-layout.css'

export function flowClass(layout?: ColumnLayout) {
  return layout ? ` br-flow-${layout.dir} br-cgap-${layout.gap} br-cjust-${layout.justify} br-calign-${layout.align}${layout.wrap && layout.dir === 'row' ? ' br-cwrap' : ''}` : ''
}

export function trackStyle(layout?: ColumnLayout): CSSProperties | undefined {
  if (layout?.dir !== 'grid') return
  const tracks = layout.tracks || DEFAULT_TRACKS
  return { '--bl-d': tracks.desktop, '--bl-t': tracks.tablet, '--bl-m': tracks.mobile } as CSSProperties
}

function spanStyle(layout?: ColumnLayout, span = DEFAULT_SPAN): CSSProperties | undefined {
  if (layout?.dir !== 'grid') return
  const tracks = layout.tracks || DEFAULT_TRACKS
  return {
    '--bl-span-d': Math.min(span.desktop, tracks.desktop),
    '--bl-span-t': Math.min(span.tablet, tracks.tablet),
    '--bl-span-m': Math.min(span.mobile, tracks.mobile),
    '--bl-rows': span.rows,
  } as CSSProperties
}

type RenderWidget = (widget: BuilderWidget) => { className: string; content: ReactNode }

export function renderLayoutItems(items: LayoutItem[], layout: ColumnLayout | undefined, editable: boolean, render: RenderWidget): ReactNode {
  return items.map(item => {
    if ('widget' in item) {
      const { widget } = item
      const { className, content } = render(widget)
      return <div key={widget.id} className={'br-cell' + className} data-layout-item={editable ? widget.id : undefined}
        style={spanStyle(layout, widget.span)}>{content}</div>
    }
    const { group, children } = item
    const style = {
      ...spanStyle(layout, group.span), ...trackStyle(group.layout),
      padding: group.inset, borderRadius: group.radius,
    }
    return <div key={'group:' + group.id} data-layout-parent={editable ? group.id : undefined} className={'br-group br-group-' + group.tone + flowClass(group.layout)} style={style}>
      {renderLayoutItems(children, group.layout, editable, render)}
    </div>
  })
}
