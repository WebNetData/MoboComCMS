'use client'

import { useRef, useState } from 'react'
import type { BuilderWidget } from '@/modules/site/domain/builder'
import type { SharedField } from '@/modules/site/domain/builder-style'
import { inheritanceSummary, type BulkAction } from './bulk-operations'
import { useKit } from './kit-panel'
import { linkedStyleGroupLabels } from './linked-style-labels'
import './linked-styles.css'

type Props = {
  blocks: readonly BuilderWidget[]
  L: (en: string, fa: string) => string
  onAction: (action: BulkAction) => void
}

export default function SelectionInheritance({ blocks, L, onAction }: Props) {
  const kit = useKit()
  const [chosen, setChosen] = useState<SharedField[]>([])
  const summary = useRef<HTMLElement>(null)
  if (!blocks.some(block => block.adv?.linkedStyle)) return null

  const styles = kit?.styles ?? []
  const ready = kit && !kit.unavailable
  const options = ready ? inheritanceSummary(blocks, styles) : undefined
  const groups = options ? [...options.counts] : []
  const selected = new Set(chosen)
  const fields = groups.map(([field]) => field).filter(field => selected.has(field))
  const affected = new Set(fields.flatMap(field => [...(options?.affected.get(field) ?? [])]))
  const number = (count: number) => count.toLocaleString(L('en-US', 'fa-IR'))

  function apply() {
    if (!fields.length) return
    summary.current?.focus()
    setChosen([])
    onAction({ kind: 'inherit-style', fields, styles })
  }

  return <details className="bld-batch-inherit" data-batch-inherit>
    <summary ref={summary}>{L('Restore shared styles', 'بازگرداندن استایل‌های سراسری')}</summary>
    <div className="bld-batch-inherit-body">
      {!kit && <p role="status">{L('Loading the design kit…', 'در حال بارگیری کیت طراحی…')}</p>}
      {kit?.unavailable && <p role="status">{L('The design kit is unavailable.', 'کیت طراحی در دسترس نیست.')}</p>}
      {options && <div role="status">
        {options.missing > 0 && <p>{L(`Skipped due to unavailable styles · ${number(options.missing)}`,
          `${number(options.missing)} بلوک با استایل ناموجود تغییر نمی‌کند`)}</p>}
        {options.independent > 0 && <p>{L(`Unlinked blocks skipped · ${number(options.independent)}`,
          `${number(options.independent)} بلوک مستقل تغییر نمی‌کند`)}</p>}
        {!groups.length && <p>{L('No local overrides to restore.', 'تغییر محلی برای بازگرداندن وجود ندارد.')}</p>}
      </div>}
      {groups.length > 0 && <>
        <fieldset>
          <legend>{L('Style groups to restore', 'گروه‌های استایل برای بازگرداندن')}</legend>
          {groups.map(([field, count]) => <label key={field}>
            <input type="checkbox" data-inherit-group={field} checked={selected.has(field)}
              onChange={event => {
                const checked = event.currentTarget.checked
                setChosen(current => checked ? [...current, field] : current.filter(value => value !== field))
              }} />
            <span>{L(...linkedStyleGroupLabels[field])} · {L(`${number(count)} ${count === 1 ? 'block' : 'blocks'}`, `${number(count)} بلوک`)}</span>
          </label>)}
        </fieldset>
        <p role="status" data-inherit-total>{L(`${number(affected.size)} ${affected.size === 1 ? 'block' : 'blocks'} will change`,
          `${number(affected.size)} بلوک تغییر می‌کند`)}</p>
        <button type="button" className="btn btn-ghost btn-sm" data-inherit-apply disabled={!fields.length} onClick={apply}>
          {L('Restore selected style groups', 'بازگرداندن گروه‌های انتخاب‌شده')}
        </button>
      </>}
    </div>
  </details>
}
