'use client'

import { useState } from 'react'
import type { BuilderDoc } from '@/modules/site/domain/builder'
import type { AdvancedStyle } from '@/modules/site/domain/builder-style'
import type { BulkAction } from './bulk-operations'
import BulkMotion from './BulkMotion'
import './bulk-toolbar.css'

type Props = {
  doc: BuilderDoc
  count: number
  L: (en: string, fa: string) => string
  onAction: (action: BulkAction) => void
  onReadStyle: () => AdvancedStyle | undefined
  onExit: () => void
}

export function BulkToolbar({ doc, count, L, onAction, onReadStyle, onExit }: Props) {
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
