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
      {(['height', 'mobile'] as const).map(key => <label className="bld-field" key={key}>
        <span>{key === 'height' ? L('Desktop and tablet', 'دسکتاپ و تبلت') : L('Phone', 'موبایل')} · <bdi>{edge[key]}px</bdi></span>
        <input type="range" dir="ltr" min={0} max={240} step={1} data-edge-size={key}
          value={edge[key]} onChange={event => set({ ...edge, [key]: event.currentTarget.valueAsNumber }, false)} />
      </label>)}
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
