'use client'

import { useMemo, useState } from 'react'
import { TAB_FLOW_LIMIT, tabFlows, tabFlowTargets, withTabFlows } from '@/modules/site/domain/builder-tab-flow'
import type { ColumnLayout } from '@/modules/site/domain/builder-layout'
import type { TabFieldProps } from './TabCopyFields'
import { ColumnFlowFields } from './LayoutInspector'
import { GridPreviewContext } from './grid-preview'

export function TabFlowFields({ doc, item, onChange, L }: TabFieldProps) {
  const [selected, select] = useState('')
  const fields = useMemo(() => doc ? tabFlowTargets(doc) : [], [doc])
  const flows = tabFlows(item)
  const field = fields.find(f => f.target === selected) ?? fields.find(f => flows.has(f.target)) ?? fields[0]
  if (!doc || (!field && !flows.size)) return null
  const custom = field && flows.get(field.target)
  const full = !custom && flows.size >= TAB_FLOW_LIMIT
  const stale = [...flows.keys()].filter(key => !fields.some(f => f.target === key))
  function update(layout?: ColumnLayout) {
    select(field.target)
    const next = new Map(flows)
    if (layout) next.set(field.target, layout)
    else next.delete(field.target)
    onChange(withTabFlows(item, next), true)
  }
  return <details className="bld-tab-flow">
    <summary>{L('Panel layout', 'چیدمان این بخش')} <bdi>{flows.size}/{TAB_FLOW_LIMIT}</bdi></summary>
    <div>
      {field && <>
        <label className="bld-field"><span>{L('Column or group', 'ستون یا گروه')}</span>
          <select className="select" value={field.target} onChange={event => select(event.target.value)}>
            {fields.map(f => <option key={f.target} value={f.target}>
              {L(`Section ${f.section} · Column ${f.column}`, `ردیف ${f.section} · ستون ${f.column}`)}
              {'group' in f && L(` · Group ${f.group}`, ` · گروه ${f.group}`)}
              {f.name && ' · ' + f.name}{flows.has(f.target) && ' ✓'}
            </option>)}
          </select>
        </label>
        {full ? <small>{L('Reset a layout to customize another.', 'برای تغییر مورد بعدی، یکی از چیدمان‌ها را بازنشانی کنید.')}</small> : <>
          <small>{custom ? L('Custom layout for this entry only.', 'این چیدمان فقط برای همین مورد است.')
            : L('Using the template layout.', 'چیدمان از قالب گرفته می‌شود.')}</small>
          {/* A nested grid must never resize the outer canvas column during a drag. */}
          <GridPreviewContext.Provider value={null}>
            <ColumnFlowFields key={field.target} layout={custom ?? field.layout} L={L} change={update} />
          </GridPreviewContext.Provider>
          {custom && <button className="btn btn-ghost btn-sm" type="button" data-tab-flow-reset onClick={() => update()}>
            {L('Restore template layout', 'بازگرداندن چیدمان قالب')}
          </button>}
        </>}
      </>}
      {!!stale.length && <button className="btn btn-ghost btn-sm" type="button" onClick={() => {
        const next = new Map(flows)
        for (const key of stale) next.delete(key)
        onChange(withTabFlows(item, next), true)
      }}>{L('Remove layouts for missing columns or groups', 'پاک کردن چیدمان ستون‌ها یا گروه‌های حذف‌شده')}</button>}
    </div>
  </details>
}
