'use client'

import { useState } from 'react'
import type { BuilderDoc } from '@/modules/site/domain/builder'
import type { AdvancedStyle } from '@/modules/site/domain/builder-style'
import type { BulkAction } from './bulk-operations'
import { GRID_BREAKPOINT_DEFAULTS } from '@/modules/site/domain/grid-breakpoints'
import { BreakpointEditor } from './GridBreakpointFields'
import { useKit } from './kit-panel'
import BulkMotion from './BulkMotion'
import SelectionInheritance from './SelectionInheritance'
import SelectionLinks from './SelectionLinks'
import SelectionRanges from './SelectionRanges'
import SelectionVisibility from './SelectionVisibility'
import './bulk-toolbar.css'

type Props = {
  doc: BuilderDoc
  selected: ReadonlySet<string>
  L: (en: string, fa: string) => string
  onAction: (action: BulkAction) => void
  onReadStyle: () => AdvancedStyle | undefined
  onExit: () => void
}

function SelectionBreakpoints({ doc, selected, onAction, L }: Pick<Props, 'doc' | 'selected' | 'onAction' | 'L'>) {
  const blocks = doc.sections.flatMap(section => section.columns.flatMap(column =>
    column.widgets.filter(widget => selected.has(widget.id))))
  const kit = useKit()
  const linked = blocks.filter(widget => widget.adv?.kitBreakpoints).length
  const first = blocks[0]?.adv?.kitBreakpoints ? kit?.styleBreakpoints : blocks[0]?.adv?.styleBreakpoints
  const mixed = linked > 0 ? linked !== blocks.length : blocks.some(({ adv }) =>
    adv?.styleBreakpoints?.mobile !== first?.mobile || adv?.styleBreakpoints?.tablet !== first?.tablet)
  return <>
    <details className="bld-width-limits" data-batch-breakpoints="">
      <summary>{L('Style breakpoints', 'نقطه‌های شکست استایل')}</summary>
      {blocks.length ? <>
        <div className="bld-grid-breakpoint-actions">
          <button type="button" className="btn btn-ghost btn-sm" disabled={!kit || kit.unavailable || linked === blocks.length}
            data-batch-width-kit="" onClick={() => onAction({ kind: 'kit-breakpoints', follow: true })}>
            {L('Follow design kit', 'پیروی از کیت طراحی')}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={!linked}
            data-batch-width-local="" onClick={() => onAction({ kind: 'kit-breakpoints', follow: false })}>
            {L('Restore local widths', 'بازیابی عرض‌های محلی')}
          </button>
        </div>
        {linked > 0 && <p role="status">{L(`${linked} follow the kit. Applying widths here sets local values for all.`,
          `${linked.toLocaleString('fa-IR')} بلوک از کیت پیروی می‌کنند. اعمال عرض‌ها در اینجا برای همه مقدار محلی می‌گذارد.`)}</p>}
        <BreakpointEditor key={linked + ':' + blocks.map(w => w.id).join(':')}
        current={{ ...GRID_BREAKPOINT_DEFAULTS, ...first }} scope="style" batch={mixed ? 'mixed' : 'uniform'} L={L}
        change={value => onAction({ kind: 'style-breakpoints', limits: value && { mobile: value.mobile, tablet: value.tablet } })} />
      </>
        : <p>{L('Select blocks to edit their breakpoints.', 'برای تغییر نقطه‌های شکست، بلوک‌ها را انتخاب کنید.')}</p>}
    </details>
    {blocks.length > 0 && <SelectionLinks key={'links:' + blocks.map(block => block.id).join(':')} blocks={blocks} onAction={onAction} L={L} />}
    <SelectionInheritance key={'inherit:' + blocks.map(block => block.id).join(':')} blocks={blocks} onAction={onAction} L={L} />
    {blocks.length > 0 && <SelectionRanges key={blocks.map(block => block.id).join(':')}
      blocks={blocks} onAction={onAction} L={L} />}
    {blocks.length > 0 && <SelectionVisibility key={'visibility:' + blocks.map(block => block.id).join(':')}
      blocks={blocks} onAction={onAction} L={L} />}
  </>
}

export function BulkToolbar({ doc, selected, L, onAction, onReadStyle, onExit }: Props) {
  const count = selected.size
  const [columnId, setColumnId] = useState('')
  const destinations = doc.sections.flatMap((section, sectionIndex) => section.columns.map((column, columnIndex) => ({
    columnId: column.id,
    sectionId: section.id,
    label: `${sectionIndex + 1}.${columnIndex + 1}${section.anchor ? ` · #${section.anchor}` : ''}`,
  })))
  const target = destinations.find(destination => destination.columnId === columnId)
  const number = count.toLocaleString(L('en-US', 'fa-IR'))

  return <section className="builder-panel builder-inspector bld-bulk-toolbar" aria-label={L('Batch editing', 'ویرایش گروهی')}>
    <header>
      <h2>{L('Batch editing', 'ویرایش گروهی')}</h2>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onExit}>{L('Finish batch editing', 'پایان ویرایش گروهی')}</button>
    </header>
    <p role="status">{L(`${number} blocks selected`, `${number} بلوک انتخاب شده`)}</p>
    <p>{L('Each action makes one edit for Undo.', 'هر اقدام با یک بازگردانی به حالت قبل برمی‌گردد.')}</p>
    <button type="button" className="btn btn-ghost btn-sm" disabled={!count}
      onClick={() => onAction({ kind: 'group', name: L('Group', 'گروه') })}>
      {L('Group in a container', 'گروه‌بندی در کانتینر')}
    </button>
    <div className="bld-bulk-actions">
      <button type="button" className="btn btn-ghost btn-sm" disabled={!count} onClick={() => onAction({ kind: 'duplicate' })}>
        {L('Duplicate selected blocks', 'تکثیر بلوک‌های انتخاب‌شده')}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={!count} onClick={() => {
        const style = onReadStyle()
        if (style) onAction({ kind: 'style', style })
      }}>{L('Paste advanced style to selection', 'چسباندن استایل پیشرفته به انتخاب')}</button>
    </div>
    <SelectionBreakpoints doc={doc} selected={selected} L={L} onAction={onAction} />
    <BulkMotion doc={doc} L={L} onAction={onAction} />
    <fieldset disabled={!count} className="bld-bulk-align">
      <legend>{L('Align selected blocks', 'تراز بلوک‌های انتخاب‌شده')}</legend>
      <div className="bld-bulk-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onAction({ kind: 'align', align: 'start' })}>{L('Start', 'ابتدای سطر')}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onAction({ kind: 'align', align: 'center' })}>{L('Center', 'وسط')}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onAction({ kind: 'align', align: 'end' })}>{L('End', 'انتهای سطر')}</button>
      </div>
    </fieldset>
    <form className="bld-bulk-move" onSubmit={(event) => {
      event.preventDefault()
      if (count && target) onAction({ kind: 'move', target })
    }}>
      <label>
        <span>{L('Destination column', 'ستون مقصد')}</span>
        <select className="select" value={columnId} disabled={!count} onChange={(event) => setColumnId(event.currentTarget.value)}>
          <option value="">{L('Select a column', 'یک ستون انتخاب کنید')}</option>
          {destinations.map(destination => <option key={destination.columnId} value={destination.columnId}>{destination.label}</option>)}
        </select>
      </label>
      <button type="submit" className="btn btn-ghost btn-sm" disabled={!count || !target}>
        {L('Move selected blocks', 'انتقال بلوک‌های انتخاب‌شده')}
      </button>
    </form>
  </section>
}
