'use client'

import { useMemo, useState } from 'react'
import { BUILDER_ITEM_TEXT_LIMIT, validBuilderLink, WIDGET_LABELS } from '@/modules/site/domain/builder'
import {
  moveTabWidget, orderedSiblings, TAB_LINK_LIMIT, TAB_ORDER_LIMIT, tabGroups, tabLinkFields, tabLinks,
  tabOrder, validTabLink, withTabLinks, withTabOrder,
} from '@/modules/site/domain/builder-tab-layout'
import { Destination } from './CanvasText'
import type { TabFieldProps } from './TabCopyFields'

function EditLink({ sections, value, L, apply, countdown }: Pick<TabFieldProps, 'sections' | 'L'> & {
  countdown: boolean
  value: string; apply: (link: string) => void
}) {
  const [edited, edit] = useState<string>()
  const draft = edited ?? value
  const link = draft.trim()
  const valid = validTabLink(link, validBuilderLink) && !(countdown && link === '#')
  const missing = link.startsWith('#') && link !== '#' && sections.filter(section => '#' + section.anchor === link).length !== 1
  const problem = missing ? L('Choose a unique section on this page.', 'یک بخش با نام یکتا از همین صفحه انتخاب کنید.')
    : link && !valid ? L('Use /path, #section or a full HTTP or HTTPS address without credentials.',
      'مسیر داخلی، شناسهٔ بخش یا نشانی کامل HTTP یا HTTPS بدون نام کاربری و رمز وارد کنید.') : ''
  return <>
    <Destination sections={sections} value={draft} limit={BUILDER_ITEM_TEXT_LIMIT} change={edit} L={L} problem={problem} />
    <button type="button" className="btn btn-ghost btn-sm" disabled={!valid || missing || link === value}
      data-tab-link-apply="" onClick={() => apply(link)}>{L('Apply link', 'اعمال پیوند')}</button>
  </>
}

export function TabLinkFields({ doc, item, onChange, sections, L }: TabFieldProps) {
  const [selected, select] = useState('')
  const fields = useMemo(() => doc?.sections.flatMap(section => section.columns.flatMap(column =>
    column.widgets.flatMap(tabLinkFields))) ?? [], [doc])
  const values = tabLinks(item, validBuilderLink)
  if (!doc || (!fields.length && !values.size)) return null
  const field = fields.find(f => f.target === selected) ?? fields.find(f => values.has(f.target)) ?? fields[0]
  const missing = [...values.keys()].filter(key => !fields.some(f => f.target === key))
  const update = (href?: string) => {
    const next = new Map(values)
    select(field.target)
    if (href) next.set(field.target, href)
    else next.delete(field.target)
    onChange(withTabLinks(item, next), true)
  }
  return <details className="bld-tab-links">
    <summary>{L('Template links', 'پیوندهای قالب')} <bdi dir="ltr">{values.size} / {TAB_LINK_LIMIT}</bdi></summary>
    <div>
      <small>{L('Only this item changes. Dynamic links follow their data source.',
        'فقط همین مورد تغییر می‌کند. پیوندهای پویا از منبع داده پیروی می‌کنند.')}</small>
      {field && <>
        <label className="bld-item-row">
          <span>{L('Choose a link', 'انتخاب پیوند')}</span>
          <select className="select" data-tab-link-field="" value={field.target} onChange={event => select(event.target.value)}>
            {fields.map((f, i) => {
              const widget = WIDGET_LABELS[f.type]
              const kind = f.key === 'secondaryHref' ? L('Second button', 'دکمهٔ دوم') : L(widget.en, widget.fa)
              return <option key={f.target} value={f.target}>
                {values.has(f.target) ? '✓ ' : ''}{i + 1}. {kind}{f.name ? ' · ' + f.name : ''}
              </option>
            })}
          </select>
        </label>
        {values.has(field.target) || values.size < TAB_LINK_LIMIT
          ? <EditLink key={JSON.stringify([item.title, field.target, values.get(field.target), field.href])}
              sections={sections} value={values.get(field.target) ?? field.href} L={L} apply={update} countdown={field.type === 'countdown'} />
          : <small>{L('Restore a link before changing another.', 'ابتدا یک پیوند را به حالت اصلی برگردانید.')}</small>}
        {values.has(field.target) && <button type="button" className="btn btn-ghost btn-sm" data-tab-link-reset=""
          onClick={() => update()}>{L('Restore template link', 'بازگشت به پیوند قالب')}</button>}
      </>}
      {!!missing.length && <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
        const next = new Map(values)
        for (const key of missing) next.delete(key)
        onChange(withTabLinks(item, next), true)
      }}>{L('Clear unavailable links', 'پاک کردن پیوندهای ناموجود')} ({missing.length})</button>}
    </div>
  </details>
}

export function TabOrderFields({ doc, item, onChange, L }: TabFieldProps) {
  const groups = useMemo(() => doc ? tabGroups(doc) : [], [doc])
  const order = tabOrder(item)
  if (!doc || (!groups.length && !order.length)) return null
  return <details className="bld-tab-order">
    <summary>{L('Template block order', 'ترتیب بلوک‌های قالب')}{order.length ? ' ✓' : ''}</summary>
    <div>
      <small>{L('Reorder blocks within a column or group. Pinned blocks keep their positions.',
        'بلوک‌ها را در همان ستون یا گروه جابه‌جا کنید. بلوک‌های سنجاق‌شده در جای خود می‌مانند.')}</small>
      {groups.map(({ list, section, column, name }) => {
        const ordered = orderedSiblings(list, order)
        const full = order.filter(key => !list.some(widget => widget.id === key)).length + list.length > TAB_ORDER_LIMIT
        const move = (id: string, delta: 1 | -1) => {
          const next = moveTabWidget(list, order, id, delta)
          if (next && next.length <= TAB_ORDER_LIMIT) onChange(withTabOrder(item, next), true)
        }
        return <div className="bld-tab-group" key={list[0].id}>
          <small>{name || L(`Section ${section} · Column ${column}`, `بخش ${section} · ستون ${column}`)}</small>
          {full && <small>{L('Restore the order before moving more blocks.', 'ابتدا ترتیب اصلی را برگردانید.')}</small>}
          {ordered.map((widget, i) => {
            const label = WIDGET_LABELS[widget.type]
            const title = widget.layerName || L(label.en, label.fa)
            return <div key={widget.id} data-tab-order-item={widget.id}>
              <span>{i + 1}. {title}</span>
              <button type="button" className="btn btn-ghost btn-sm" disabled={full || !i}
                aria-label={L('Move up', 'بالا بردن') + ' · ' + title} onClick={() => move(widget.id, -1)}>↑</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={full || i === ordered.length - 1}
                aria-label={L('Move down', 'پایین بردن') + ' · ' + title} onClick={() => move(widget.id, 1)}>↓</button>
            </div>
          })}
        </div>
      })}
      {!!order.length && <button type="button" className="btn btn-ghost btn-sm" data-tab-order-reset=""
        onClick={() => onChange(withTabOrder(item, []), true)}>{L('Restore template order', 'بازگشت به ترتیب قالب')}</button>}
    </div>
  </details>
}
