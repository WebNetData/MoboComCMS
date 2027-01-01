'use client'

import { useMemo, useState } from 'react'
import { WIDGET_LABELS } from '@/modules/site/domain/builder'
import { MAX_COLUMN_WIDGETS } from '@/modules/site/domain/builder-layout'
import { tabOrder, withTabOrder } from '@/modules/site/domain/builder-tab-layout'
import {
  projectTabParents, TAB_PARENT_LIMIT, tabParents, tabParentTargets, withTabParents,
} from '@/modules/site/domain/builder-tab-parents'
import type { TabFieldProps } from './TabCopyFields'
import { TabOrderFields } from './TabLayoutFields'

type Target = ReturnType<typeof tabParentTargets>[number]

function Destinations({ field, doc, value, L, change }: Pick<TabFieldProps, 'doc' | 'L'> & {
  field: Target; value: string; change: (value: string) => void
}) {
  const columns = doc?.sections[field.section - 1]?.columns ?? []
  const inherited = field.widget.containerId ?? ''
  const current = columns.find(column => column.widgets.some(w => w.id === field.widget.id))
  const active = field.options.find(option => option.value === value)
  const unavailable = active && current && active.columnId !== current.id
  return <>
    <label className="bld-field">
      <span>{L('Destination', 'مقصد')}</span>
      <select className="select" data-tab-parent-target value={active && !unavailable ? value : inherited}
        onChange={e => change(e.target.value)}>
        {field.options.map(option => {
          const widgets = columns.find(c => c.id === option.columnId)?.widgets
          const full = option.value !== inherited && option.columnId !== current?.id && (widgets?.length ?? 0) >= MAX_COLUMN_WIDGETS
          const column = L('Column ', 'ستون ') + option.column + (option.name ? ' · ' + option.name : '')
          const path = option.path.map(g => g.name || L('Group ', 'گروه ') + g.index)
          return <option key={option.value} value={option.value} disabled={full}>
            {column} · {path.length ? path.join(' / ') : L('Outside groups', 'بیرون از گروه‌ها')}
            {option.value === inherited && L(' (template)', ' (قالب)')}{full && L(' (full)', ' (پر)')}
          </option>
        })}
      </select>
    </label>
    {unavailable && <small role="status">{L('The destination is full. The block stays in its original column.',
      'ستون مقصد پر است. بلوک در ستون اصلی می‌ماند.')}</small>}
  </>
}

function BlockDestination({ field, parents, select, item, doc, L, onChange }: Pick<TabFieldProps, 'doc' | 'item' | 'L' | 'onChange'> & {
  field: Target
  parents: ReadonlyMap<string, string>
  select: (key: string) => void
}) {
  const custom = parents.has(field.key)
  const inherited = field.widget.containerId || ''
  function change(target: string) {
    select(field.key)
    const next = new Map(parents)
    if (target === inherited) next.delete(field.key)
    else next.set(field.key, target)
    // Drop only this widget's old rank. Others keep their relative order.
    const order = tabOrder(item).filter(id => id !== field.widget.id)
    onChange(withTabParents(withTabOrder(item, order), next), true)
  }
  return <>
    {custom || parents.size < TAB_PARENT_LIMIT
      ? <Destinations field={field} value={parents.get(field.key) ?? inherited} doc={doc} L={L} change={change} />
      : <small>{L('Restore a block to move another.', 'برای انتقال بعدی ابتدا یک بلوک را برگردانید.')}</small>}
    {custom && <button type="button" className="btn btn-ghost btn-sm" data-tab-parent-reset
      onClick={() => change(inherited)}>{L('Restore template position', 'بازگرداندن جای بلوک در قالب')}</button>}
  </>
}

export function TabStructureFields(props: TabFieldProps) {
  const { doc, item, L, onChange } = props
  const [selected, select] = useState('')
  const fields = useMemo(() => doc ? tabParentTargets(doc) : [], [doc])
  const parents = useMemo(() => tabParents(item), [item])
  const grouped = useMemo(() => doc && projectTabParents(doc, parents), [doc, parents])
  const field = fields.find(f => f.key === selected) ?? fields.find(f => parents.has(f.key)) ?? fields[0]
  const missing = [...parents].filter(([key, target]) => !fields.some(f =>
    f.key === key && f.options.some(option => option.value === target)))
  return <>
    {doc && (field || parents.size > 0) && <details className="bld-tab-parents">
      <summary>{L('Move between columns and groups', 'انتقال بین ستون‌ها و گروه‌ها')} <bdi>{parents.size}/{TAB_PARENT_LIMIT}</bdi></summary>
      <div>
        <small>{L('Choose a column or group in this section. Only this entry changes. Pinned blocks stay in place.',
          'ستون یا گروه مقصد را در همین ردیف انتخاب کنید. فقط همین مورد تغییر می‌کند. بلوک‌های سنجاق‌شده ثابت می‌مانند.')}</small>
        {field && <>
          <label className="bld-field"><span>{L('Block', 'بلوک')}</span>
            <select className="select" data-tab-parent-block value={field.key} onChange={e => select(e.target.value)}>
              {fields.map(f => {
                const label = WIDGET_LABELS[f.widget.type]
                return <option key={f.key} value={f.key}>
                  {parents.has(f.key) && '✓ '}{f.section}.{f.column}.{f.index} · {f.widget.layerName || L(label.en, label.fa)}
                </option>
              })}
            </select>
          </label>
          <BlockDestination field={field} parents={parents} select={select} item={item} doc={grouped} L={L} onChange={onChange} />
        </>}
        {!!missing.length && <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
          const next = new Map(parents)
          for (const [key] of missing) next.delete(key)
          onChange(withTabParents(item, next), true)
        }}>{L('Remove unavailable moves', 'پاک کردن انتقال‌های ناموجود')} ({missing.length})</button>}
      </div>
    </details>}
    <TabOrderFields {...props} doc={grouped} />
  </>
}
