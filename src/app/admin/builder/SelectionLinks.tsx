'use client'

import { useRef, useState } from 'react'
import type { BuilderWidget } from '@/modules/site/domain/builder'
import { STARTER_STYLES } from '@/modules/site/domain/builder-linked-styles'
import { styleLinkSummary, type BulkAction } from './bulk-operations'
import { useKit } from './kit-panel'
import { linkedStyleDisplayName } from './linked-style-labels'
import './linked-styles.css'

type Props = {
  blocks: readonly BuilderWidget[]
  L: (en: string, fa: string) => string
  onAction: (action: BulkAction) => void
}

export default function SelectionLinks({ blocks, L, onAction }: Props) {
  const kit = useKit()
  const [target, setTarget] = useState('')
  const summary = useRef<HTMLElement>(null)
  const styles = kit?.styles ?? []
  const ready = !!kit && !kit.unavailable
  const choices = [...STARTER_STYLES, ...styles.filter(style => !style.archived)]
  const selected = choices.some(style => style.id === target) ? target : ''
  const counts = ready ? styleLinkSummary(blocks, styles, selected) : undefined
  const number = (count: number) => count.toLocaleString(L('en-US', 'fa-IR'))
  const apply = (action: BulkAction) => {
    summary.current?.focus()
    onAction(action)
  }

  return <details className="bld-batch-inherit bld-batch-links" data-batch-links>
    <summary ref={summary}>{L('Link or detach shared styles', 'اتصال یا جداسازی استایل‌های سراسری')}</summary>
    <div className="bld-batch-inherit-body">
      <p>{L('Local values take priority. Matching values follow future changes to the new style. Detaching keeps the current appearance.',
        'مقدارهای محلی اولویت دارند. مقدارهای یکسان از تغییرات بعدی استایل جدید پیروی می‌کنند. با قطع اتصال، ظاهر فعلی حفظ می‌شود.')}</p>
      <label className="bld-field">
        <span>{L('Shared style', 'استایل سراسری')}</span>
        <select className="select" data-batch-link-target value={selected} disabled={!ready}
          onChange={event => setTarget(event.currentTarget.value)}>
          <option value="">{L('Select a shared style', 'انتخاب استایل سراسری')}</option>
          {choices.map(style => <option key={style.id} value={style.id}>{linkedStyleDisplayName(style, L)}</option>)}
        </select>
      </label>
      <div role="status">
        {!kit && <p>{L('Loading the design kit…', 'در حال بارگیری کیت طراحی…')}</p>}
        {kit?.unavailable && <p>{L('The design kit is unavailable.', 'کیت طراحی در دسترس نیست.')}</p>}
        {counts && <>
          {selected && <p>{L(`Blocks to link · ${number(counts.link)}`, `بلوک‌ها برای اتصال · ${number(counts.link)}`)}</p>}
          <p>{L(`Blocks to detach · ${number(counts.detach)}`, `بلوک‌ها برای جداسازی · ${number(counts.detach)}`)}</p>
          {counts.missing > 0 && <p>{L(`Blocks with unavailable styles skipped · ${number(counts.missing)}`,
            `${number(counts.missing)} بلوک با استایل ناموجود تغییر نمی‌کند`)}</p>}
        </>}
      </div>
      <div className="bld-linked-actions">
        <button type="button" className="btn btn-ghost btn-sm" data-batch-link-apply disabled={!selected || !counts?.link}
          onClick={() => apply({ kind: 'link-style', target: selected, styles })}>
          {L('Apply shared style', 'اعمال استایل سراسری')}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" data-batch-link-detach disabled={!counts?.detach}
          onClick={() => apply({ kind: 'detach-style', styles })}>
          {L('Detach and keep appearance', 'قطع اتصال و حفظ ظاهر')}
        </button>
      </div>
    </div>
  </details>
}
