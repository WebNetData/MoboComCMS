import type { CSSProperties } from 'react'
import { colorValue } from '@/modules/site/domain/builder-color'
import { EDGE_PATHS, type SectionEdge } from '@/modules/site/domain/builder-edges'

export default function EdgeDecoration({ edge, side }: { edge: SectionEdge; side: 'top' | 'bottom' }) {
  const style = {
    '--br-edge-height': edge.height + 'px',
    '--br-edge-phone': edge.mobile + 'px',
    '--br-edge-width': (edge.width ?? 100) / 100,
    '--br-edge-phone-width': (edge.mobileWidth ?? 100) / 100,
    transform: 'scale(' + (edge.flip ? -1 : 1) + ', ' + (side === 'bottom' ? -1 : 1) + ')',
    fill: colorValue(edge.color),
  } as CSSProperties
  return <svg aria-hidden="true" focusable="false" className={'br-edge br-edge-' + side}
    style={style} viewBox="0 0 1200 100" preserveAspectRatio="none">
    <g><path d={EDGE_PATHS[edge.shape]} /></g>
  </svg>
}
