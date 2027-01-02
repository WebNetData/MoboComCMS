'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { createWidget, tabBlocks, validateWidgetStyle, WIDGET_LABELS, type BuilderWidget } from '@/modules/site/domain/builder'
import { MAX_COLUMN_WIDGETS, MAX_DOCUMENT_WIDGETS } from '@/modules/site/domain/builder-layout'
import {
  insertTabBlocks, movePanelBlock, readTabBlocks, removeTabBlock, TAB_BLOCK_LIMIT, TAB_BLOCK_TYPES,
  withTabBlocks, type TabBlock, type TabBlockType,
} from '@/modules/site/domain/builder-tab-blocks'
import type { TabFieldProps } from './TabCopyFields'
import { TabStructureFields } from './TabStructureFields'
import { panelColumn } from '@/modules/site/domain/builder-tab-canvas'
import { tabParents } from '@/modules/site/domain/builder-tab-parents'

type Update = (patch: Partial<Pick<BuilderWidget, 'style' | 'props' | 'adv'>>, history?: boolean) => void
export type TabInsertProps = TabFieldProps & { renderBlock: (widget: BuilderWidget, update: Update) => ReactNode }
type Translate = TabFieldProps['L']

function newBlock(type: TabBlockType, columnId: string, L: Translate): TabBlock {
  const widget = createWidget(type)
  const props = widget.props
  if (type === 'heading') Object.assign(props, { text: L('New heading', 'تیتر تازه'), level: 'h2' })
  if (type === 'text') props.html = L('<p>New paragraph</p>', '<p>پاراگراف تازه</p>')
  if (type === 'button') Object.assign(props, { label: L('Learn more', 'بیشتر بدانید'), href: '/' })
  if (type === 'hero' || type === 'cta') props.title = L('New title', 'عنوان تازه')
  if (type === 'faq') props.items = JSON.stringify([
    { q: 'پرسش اول', qEn: 'First question', a: 'پاسخ را اینجا بنویسید.', aEn: 'Write your answer here.' },
  ])
  if (type === 'pricing') props.items = JSON.stringify([
    { title: 'طرح پایه', titleEn: 'Basic plan', price: '', priceEn: '', href: '', label: '', labelEn: '' },
  ])
  if (type === 'stats') props.items = JSON.stringify([{ value: '0', label: 'تعداد', labelEn: 'Count' }])
  if (type === 'social') props.items = JSON.stringify([{ network: 'website', href: '' }])
  if (type === 'gallery' || type === 'carousel' || type === 'filter-gallery') {
    props.items = JSON.stringify([{ src: '', alt: '' }])
  }
  if (type === 'team') props.items = JSON.stringify([
    { name: L('Team member', 'نام عضو'), role: L('Role', 'نقش در تیم'), text: '', photo: '', href: '' },
  ])
  if (type === 'logos') props.items = JSON.stringify([
    { alt: L('Brand name', 'نام برند'), src: '', href: '' },
  ])
  if (type === 'steps') props.items = JSON.stringify([
    { title: L('First step', 'گام اول'), text: L('Describe where to start.', 'نقطهٔ شروع را توضیح دهید.') },
    { title: L('Next step', 'گام بعدی'), text: L('Describe what follows.', 'مرحلهٔ بعد را توضیح دهید.') },
  ])
  if (type === 'timeline') props.items = JSON.stringify([
    { date: L('Day one', 'روز اول'), title: L('Start', 'شروع'), text: '' },
    { date: L('Day two', 'روز دوم'), title: L('Review', 'بازبینی'), text: '' },
  ])
  if (type === 'comparison') {
    props.names = L('Basic\nPro', 'پایه\nحرفه‌ای')
    props.items = JSON.stringify([{ feature: L('Support', 'پشتیبانی'), v1: 'yes', v2: 'yes' },
      { feature: L('Advanced reports', 'گزارش‌های پیشرفته'), v1: 'no', v2: 'yes' }])
  }
  return { columnId, widget: { ...widget, type, id: 'local-' + widget.id } }
}

function AddBlock({ doc, L, add, start }: {
  start?: string
  doc: NonNullable<TabFieldProps['doc']>; L: Translate; add: (block: TabBlock) => void
}) {
  const [type, choose] = useState<TabBlockType>('heading')
  const [target, select] = useState(start ?? '')
  const columns = doc.sections.flatMap((s, index) => s.columns.map((column, c) => ({
    id: column.id, size: column.widgets.length, name: column.layerName,
    label: L(`Section ${index + 1} · Column ${c + 1}`, `ردیف ${index + 1} · ستون ${c + 1}`),
  })))
  const available = columns.filter(c => c.size < MAX_COLUMN_WIDGETS)
  const current = available.find(c => c.id === target) ?? available[0]
  if (!current || columns.reduce((n, c) => n + c.size, 0) >= MAX_DOCUMENT_WIDGETS) {
    return <small>{L('The template has no free slots.', 'ظرفیت قالب تکمیل شده است.')}</small>
  }
  return <>
    <label className="bld-field"><span>{L('New block', 'بلوک جدید')}</span>
      <select className="select" data-tab-add-type value={type} onChange={e => choose(e.target.value as TabBlockType)}>
        {TAB_BLOCK_TYPES.map(key => <option key={key} value={key}>{L(WIDGET_LABELS[key].en, WIDGET_LABELS[key].fa)}</option>)}
      </select>
    </label>
    <label className="bld-field"><span>{L('Insert in', 'محل افزودن')}</span>
      <select className="select" data-tab-add-column value={current.id} onChange={e => select(e.target.value)}>
        {columns.map(c => <option key={c.id} value={c.id} disabled={c.size >= MAX_COLUMN_WIDGETS}>
          {c.label}{c.name && ' · ' + c.name} ({c.size}/{MAX_COLUMN_WIDGETS})
        </option>)}
      </select>
    </label>
    <button type="button" className="btn btn-primary btn-sm" data-tab-add onClick={() => add(newBlock(type, current.id, L))}>
      {L('Add to this entry', 'افزودن فقط به همین مورد')}
    </button>
  </>
}

