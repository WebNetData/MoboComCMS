'use client'

import { EDGE_PATHS, type EdgeShape, type SectionEdge, type SectionEdges } from '@/modules/site/domain/builder-edges'
import { Colour } from './advanced-style'
import './section-edges.css'

type Props = {
  edges?: SectionEdges
  onChange: (next: SectionEdges | undefined, history: boolean) => void
  L: (en: string, fa: string) => string
}

const titles: Record<EdgeShape, [string, string]> = {
  wave: ['Wave', 'موج'], swell: ['Rolling curve', 'منحنی نرم'], arch: ['Arch', 'طاق'],
  tilt: ['Slope', 'شیب'], peak: ['Peaks', 'قله‌ها'], steps: ['Steps', 'پلکان'],
}
const shapes = Object.keys(EDGE_PATHS) as EdgeShape[]

function EdgeFields({ side, edges, onChange, L }: Props & { side: 'top' | 'bottom' }) {
  const edge = edges?.[side]
  const title = side === 'top' ? L('Top', 'بالا') : L('Bottom', 'پایین')
  const other = side === 'top' ? 'bottom' : 'top'
  const label = (en: string, fa: string) => title + ' · ' + L(en, fa)
  function set(value: SectionEdge | undefined, history = true) {
    const next = { ...edges }
    if (value) next[side] = value
    else delete next[side]
    onChange(next.top || next.bottom ? next : undefined, history)
  }
  function choose(shape: EdgeShape) {
    set(edge ? { ...edge, shape } : { shape, height: 64, mobile: 32, flip: false, color: '#ffffff' })
  }
  function resize(key: 'height' | 'mobile' | 'width' | 'mobileWidth', value: number) {
    if (!edge) return
    const next = { ...edge }
    if ((key === 'width' || key === 'mobileWidth') && value === 100) delete next[key]
    else next[key] = value
    set(next, false)
  }
  const dimensions = [
    ['height', L('Desktop and tablet height', 'ارتفاع دسکتاپ و تبلت')],
    ['width', L('Desktop and tablet width', 'عرض دسکتاپ و تبلت')],
    ['mobile', L('Phone height', 'ارتفاع موبایل')],
    ['mobileWidth', L('Phone width', 'عرض موبایل')],
  ] as const
  return <fieldset data-section-edge={side}>
    <legend>{title}</legend>
    <div className="bld-edge-shapes">
      {shapes.map(shape => <button type="button" key={shape} data-edge-shape={shape}
        aria-pressed={edge?.shape === shape} onClick={() => choose(shape)}>
        <svg viewBox="0 0 1200 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"
          style={{ transform: 'scale(' + (edge?.flip ? -1 : 1) + ', ' + (side === 'bottom' ? -1 : 1) + ')' }}>
          <path d={EDGE_PATHS[shape]} />
        </svg>
        {L(...titles[shape])}
      </button>)}
    </div>
    {edge && <>
      <Colour label={label('Colour', 'رنگ')} value={edge.color} L={L} clearable={false}
        onChange={color => { if (color) set({ ...edge, color }) }} />
      {dimensions.map(([key, name]) => {
        const width = key === 'width' || key === 'mobileWidth'
        const value = edge[key] ?? 100
        const text = value + (width ? '%' : 'px')
        return <label className="bld-field bld-edge-size" key={key}>
          <span>{name} <bdi dir="ltr">{text}</bdi></span>
          <input type="range" dir="ltr" min={width ? 100 : 0} max={width ? 300 : 240} step={1} data-edge-size={key}
            aria-label={title + ' · ' + name} aria-valuetext={text}
            value={value} onChange={event => resize(key, event.currentTarget.valueAsNumber)} />
        </label>
      })}
      <label className="sa-check"><input type="checkbox" checked={edge.flip} data-edge-flip=""
        onChange={event => set({ ...edge, flip: event.currentTarget.checked })} />{L('Mirror horizontally', 'قرینهٔ افقی')}</label>
      <div className="bld-edge-actions">
        <button className="btn btn-ghost btn-sm" type="button" data-edge-copy=""
          onClick={() => onChange({ ...edges, [other]: { ...edge } }, true)}>
          {other === 'top' ? L('Copy to top', 'کپی به بالا') : L('Copy to bottom', 'کپی به پایین')}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" data-edge-remove=""
          onClick={() => set(undefined)}>{L('Remove', 'حذف')}</button>
      </div>
    </>}
  </fieldset>
}

export default function EdgeInspector(props: Props) {
  const { L } = props
  return <details className="bld-edges">
    <summary>{L('Shape dividers', 'جداکننده‌های شکل‌دار')}</summary>
    <p className="muted">{L('Shapes sit behind the content. Set a height to zero to hide one on that device.',
      'شکل‌ها پشت محتوا هستند. با صفر کردن ارتفاع، شکل در همان دستگاه پنهان می‌شود.')}</p>
    <EdgeFields side="top" {...props} />
    <EdgeFields side="bottom" {...props} />
  </details>
}
