'use client'

import { useContext } from 'react'
import { GRID_BREAKPOINT_DEFAULTS, type ViewportLimits } from '@/modules/site/domain/grid-breakpoints'
import { GridPreviewContext } from './grid-preview'
import { BreakpointEditor } from './GridBreakpointFields'

type L = (en: string, fa: string) => string

export default function StyleBreakpoints({ value, change, L, linked, kit, follow }: {
  value?: ViewportLimits
  linked?: boolean
  kit?: { styleBreakpoints?: ViewportLimits; unavailable?: boolean } | null
  follow: (enabled: boolean) => void
  change: (next?: ViewportLimits) => void
  L: L
}) {
  const preview = useContext(GridPreviewContext)
  const ready = !!kit && !kit.unavailable
  const current = { ...GRID_BREAKPOINT_DEFAULTS, ...(linked ? kit?.styleBreakpoints : value) }
  const { mobile, tablet } = current
  const format = (width: number) => width.toLocaleString(L('en-US', 'fa-IR'), { useGrouping: false })
  const label = (width: number) => width <= mobile ? L('Phone', 'موبایل')
    : width <= tablet ? L('Tablet', 'تبلت') : L('Desktop', 'دسکتاپ')
  // Both edges of a one-pixel tablet range lead to the same viewport.
  const widths = Array.from(new Set([mobile, mobile + 1, tablet, tablet + 1]))
  return <details className="bld-width-limits" data-style-breakpoints="">
    <summary>{L('Style breakpoints', 'نقطه‌های شکست استایل')}
      {linked && <small>{L('Kit', 'کیت')}</small>}
      {(linked ? ready : value) && <small dir="ltr">{format(mobile)} / {format(tablet)} px</small>}
    </summary>
    <label className="bld-field">
      <span>{L('Width source', 'منبع عرض‌ها')}</span>
      <select className="select" data-style-width-source="" value={linked ? 'kit' : 'local'}
        onChange={event => follow(event.target.value === 'kit')}>
        <option value="local">{L('This layer', 'همین لایه')}</option>
        <option value="kit" disabled={!ready}>{L('Follow design kit', 'پیروی از کیت طراحی')}</option>
      </select>
    </label>
    {linked ? <p className="muted" role="status">{ready
      ? L('Kit updates apply here. Switch back to this layer to restore its own widths.',
        'تغییرات کیت اینجا اعمال می‌شود. برای بازیابی عرض‌های قبلی، «همین لایه» را انتخاب کنید.')
      : L('Shared widths are unavailable.', 'عرض‌های مشترک در دسترس نیستند.')}</p>
      : <BreakpointEditor current={current} L={L} scope="style" change={next =>
        change(next && { mobile: next.mobile, tablet: next.tablet })} />}
    {ready && <button type="button" className="btn btn-ghost btn-sm" data-style-width-copy=""
      onClick={() => change(kit.styleBreakpoints ?? GRID_BREAKPOINT_DEFAULTS)}>
      {L('Copy kit widths once', 'کپی یک‌بارهٔ عرض‌های کیت')}
    </button>}
    {preview && (!linked || ready) && <div className="bld-style-bands">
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
