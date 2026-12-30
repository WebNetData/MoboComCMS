'use client'

import { useRef, useState } from 'react'
import { WIDGET_LABELS, type BuilderWidget } from '@/modules/site/domain/builder'
import type { WidthVisibility as Rule } from '@/modules/site/domain/builder-style-ranges'
import type { BulkAction } from './bulk-operations'
import WidthVisibility from './WidthVisibility'

type L = (en: string, fa: string) => string
type Props = { blocks: BuilderWidget[]; onAction: (action: BulkAction) => void; L: L }
type Source = { id: string; signature: string; selection: string }

function modeLabel(L: L, mode: Rule['mode']) {
  return mode === 'hide' ? L('Hide within ranges', 'پنهان در بازه‌ها')
    : L('Show only within ranges', 'نمایش فقط در بازه‌ها')
}

const signatureOf = (block?: BuilderWidget) => JSON.stringify(block?.adv?.widthVisibility ?? null)

export default function SelectionVisibility({ blocks, onAction, L }: Props) {
  const [source, setSource] = useState<Source>()
  const panel = useRef<HTMLDivElement>(null)
  const first = blocks[0]?.adv?.widthVisibility
  const signature = signatureOf(blocks[0])
  const mixed = blocks.some(block => signatureOf(block) !== signature)
  const selection = JSON.stringify(blocks.map(block => block.id).sort())
  const candidate = blocks.find(block => block.id === source?.id)
  const selected = mixed && source && source.selection === selection && source.signature === signatureOf(candidate)
    ? candidate : undefined
  if (source && !selected) setSource(undefined)
  const rule = selected?.adv?.widthVisibility
  const format = (n: number) => n.toLocaleString(L('en-US', 'fa-IR'), { useGrouping: false })
  const count = format(blocks.length)

  function choose(id: string) {
    const item = blocks.find(block => block.id === id)
    setSource(item ? { id, signature: signatureOf(item), selection } : undefined)
  }

  function apply() {
    if (!selected) return
    onAction({ kind: 'width-visibility', value: rule })
    setSource(undefined)
    requestAnimationFrame(() => panel.current?.querySelector('summary')?.focus())
  }

  return <div data-batch-visibility="" ref={panel}>
    {mixed ? <details className="bld-width-limits" data-batch-visibility-mixed="">
      <summary>{L('Visibility by width', 'نمایش بر اساس عرض')}</summary>
      <p role="status">{L(
        'Selected blocks have different width rules. Choose a source and review its rule before applying it.',
        'قواعد عرض بلوک‌های انتخاب‌شده متفاوت‌اند. یک بلوک را به‌عنوان منبع انتخاب و پیش از اعمال، قاعدهٔ آن را بررسی کنید.',
      )}</p>
      <label className="bld-field">
        <span>{L('Copy width rule from', 'منبع قاعدهٔ عرض')}</span>
        <select className="select" data-batch-visibility-source="" value={selected?.id ?? ''}
          onChange={event => choose(event.currentTarget.value)}>
          <option value="">{L('Choose a block', 'انتخاب بلوک')}</option>
          {blocks.map((block, index) => {
            const label = WIDGET_LABELS[block.type]
            const name = block.layerName || L(label.en, label.fa)
            const current = block.adv?.widthVisibility
            const status = current ? modeLabel(L, current.mode) : L('No width rule', 'بدون قاعدهٔ عرض')
            return <option value={block.id} key={block.id}>{format(index + 1)}. {name} · {status}</option>
          })}
        </select>
      </label>
      {selected && <div className="bld-batch-range-review" data-batch-visibility-review="">
        {rule ? <>
          <p>{modeLabel(L, rule.mode)}</p>
          <ul>{rule.ranges.map(({ min, max }) => <li key={min}>
            <bdi dir="ltr">{min === max ? format(min) : format(min) + '–' + format(max)} px</bdi>
          </li>)}</ul>
        </> : <p>{L(
          'This block has no width rule. Applying it clears the width rules of all selected blocks.',
          'این بلوک قاعدهٔ عرض ندارد. با اعمال آن، قاعدهٔ عرض همهٔ بلوک‌های انتخاب‌شده پاک می‌شود.',
        )}</p>}
        <button type="button" className="btn btn-primary btn-sm" data-batch-visibility-copy="" onClick={apply}>
          {rule ? L(`Apply width rule to ${count} blocks`, `اعمال قاعدهٔ عرض به ${count} بلوک`)
            : L(`Clear width rules on ${count} blocks`, `پاک کردن قاعدهٔ عرض ${count} بلوک`)}
        </button>
      </div>}
    </details> : <WidthVisibility value={first} batchCount={count} L={L}
      onChange={value => onAction({ kind: 'width-visibility', value })} />}
  </div>
}
