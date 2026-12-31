'use client'

import { useId, useState } from 'react'
import Link from '@/components/AppLink'
import type { ItemDesign, ItemDesigns } from '@/modules/site/domain/entry-probe'
import type { DetailOption } from '@/modules/site/domain/preview-samples'
import { useBuilderOptions } from '../builder/useBuilderOptions'
import styles from './homepage.module.css'

const origin = {
  rule: 'طبق شرط نمایش', default: 'نمایش اصلی سایت', hidden: 'پنهان',
  manual: 'انتخاب دستی', direct: 'طراحی مستقیم روی صفحه',
}

function DesignRow({ design, example }: { design: ItemDesign; example?: string }) {
  const active = !!example
  const href = '/admin/builder/' + design.id + (example ? '?' + new URLSearchParams({ sample: example }) : '')
  return <li className={styles.designRow} data-item-template={design.id}>
    <div>
      <small>{active ? 'قالب فعال' : design.status === 'draft' ? 'پیش‌نویس اختصاصی' : 'منتشرشده، غیرفعال برای این مورد'}</small>
      <strong dir="auto">{design.name}</strong>
    </div>
    <Link className="btn btn-ghost" href={href} target="_blank" rel="noreferrer"
      aria-label={(active ? 'ویرایش قالب فعال ' : 'ویرایش ') + design.name + ' در زبانهٔ جدید'}>
      {active ? 'ویرایش قالب فعال' : 'ویرایش'}
    </Link>
  </li>
}

type PanelProps = {
  destination: string
  sample: DetailOption
  busy: string
  create: (key: string, copyRevision?: string) => void
}

function Results({ destination, sample, busy, create }: PanelProps) {
  const params = new URLSearchParams({ samples: destination, designsFor: sample.key })
  const { rows, retry } = useBuilderOptions<ItemDesigns>('/api/admin/homepage?' + params)
  const result = rows?.[0]
  return <div className={styles.itemResult} data-item-designs="" aria-busy={rows === undefined}>
    <div className={styles.actions}>
      <p role="status" data-item-source={result?.source}>
        {result ? <>طرح فعلی برای <bdi>{sample.title}</bdi> · {origin[result.source]}</>
          : rows === undefined ? 'در حال بررسی طرح‌ها…' : 'طرح‌ها در دسترس نیستند. نمونه را دوباره بررسی کنید.'}
      </p>
      <button type="button" className="btn btn-ghost" onClick={retry} disabled={rows === undefined}>بررسی دوباره</button>
    </div>
    {result && <>
      {(result.active || result.specific.length > 0) && <ul>
        {result.active && <DesignRow example={sample.key} design={result.active} />}
        {result.specific.map(design => <DesignRow key={design.id} design={design} />)}
      </ul>}
      {!result.active && !result.specific.length && <p>قالب جداگانه‌ای برای ویرایش در این فهرست وجود ندارد.</p>}
      {result.active && <div className={styles.actions}>
        <p>ویرایش قالب فعال ممکن است روی صفحه‌های دیگر هم اثر بگذارد.</p>
        {result.copyRevision && <button type="button" className="btn btn-ghost" data-copy-active="" disabled={!!busy}
          onClick={() => create(sample.key, result.copyRevision)}>
          {busy === 'entry-copy' ? 'در حال ساخت نسخه…' : 'ساخت نسخهٔ اختصاصی از قالب فعال'}
        </button>}
      </div>}
    </>}
  </div>
}

export default function ItemDesignsPanel({ revision, ...props }: PanelProps & { revision: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return <div className={styles.itemPanel}>
    <button type="button" className="btn btn-ghost" aria-expanded={open} aria-controls={id}
      data-item-design-toggle="" onClick={() => setOpen(value => !value)}>
      {open ? 'بستن فهرست طرح‌ها' : 'طرح فعال و نسخه‌های اختصاصی'}
    </button>
    <div id={id} hidden={!open}>
      {open && <Results key={revision} {...props} />}
    </div>
  </div>
}
