'use client'

import { useState } from 'react'
import { useBuilderOptions } from '../builder/useBuilderOptions'
import Link from '@/components/AppLink'
import { isBrowseSurface } from '@/modules/site/domain/builder-surfaces'
import { DESIGN_DESTINATIONS, isDestinationDefault, type PageDestination } from '@/modules/site/domain/page-destinations'
import type { ThemeTemplateMeta } from '@/modules/site/domain/theme-templates'
import styles from './homepage.module.css'

type Props = {
  target: PageDestination
  templates: ThemeTemplateMeta[]
  destinations: { id: string; enabled: boolean }[]
  busy: string
  revision: string
  copy: (sourceId: string, copyRevision: string) => void
}

type LayoutSummary = { sections: number; widgets: number; copyRevision: string }

function SourceSummary({ rows, busy, retry }: { rows: LayoutSummary[] | null | undefined; busy: string; retry: () => void }) {
  const summary = rows?.[0]
  return <div className={styles.actions} data-browse-summary="">
    <span role="status">{summary
      ? `${summary.sections.toLocaleString('fa-IR')} بخش و ${summary.widgets.toLocaleString('fa-IR')} بلوک ذخیره‌شده`
      : rows === undefined ? 'در حال بررسی طرح…' : 'طرح در دسترس نیست. یک طرح دیداری ذخیره‌شده انتخاب کنید یا فهرست را تازه کنید.'}</span>
    <button className="btn btn-ghost" type="button" disabled={rows === undefined || !!busy} onClick={retry}>بررسی دوباره</button>
  </div>
}

export default function BrowseCopy({ target, templates, destinations, busy, revision, copy }: Props) {
  const [sourceId, setSourceId] = useState('')
  const enabled = new Set(destinations.filter(item => item.enabled).map(item => item.id))
  const groups = DESIGN_DESTINATIONS.flatMap(source => {
    if (!isBrowseSurface(source.surface) || source.surface === target.surface || !enabled.has(source.id)) return []
    const designs = templates.filter(template => template.type === 'surface' && template.surface === source.surface
      && !template.solution && isDestinationDefault(template, source))
    return designs.length ? [{ source, designs }] : []
  })
  const selected = groups.some(group => group.designs.some(template => template.id === sourceId))
  const params = new URLSearchParams({ destination: target.id, browseSource: sourceId, revision })
  const { rows, retry } = useBuilderOptions<LayoutSummary>(
    selected ? '/api/admin/homepage?' + params : null)
  const summary = selected ? rows?.[0] : undefined

  return <details className={styles.browseCopy} data-browse-copy="">
    <summary>کپی چیدمان از یک فهرست دیگر</summary>
    {groups.length ? <form className={styles.sampleFields} onSubmit={event => {
      event.preventDefault()
      if (summary && !busy) copy(sourceId, summary.copyRevision)
    }}>
      <label className={styles.field}>طرح مبدأ
        <select className="select" data-browse-source="" value={selected ? sourceId : ''} disabled={!!busy}
          onChange={event => setSourceId(event.target.value)} aria-describedby="hp-copy-notice" required>
          <option value="">یک طرح انتخاب کنید</option>
          {groups.map(({ source, designs }) => <optgroup key={source.id} label={source.name}>
            {designs.map(template => <option key={template.id} value={template.id}>
              {template.name} · {template.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}
            </option>)}
          </optgroup>)}
        </select>
      </label>
      <div className={styles.sampleActions}>
        {selected && <Link className="btn btn-ghost" data-browse-preview="" target="_blank" rel="noreferrer"
          href={`/builder-preview/${sourceId}?savedOnly=1`}>پیش‌نمایش مبدأ</Link>}
        <button className="btn btn-primary" type="submit" data-browse-copy-submit="" disabled={!summary || !!busy}>
          {busy === 'browse-copy' ? 'در حال ساخت…' : 'ساخت پیش‌نویس از روی طرح'}
        </button>
      </div>
      {selected && <SourceSummary rows={rows} busy={busy} retry={retry} />}
      <p id="hp-copy-notice">چیدمان ذخیره‌شده به پیش‌نویس «{target.name}» منتقل می‌شود. طرح مبدأ تغییر نمی‌کند. محتوا و فیلترها از مقصد می‌آیند و منابع مشترک همچنان پیوند دارند. کد صفحه، تنظیمات سربرگ و پابرگ و شرط‌های انتشار کپی نمی‌شوند.</p>
    </form> : <p>در فهرست‌های فعالِ در دسترس شما هنوز طرح عمومی دیگری برای کپی وجود ندارد.</p>}
  </details>
}
