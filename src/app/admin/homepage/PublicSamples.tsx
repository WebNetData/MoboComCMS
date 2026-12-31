'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import type { PageDestination } from '@/modules/site/domain/page-destinations'
import type { DetailOption } from '@/modules/site/domain/preview-samples'
import { useBuilderOptions } from '../builder/useBuilderOptions'
import ItemDesignsPanel from './ItemDesignsPanel'
import styles from './homepage.module.css'

function sampleStatus(rows: DetailOption[] | null | undefined, query: string) {
  if (rows === undefined) return 'در حال دریافت نمونه‌ها…'
  if (!rows) return 'دریافت نمونه‌ها ممکن نشد.'
  if (!rows.length) return query ? 'نتیجه‌ای پیدا نشد.' : 'نمونهٔ عمومی در دسترس نیست.'
  return (rows.length === 40 ? '۴۰ نمونهٔ اول نمایش داده شده است. ' : '') +
    'پیش‌نویس اختصاصی فقط برای مورد انتخاب‌شده است. ساخت آن طرح پیش‌فرض را تغییر نمی‌دهد.'
}

export default function PublicSamples({ target, busy, create, revision }: {
  target: PageDestination; busy: string; create: (key: string, copyRevision?: string) => void; revision: string
}) {
  const [input, setInput] = useState('')
  const [choice, setChoice] = useState('')
  const params = new URLSearchParams({ samples: target.id })
  if (input.trim()) params.set('q', input.trim())
  const { rows, retry } = useBuilderOptions<DetailOption>('/api/admin/homepage?' + params)
  const selected = rows?.find(row => row.key === choice) ?? rows?.[0]

  return <section className={styles.samples} aria-labelledby="hp-samples" data-public-samples="">
    <h3 id="hp-samples">طراحی برای یک مورد مشخص</h3>
    <div className={styles.sampleFields}>
      <label className={styles.field}>جست‌وجو با عنوان یا نامک
        <input className="input" type="search" dir="auto" maxLength={80} value={input}
          onChange={event => { setInput(event.target.value); setChoice('') }} />
      </label>
      <label className={styles.field}>نمونهٔ {target.name}
        <select className="select" value={selected?.key ?? ''} disabled={!rows?.length}
          onChange={event => setChoice(event.target.value)}>
          {!selected && <option value="">—</option>}
          {rows?.map(row => <option key={row.key} value={row.key}>{row.title}</option>)}
        </select>
      </label>
      {selected?.path && <div className={styles.sampleActions}>
        <Link className="btn btn-ghost" href={selected.path} prefetch={false}
          target="_blank" rel="noreferrer" data-public-example="">مشاهده در زبانهٔ جدید</Link>
        <button type="button" className="btn btn-primary" data-entry-draft="" disabled={!!busy}
          aria-describedby="hp-sample-status" onClick={() => create(selected.key)}>
          {busy === 'entry-draft' ? 'در حال ساخت…' : 'ساخت پیش‌نویس اختصاصی'}
        </button>
      </div>}
      {rows === null && <button type="button" className="btn btn-ghost" onClick={retry}>تلاش دوباره</button>}
    </div>
    <p role="status" id="hp-sample-status">{sampleStatus(rows, input.trim())}</p>
    {selected?.path && <ItemDesignsPanel key={selected.key} destination={target.id} sample={selected}
      revision={revision} busy={busy} create={create} />}
  </section>
}
