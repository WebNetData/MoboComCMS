'use client'

import { useMemo, useRef, useState } from 'react'
import { WIDGET_LABELS, type BuilderDoc, type JsonItem } from '@/modules/site/domain/builder'
import { TAB_COPY_LIMIT, tabCopyFields, tabCopyValues, withTabCopy } from '@/modules/site/domain/builder-tab-copy'
import { splitCountdownDate } from '@/modules/site/domain/builder-countdown'
import CountdownDateField from './CountdownDateField'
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
  done: ['Text after countdown ends', 'متن پس از پایان شمارش معکوس'], until: ['Countdown deadline', 'مهلت شمارش معکوس'],
  backTitle: ['Back title', 'تیتر پشت کارت'], backText: ['Back text', 'متن پشت کارت'],
  before: ['Text before', 'متن پیش از کلمه‌ها'], after: ['Text after', 'متن پس از کلمه‌ها'],
  words: ['Changing words', 'کلمه‌های متغیر'], count: ['Count', 'تعداد'],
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

function TabDeadlineField({ saved, inherited, disabled, L, onChange }: {
  saved?: string
  inherited: string
  disabled: boolean
  L: Translate
  onChange: (value: string) => void
}) {
  const custom = saved !== undefined
  const inheritedRaw = custom ? undefined : splitCountdownDate(inherited).raw
  return <>
    <small role="status">{custom
      ? L('Custom deadline for this item', 'مهلت اختصاصی این مورد')
      : L('Following the saved template deadline', 'پیروی از مهلت ذخیره‌شدهٔ قالب')}</small>
    {inheritedRaw && <small>
      {L('Legacy template date', 'تاریخ قدیمی قالب')} <bdi className="bld-datetime-legacy" dir="ltr">{inheritedRaw}</bdi>
    </small>}
    <fieldset className="bld-tab-copy-deadline" disabled={disabled}
      aria-label={L('Countdown deadline for this item', 'مهلت شمارش معکوس این مورد')}>
      <CountdownDateField value={saved ?? (inheritedRaw ? '' : inherited)} L={L}
        onChange={next => { if (next || custom) onChange(next) }} />
    </fieldset>
  </>
}

function TabCopyFields({ doc, item, onChange, L }: TabFieldProps) {
  const [selected, select] = useState('')
  const picker = useRef<HTMLSelectElement>(null)
  const fields = useMemo(() => doc ? tabCopyFields(doc) : [], [doc])
  const values = tabCopyValues(item)
  const field = fields.find(option => option.target === selected)
    ?? fields.find(option => values.has(option.target)) ?? fields[0]
  if (!doc || (!field && !values.size)) return null
  const value = field && values.get(field.target)
  const custom = value !== undefined
  const deadline = field?.base === 'until'
  const full = !custom && values.size >= TAB_COPY_LIMIT
  const update = (text: string, reset = false) => {
    if (full) return
    select(field.target)
    const next = new Map(values)
    if (text) next.set(field.target, text)
    else next.delete(field.target)
    onChange(withTabCopy(item, next), reset)
  }
  const missing = [...values.keys()].filter(target => !fields.some(option => option.target === target))
  return <details className="bld-tab-copy">
    <summary>{L('Customize template text and deadlines', 'ویرایش متن و مهلت‌های قالب')} <bdi dir="ltr">{values.size} / {TAB_COPY_LIMIT}</bdi></summary>
    <div>
      <small>{L('Only this item changes. Empty fields follow the saved template.', 'فقط همین مورد تغییر می‌کند. فیلد خالی از قالب ذخیره‌شده پیروی می‌کند.')}</small>
      {field && <>
        <label className="bld-item-row">
          <span>{L('Template field', 'فیلد قالب')}</span>
          <select className="select" ref={picker} data-tab-copy-field value={field.target} onChange={event => select(event.target.value)}>
            {fields.map((option, index) => {
              const widget = WIDGET_LABELS[option.type]
              const name = option.name || L(widget.en, widget.fa)
              return <option key={option.target} value={option.target}>
                {values.has(option.target) ? '✓ ' : ''}{index + 1}. {name} · {L(...labels[option.base])}
                {option.localized && (option.key === option.base ? ' (FA)' : ' (EN)')}
              </option>
            })}
          </select>
        </label>
        {deadline ? <TabDeadlineField key={field.target} saved={value} inherited={field.text} disabled={full} L={L}
          onChange={next => update(next, true)} /> : <label className="bld-item-row">
          <span>{L('Text for this item', 'متن همین مورد')}</span>
          <textarea className="textarea" rows={2} dir={field.localized ? (field.key === field.base ? 'rtl' : 'ltr') : 'auto'}
            maxLength={field.max} disabled={full} value={value ?? ''}
            placeholder={field.text || L('Empty in template', 'در قالب خالی است')}
            onChange={event => update(event.target.value)} />
        </label>}
        {custom && <button type="button" className="btn btn-ghost btn-sm" data-tab-copy-reset onClick={() => {
          picker.current?.focus()
          update('', true)
        }}>
          {deadline ? L('Restore template deadline', 'بازگشت به مهلت قالب') : L('Restore template text', 'بازگشت به متن قالب')}
        </button>}
        {full && <small>{L('Restore a field before changing another.', 'ابتدا یکی از فیلدها را به مقدار قالب برگردانید.')}</small>}
      </>}
      {!!missing.length && <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
        const next = new Map(values)
        for (const target of missing) next.delete(target)
        onChange(withTabCopy(item, next), true)
      }}>{L('Clear unavailable fields', 'پاک کردن فیلدهای ناموجود')} ({missing.length})</button>}
    </div>
  </details>
}
