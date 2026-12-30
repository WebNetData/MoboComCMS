'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import type { PageDestination } from '@/modules/site/domain/page-destinations'
import type { DetailOption } from '@/modules/site/domain/preview-samples'
import { useBuilderOptions } from '../builder/useBuilderOptions'
import styles from './homepage.module.css'

function sampleStatus(rows: DetailOption[] | null | undefined, query: string) {
  if (rows === undefined) return 'در حال دریافت نمونه‌ها…'
  if (!rows) return 'دریافت نمونه‌ها ممکن نشد.'
  if (!rows.length) return query ? 'نتیجه‌ای پیدا نشد.' : 'نمونهٔ عمومی در دسترس نیست.'
  return (rows.length === 40 ? '۴۰ نمونهٔ اول نمایش داده شده است. ' : '') +
    'پیوند، صفحهٔ منتشرشده را باز می‌کند. ممکن است قالب اختصاصی آن با پیش‌فرض متفاوت باشد.'
}

export default function PublicSamples({ target }: { target: PageDestination }) {
  const [input, setInput] = useState('')
  const [choice, setChoice] = useState('')
  const params = new URLSearchParams({ samples: target.id })
  if (input.trim()) params.set('q', input.trim())
  const { rows, retry } = useBuilderOptions<DetailOption>('/api/admin/homepage?' + params)
  const selected = rows?.find(row => row.key === choice) ?? rows?.[0]

  return <section className={styles.samples} aria-labelledby="hp-samples" data-public-samples="">
    <h3 id="hp-samples">مشاهدهٔ نمونهٔ عمومی</h3>
    <div className={styles.sampleFields}>
      {target.surface && <label className={styles.field}>جست‌وجو با عنوان یا نامک
        <input className="input" type="search" dir="auto" maxLength={80} value={input}
          onChange={event => { setInput(event.target.value); setChoice('') }} />
      </label>}
      <label className={styles.field}>نمونهٔ {target.name}
        <select className="select" value={selected?.key ?? ''} disabled={!rows?.length}
          onChange={event => setChoice(event.target.value)}>
          {!selected && <option value="">—</option>}
          {rows?.map(row => <option key={row.key} value={row.key}>{row.title}</option>)}
        </select>
      </label>
      {selected?.path && <Link className="btn btn-ghost" href={selected.path} prefetch={false}
        target="_blank" rel="noreferrer" data-public-example="">باز کردن نمونه در زبانهٔ جدید</Link>}
      {rows === null && <button type="button" className="btn btn-ghost" onClick={retry}>تلاش دوباره</button>}
    </div>
    <p role="status">{sampleStatus(rows, input.trim())}</p>
  </section>
}
