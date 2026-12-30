'use client'

import { useContext } from 'react'
import { GRID_BREAKPOINT_DEFAULTS, type ViewportLimits } from '@/modules/site/domain/grid-breakpoints'
import { GridPreviewContext } from './grid-preview'
import { BreakpointEditor } from './GridBreakpointFields'

type L = (en: string, fa: string) => string

export default function StyleBreakpoints({ value, change, L }: {
  value?: ViewportLimits
  change: (next?: ViewportLimits) => void
  L: L
}) {
  const preview = useContext(GridPreviewContext)
  const current = { ...GRID_BREAKPOINT_DEFAULTS, ...value }
  const { mobile, tablet } = current
  const format = (width: number) => width.toLocaleString(L('en-US', 'fa-IR'), { useGrouping: false })
  const label = (width: number) => width <= mobile ? L('Phone', 'موبایل')
    : width <= tablet ? L('Tablet', 'تبلت') : L('Desktop', 'دسکتاپ')
  // Both edges of a one-pixel tablet range lead to the same viewport.
  const widths = Array.from(new Set([mobile, mobile + 1, tablet, tablet + 1]))
  return <details className="bld-width-limits" data-style-breakpoints="">
    <summary>{L('Style breakpoints', 'نقطه‌های شکست استایل')}
      {value && <small dir="ltr">{format(mobile)} / {format(tablet)} px</small>}
    </summary>
    <BreakpointEditor current={current} L={L} scope="style" change={next =>
      change(next && { mobile: next.mobile, tablet: next.tablet })} />
    {preview && <div className="bld-style-bands">
      <span role="status">{L('Layer preview', 'پیش‌نمایش این لایه')} · {label(preview.viewportWidth)} · <bdi dir="ltr">{format(preview.viewportWidth)} px</bdi></span>
      <div role="group" aria-label={L('Preview the applied breakpoints', 'پیش‌نمایش مرزهای اعمال‌شده')}>
        {widths.map(width => <button type="button" key={width} className="btn btn-ghost btn-sm"
          data-style-preview={width} aria-pressed={preview.viewportWidth === width}
          onClick={() => preview.setViewportWidth(width)}>
          {label(width)} <bdi dir="ltr">{format(width)} px</bdi>
        </button>)}
      </div>
    </div>}
  </details>
}