function EditBlock({ blocks, active, select, inserted, item, onChange, L, renderBlock, doc }: TabInsertProps & {
  blocks: TabBlock[]; active: TabBlock; select: (id: string) => void; inserted: boolean
}) {
  const [tooLong, setTooLong] = useState(false)
  const { widget } = active
  const destination = tabParents(item).get(active.columnId + ':' + widget.type + ':' + widget.id)?.split(':')[0] || active.columnId
  const update: Update = (patch, history = false) => {
    const next = blocks.map(b => b === active ? { ...b, widget: { ...widget, ...patch } } : b)
    let result
    try { result = withTabBlocks(item, next) } catch { setTooLong(true); return }
    setTooLong(false)
    onChange(result, history)
  }
  let invalid = false
  try { tabBlocks(item) } catch { invalid = true }
  return <>
    <label className="bld-field"><span>{L('Edit local block', 'ویرایش بلوک اختصاصی')}</span>
      <select className="select" data-tab-edit value={widget.id} onChange={e => select(e.target.value)}>
        {blocks.map(({ widget: w }, index) => {
          const label = WIDGET_LABELS[w.type]
          return <option key={w.id} value={w.id}>{index + 1}. {L(label.en, label.fa)}</option>
        })}
      </select>
    </label>
    {!inserted && <small role="status">{L('The original column is unavailable or full. This block is not displayed.',
      'ستون اصلی در دسترس نیست یا پر شده است. این بلوک نمایش داده نمی‌شود.')}</small>}
    {!item.templateId && doc && doc.sections.length > 1 && <label className="bld-field">
      <span>{L('Move block to', 'انتقال بلوک به')}</span>
      <select className="select" data-tab-move-block value={destination}
        onChange={e => onChange(movePanelBlock(item, widget.id, e.target.value), true)}>
        {doc.sections.flatMap((row, index) => row.columns.map((column, c) =>
          <option key={column.id} value={column.id}>{L(`Row ${index + 1} · Column ${c + 1}`, `ردیف ${index + 1} · ستون ${c + 1}`)}</option>))}
      </select>
    </label>}
    <div className="bld-tab-editor" data-tab-editor>{renderBlock(widget, update)}</div>
    {tooLong && <small role="alert">{L('Shorten this block before saving.', 'محتوای این بلوک را کوتاه‌تر کنید.')}</small>}
    {invalid && <small role="alert">{L('Check the links and image addresses of local blocks.', 'پیوندها و نشانی تصاویر بلوک‌های اختصاصی را بررسی کنید.')}</small>}
    <button type="button" className="btn btn-ghost btn-sm" data-tab-remove
      onClick={() => onChange(removeTabBlock(item, blocks, widget.id), true)}>
      {L('Remove this block', 'حذف این بلوک')}
    </button>
  </>
}

export function TabInsertFields(props: TabInsertProps & { selectedRow: number; selected: string; select: (id: string) => void }) {
  const { item, doc, L, onChange, selected, select } = props
  const blocks = useMemo(() => {
    try {
      return readTabBlocks(item, ({ columnId, widget }) => ({
        columnId, widget: { ...widget, style: validateWidgetStyle(widget.style) },
      }))
    } catch { return null }
  }, [item])
  const design = useMemo(() => doc && blocks && insertTabBlocks(doc, blocks), [doc, blocks])
  if (!blocks) return <small role="alert">{L('Invalid local blocks. Undo the last edit.', 'بلوک‌های اختصاصی نامعتبرند. آخرین تغییر را برگردانید.')}</small>
  const active = blocks.find(b => b.widget.id === selected) ?? blocks[0]
  return <>
    {design && <details className="bld-tab-insert">
      <summary>{L('Local blocks', 'بلوک‌های اختصاصی')} <bdi>{blocks.length}/{TAB_BLOCK_LIMIT}</bdi></summary>
      <div>
        {blocks.length < TAB_BLOCK_LIMIT && <AddBlock key={props.selectedRow}
          start={item.templateId ? undefined : panelColumn(1, props.selectedRow)} doc={design} L={L} add={block => {
          select(block.widget.id)
          onChange(withTabBlocks(item, [...blocks, block]), true)
        }} />}
        {active && <EditBlock {...props} key={active.widget.id} blocks={blocks} active={active} select={select}
          inserted={design.sections.some(s => s.columns.some(c => c.widgets.includes(active.widget)))} />}
        {!!blocks.length && <small>{L('Use the move and order controls below. Switching templates clears these blocks.',
          'برای جابه‌جایی و ترتیب از تنظیمات پایین استفاده کنید. تغییر قالب، بلوک‌های اختصاصی را پاک می‌کند.')}</small>}
      </div>
    </details>}
    <TabStructureFields {...props} doc={design ?? undefined} />
  </>
}
