'use client'

import { useMemo, useState } from 'react'
import { WIDGET_LABELS, type BuilderDoc, type JsonItem } from '@/modules/site/domain/builder'
import { TAB_COPY_LIMIT, tabCopyFields, tabCopyValues, withTabCopy } from '@/modules/site/domain/builder-tab-copy'
import { TabFlowFields } from './TabFlowFields'
import { DetachTemplate, TabLibraryFields } from './TabLibraryFields'
import { TabCanvasFields } from './TabCanvasFields'
import { TabImageFields } from './TabImageFields'
import { TabLinkFields } from './TabLayoutFields'
import { TabInsertFields, type TabInsertProps } from './TabInsertFields'

type Translate = (en: string, fa: string) => string
const labels: Record<string, [string, string]> = {
  title: ['Title', 'عنوان'], eyebrow: ['Eyebrow', 'روتیتر'], text: ['Text', 'متن'],
  label: ['Button', 'دکمه'], secondaryLabel: ['Second button', 'دکمهٔ دوم'],
}

export type TabFieldProps = {
  sections: BuilderDoc['sections']
  pageId: string
  doc?: BuilderDoc
  item: JsonItem
  onChange: (next: JsonItem, history: boolean) => void
  L: Translate
}

export function TabTemplateFields(props: TabInsertProps & { room: number }) {
  const [selected, select] = useState(1)
  const [block, selectBlock] = useState('')
  return <>
    <TabCanvasFields {...props} selected={selected} select={select} selectBlock={selectBlock} />
    <TabCopyFields {...props} />
    <TabImageFields {...props} />
    <TabLinkFields {...props} />
    <TabInsertFields {...props} selectedRow={selected} selected={block} select={selectBlock} />
    <TabFlowFields {...props} />
    {props.item.templateId ? <DetachTemplate {...props} /> : <TabLibraryFields {...props} />}
  </>
}

function TabCopyFields({ doc, item, onChange, L }: TabFieldProps) {
  const [selected, select] = useState('')
  const fields = useMemo(() => doc ? tabCopyFields(doc) : [], [doc])
  const values = tabCopyValues(item)
  const field = fields.find(option => option.target === selected)
    ?? fields.find(option => values.has(option.target)) ?? fields[0]
  if (!doc || (!field && !values.size)) return null
  const custom = field && values.has(field.target)
  const full = !custom && values.size >= TAB_COPY_LIMIT
  const update = (text: string, reset = false) => {
    select(field.target)
    const next = new Map(values)
    if (text) next.set(field.target, text)
    else next.delete(field.target)
    onChange(withTabCopy(item, next), reset)
  }
  const missing = [...values.keys()].filter(target => !fields.some(option => option.target === target))
  return <details className="bld-tab-copy">
    <summary>{L('Customize template text', 'ویرایش متن قالب')} <bdi dir="ltr">{values.size} / {TAB_COPY_LIMIT}</bdi></summary>
    <div>
      <small>{L('Only this item changes. Empty fields follow the saved template.', 'فقط همین مورد تغییر می‌کند. فیلد خالی از قالب ذخیره‌شده پیروی می‌کند.')}</small>
      {field && <>
        <label className="bld-item-row">
          <span>{L('Template field', 'فیلد قالب')}</span>
          <select className="select" value={field.target} onChange={event => select(event.target.value)}>
            {fields.map((option, index) => {
              const widget = WIDGET_LABELS[option.type]
              const name = option.name || L(widget.en, widget.fa)
              return <option key={option.target} value={option.target}>
                {values.has(option.target) ? '✓ ' : ''}{index + 1}. {name} · {L(...labels[option.base])} ({option.key === option.base ? 'FA' : 'EN'})
              </option>
            })}
          </select>
        </label>
        <label className="bld-item-row">
          <span>{L('Text for this item', 'متن همین مورد')}</span>
          <textarea className="textarea" rows={2} dir={field.key === field.base ? 'rtl' : 'ltr'}
            maxLength={field.max} disabled={full} value={values.get(field.target) ?? ''}
            placeholder={field.text || L('Empty in template', 'در قالب خالی است')}
            onChange={event => update(event.target.value)} />
        </label>
        {custom && <button type="button" className="btn btn-ghost btn-sm" onClick={() => update('', true)}>
          {L('Restore template text', 'بازگشت به متن قالب')}
        </button>}
        {full && <small>{L('Restore a field before changing another.', 'ابتدا یکی از فیلدها را به متن قالب برگردانید.')}</small>}
      </>}
      {!!missing.length && <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
        const next = new Map(values)
        for (const target of missing) next.delete(target)
        onChange(withTabCopy(item, next), true)
      }}>{L('Clear unavailable fields', 'پاک کردن فیلدهای ناموجود')} ({missing.length})</button>}
    </div>
  </details>
}
