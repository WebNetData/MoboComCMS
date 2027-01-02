'use client'

import { useId, useState } from 'react'
import { kitCss, type BuilderKit } from '@/modules/site/domain/builder-kit'
import type { LinkedStyle } from '@/modules/site/domain/builder-linked-styles'
import { advancedCss, styleClass } from '@/modules/site/domain/builder-style'
import { restoredAppearance, sharedStyleAtWidth } from '@/modules/site/domain/builder-style-history'
import { GRID_BREAKPOINT_DEFAULTS, type ViewportLimits } from '@/modules/site/domain/grid-breakpoints'
import { PREVIEW_MIN_WIDTH, PREVIEW_MAX_WIDTH, PREVIEW_WIDTH, readWidth } from './preview-width'
import IntervalPreview from './IntervalPreview'

type L = (en: string, fa: string) => string
type Side = 'current' | 'previous'
type Props = {
  current: LinkedStyle; previous: LinkedStyle; kit: BuilderKit; limits?: ViewportLimits
  L: L; disabled: boolean; onRestore: () => void
}

function valid(raw: string) {
  const width = readWidth(raw)
  return width >= PREVIEW_MIN_WIDTH && width <= PREVIEW_MAX_WIDTH
}

function WidthField({ side, raw, change, intervals, L }: {
  side: Side; raw: string; change: (raw: string) => void; intervals: BuilderKit['intervals']; L: L
}) {
  const hint = useId()
  const presets = [
    [PREVIEW_WIDTH.desktop, L('Desktop', 'دسکتاپ')],
    [PREVIEW_WIDTH.tablet, L('Tablet', 'تبلت')],
    [PREVIEW_WIDTH.mobile, L('Phone', 'موبایل')],
  ] as const
  return <fieldset className="bld-compare-width">
    <legend>{side === 'current' ? L('Current width (px)', 'عرض فعلی (پیکسل)') : L('Restored width (px)', 'عرض پس از بازگردانی (پیکسل)')}</legend>
    <div>
      {presets.map(([width, label]) => <button key={width} type="button" aria-pressed={readWidth(raw) === width}
        className="btn btn-ghost btn-sm" data-style-preset={width} onClick={() => change(String(width))}>{label}</button>)}
    </div>
    <IntervalPreview intervals={intervals} width={readWidth(raw)} onWidth={value => change(String(value))} L={L} />
    <input className="input" inputMode="numeric" dir="ltr" data-style-width={side} value={raw}
      aria-label={side === 'current' ? L('Current sample width in pixels', 'عرض نمونهٔ فعلی به پیکسل') : L('Restored sample width in pixels', 'عرض نمونهٔ بازگردانی به پیکسل')}
      aria-invalid={!valid(raw)} aria-describedby={valid(raw) ? undefined : hint} onChange={event => change(event.currentTarget.value)} />
    {!valid(raw) && <p id={hint} role="alert">{L(`Enter ${PREVIEW_MIN_WIDTH}–${PREVIEW_MAX_WIDTH} pixels.`,
      `عرض را بین ${PREVIEW_MIN_WIDTH} تا ${PREVIEW_MAX_WIDTH} پیکسل وارد کنید.`)}</p>}
  </fieldset>
}

function Sample({ side, style, raw, limits, kit, L }: {
  side: Side; style: LinkedStyle; raw: string; limits: ViewportLimits; kit: BuilderKit; L: L
}) {
  const id = 'style-sample-' + useId().replace(/[^a-zA-Z0-9_-]/g, '-')
  const width = readWidth(raw)
  const values = sharedStyleAtWidth(style.values, width, limits)
  const css = kitCss(kit).replaceAll(':is(.br-doc, .br-page)', '.' + id) + '\n' + advancedCss(id, values)
  const device = width <= limits.mobile ? L('Phone', 'موبایل') : width <= limits.tablet ? L('Tablet', 'تبلت') : L('Desktop', 'دسکتاپ')
  return <figure data-style-sample={side}>
    <figcaption>
      {side === 'current' ? L('Current', 'فعلی') : L('After restore', 'پس از بازگردانی')}
      <small>{device} · <bdi>{width} px</bdi></small>
    </figcaption>
    <div className={'bld-style-sample-window ' + id} aria-hidden="true">
      <style>{css}</style>
      <div className={'bld-style-sample ' + styleClass(id)}><span className="br-h">{L('Sample heading', 'تیتر نمونه')}</span></div>
    </div>
    <div className="bld-sample-values">
      <span>{L('Type', 'اندازهٔ خط')} · {values.fontSize ? <bdi>{values.fontSize} px</bdi> : L('Default', 'پیش‌فرض')}</span>
      <span>{L('Padding', 'فاصلهٔ درونی')} · {values.padding
        ? <bdi dir="ltr">{[values.padding.t, values.padding.r, values.padding.b, values.padding.l].join(' ')} px</bdi>
        : L('Default', 'پیش‌فرض')}</span>
    </div>
  </figure>
}

export default function StyleComparison({ current, previous, kit, limits = GRID_BREAKPOINT_DEFAULTS, L, disabled, onRestore }: Props) {
  const [width, setWidth] = useState(String(PREVIEW_WIDTH.desktop))
  const [independent, setIndependent] = useState<string | null>(null)
  const other = independent ?? width
  const restored = restoredAppearance(kit.styles ?? [], previous)
  if (!restored) return <p role="alert">{L('This revision has no usable appearance with the current parent.',
    'این نسخه با والد فعلی ظاهر قابل استفاده‌ای ندارد.')}</p>
  const parent = kit.styles?.find(style => style.id === current.parentId)
  const ready = valid(width) && valid(other)
  return <>
    <p>{L('These samples use the selected layer’s breakpoints and current palette. Local overrides are excluded.',
      'نمونه‌ها با نقاط شکست لایهٔ انتخابی و رنگ‌های فعلی سایت نمایش داده می‌شوند. تغییرات محلی در نمونه‌ها اعمال نمی‌شوند.')}</p>
    {parent && <p>{L('Both use the current parent', 'والد فعلی هر دو نمونه')} · <bdi>{parent.name}</bdi></p>}
    <WidthField side="current" raw={width} change={setWidth} intervals={kit.intervals} L={L} />
    <label className="bld-compare-lock">
      <input type="checkbox" checked={independent === null} data-style-sync-width=""
        onChange={event => setIndependent(event.currentTarget.checked ? null : width)} />
      {L('Use the same width for both', 'عرض یکسان برای هر دو نمونه')}
    </label>
    {independent !== null && <WidthField side="previous" raw={independent} change={setIndependent} intervals={kit.intervals} L={L} />}
    {ready && <div className="bld-style-comparison">
      <Sample side="current" style={current} raw={width} limits={limits} kit={kit} L={L} />
      <Sample side="previous" style={restored} raw={other} limits={limits} kit={kit} L={L} />
    </div>}
    <div className="bld-linked-actions">
      <button type="button" className="btn btn-ghost btn-sm" data-style-revert disabled={disabled || !ready}
        onClick={onRestore}>{L('Restore this revision', 'بازگردانی این نسخه')}</button>
    </div>
  </>
}
