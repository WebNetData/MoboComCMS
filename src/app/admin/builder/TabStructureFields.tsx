'use client'

import { useMemo, useState } from 'react'
import { WIDGET_LABELS } from '@/modules/site/domain/builder'
import { containerChain } from '@/modules/site/domain/builder-layout'
import { tabOrder, withTabOrder } from '@/modules/site/domain/builder-tab-layout'
import {
  projectTabParents, TAB_PARENT_LIMIT, tabParents, tabParentTargets, withTabParents,
} from '@/modules/site/domain/builder-tab-parents'
import type { TabFieldProps } from './TabCopyFields'
import { TabOrderFields } from './TabLayoutFields'

function GroupDestination({ field, parents, select, item, L, onChange }: Pick<TabFieldProps, 'item' | 'L' | 'onChange'> & {
  field: ReturnType<typeof tabParentTargets>[number]
  parents: ReadonlyMap<string, string>
  select: (key: string) => void
}) {
  const custom = parents.has(field.key)
  const inherited = field.widget.containerId || ''
  const current = parents.get(field.key)
  const destination = current && !field.groups.some(g => g.id === current) ? inherited : current ?? inherited
  function change(target: string) {
    select(field.key)
    const next = new Map(parents)
    if (target === inherited) next.delete(field.key)
    else next.set(field.key, target)
    // Drop only this widget's old rank. Others keep their relative order.
    const order = tabOrder(item).filter(id => id !== field.widget.id)
    onChange(withTabParents(withTabOrder(item, order), next), true)
  }
  const original = L(' (template)', ' (قالب)')
  return <>
    {custom || parents.size < TAB_PARENT_LIMIT ? <label className="bld-field">
      <span>{L('Destination', 'مقصد')}</span>
      <select className="select" data-tab-parent-target value={destination} onChange={e => change(e.target.value)}>
        <option value="">{L('Outside groups', 'بیرون از گروه‌ها')}{!inherited && original}</option>
        {field.groups.map(group => <option key={group.id} value={group.id}>
          {containerChain(field.groups, group.id).map(g => g.name || L('Group ', 'گروه ') + (field.groups.indexOf(g) + 1)).join(' / ')}
          {group.id === inherited && original}
        </option>)}
      </select>
    </label> : <small>{L('Restore a block to move another.', 'برای انتقال بعدی ابتدا یک بلوک را برگردانید.')}</small>}
    {custom && <button type="button" className="btn btn-ghost btn-sm" data-tab-parent-reset
      onClick={() => change(inherited)}>{L('Restore template group', 'بازگرداندن گروه قالب')}</button>}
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
    f.key === key && (!target || f.groups.some(group => group.id === target))))
  return <>
    {doc && (field || parents.size > 0) && <details className="bld-tab-parents">
      <summary>{L('Move between groups', 'انتقال بین گروه‌ها')} <bdi>{parents.size}/{TAB_PARENT_LIMIT}</bdi></summary>
      <div>
        <small>{L('Move a block within this column for this entry only. Pinned blocks stay in place.',
          'بلوک را فقط در همین مورد بین گروه‌های یک ستون منتقل کنید. بلوک‌های سنجاق‌شده در جای خود می‌مانند.')}</small>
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
          <GroupDestination field={field} parents={parents} select={select} item={item} L={L} onChange={onChange} />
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
