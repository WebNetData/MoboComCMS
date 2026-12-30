'use client'

import { useRef, useState } from 'react'
import { WIDGET_LABELS, type BuilderWidget } from '@/modules/site/domain/builder'
import type { BulkAction } from './bulk-operations'
import StyleRanges from './StyleRanges'

type Props = {
  blocks: BuilderWidget[]
  onAction: (action: BulkAction) => void
  L: (en: string, fa: string) => string
}

export default function SelectionRanges({ blocks, onAction, L }: Props) {
  const [sourceId, setSourceId] = useState('')
  const panel = useRef<HTMLDivElement>(null)
  const first = blocks[0].adv?.styleRanges
  const signature = JSON.stringify(first)
  const mixed = blocks.some(block => JSON.stringify(block.adv?.styleRanges) !== signature)
  const selected = blocks.find(block => block.id === sourceId)
  const ranges = selected?.adv?.styleRanges
  const format = (n: number) => n.toLocaleString(L('en-US', 'fa-IR'), { useGrouping: false })
  const count = format(blocks.length)
  const apply = () => {
    onAction({ kind: 'style-ranges', ranges })
    setSourceId('')
    requestAnimationFrame(() => panel.current?.querySelector('summary')?.focus())
  }

  return <div data-batch-ranges="" ref={panel}>
    {mixed ? <details className="bld-width-limits" data-batch-ranges-mixed="">
      <summary>{L('Custom responsive ranges', 'بازه‌های واکنش‌گرای سفارشی')}</summary>
      <p role="status">{L('The selected blocks have different ranges. Choose a block to review its ranges before replacing the others.',
        'بازه‌های بلوک‌ها متفاوت‌اند. یک بلوک را انتخاب کنید تا پیش از جایگزینی، بازه‌هایش را ببینید.')}</p>
      <label className="bld-field">
        <span>{L('Copy ranges from', 'منبع بازه‌ها')}</span>
        <select className="select" data-batch-range-source="" value={sourceId} onChange={e => setSourceId(e.target.value)}>
          <option value="">{L('Choose a block', 'انتخاب بلوک')}</option>
          {blocks.map((block, index) => {
            const label = WIDGET_LABELS[block.type]
            const name = block.layerName || L(label.en, label.fa)
            const n = format(block.adv?.styleRanges?.length ?? 0)
            return <option value={block.id} key={block.id}>{format(index + 1)}. {name} · {L(`${n} ranges`, `${n} بازه`)}</option>
          })}
        </select>
      </label>
      {selected && <div className="bld-batch-range-review">
        {ranges?.length ? <ul>{ranges.map(range => <li key={range.min}>
          <bdi dir="ltr">{format(range.min)}–{format(range.max)} px</bdi>
          <span>{[
            range.fontSize && L(`Font ${format(range.fontSize)} px`, `قلم ${format(range.fontSize)} پیکسل`),
            range.width && L(`Width ${format(range.width)}%`, `عرض ${format(range.width)}٪`),
            range.minHeight && L(`Min height ${format(range.minHeight)} px`, `حداقل ارتفاع ${format(range.minHeight)} پیکسل`),
            range.order !== undefined && L(`Order ${format(range.order)}`, `ترتیب ${format(range.order)}`),
            range.align && L(range.align, { start: 'ابتدا', center: 'وسط', end: 'انتها' }[range.align]),
            range.padding && L('Padding', 'فاصلهٔ درونی'), range.margin && L('Margin', 'فاصلهٔ بیرونی'),
          ].filter(Boolean).join(L(', ', '، '))}</span>
        </li>)}</ul> : <p>{L('This block has no ranges. Applying it clears the ranges of all selected blocks.',
          'این بلوک بازه‌ای ندارد. با اعمال آن، بازه‌های همهٔ بلوک‌های انتخاب‌شده حذف می‌شوند.')}</p>}
        <button type="button" className="btn btn-primary btn-sm" data-batch-range-copy="" onClick={apply}>
          {ranges?.length ? L(`Replace ranges on ${count} blocks`, `جایگزینی بازه‌های ${count} بلوک`)
            : L(`Clear ranges on ${count} blocks`, `حذف بازه‌های ${count} بلوک`)}
        </button>
      </div>}
    </details> : <StyleRanges value={first} container={false} L={L} batchCount={count}
      change={ranges => onAction({ kind: 'style-ranges', ranges })} />}
  </div>
}
