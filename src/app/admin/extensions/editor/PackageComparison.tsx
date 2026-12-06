import { useEffect, useId, useMemo, useRef } from 'react'
import { comparePackageText } from '@/modules/packages/domain/editor-diff'

export type PackageComparisonData = { path: string; previous: string | null; current: string | null }

export default function PackageComparison({ comparison, draft, label, onClose }: {
  comparison: PackageComparisonData
  draft?: boolean
  label: (english: string, persian: string) => string
  onClose: () => void
}) {
  const heading = useId()
  const section = useRef<HTMLElement>(null)
  useEffect(() => { section.current?.focus() }, [])
  const { path, previous, current } = comparison
  const { before, after } = useMemo(() => comparePackageText(previous, current), [previous, current])
  const versions = [
    { key: 'before', text: previous, ...before, title: draft ? label('Saved version', 'نسخهٔ ذخیره‌شده') : label('Before this change', 'پیش از این تغییر') },
    { key: 'after', text: current, ...after, title: draft ? label('Unsaved version', 'تغییرات ذخیره‌نشده') : label('Current version', 'نسخهٔ فعلی') },
  ]
  return <section ref={section} tabIndex={-1} className="pe-comparison" aria-labelledby={heading}>
    <header>
      <div><h2 id={heading}>{label('Compare file versions', 'مقایسهٔ نسخه‌های فایل')}</h2><bdi dir="ltr">{path}</bdi></div>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>{label('Close comparison', 'بستن مقایسه')}</button>
    </header>
    {previous === current && <p role="status">{label('Both versions are identical.', 'دو نسخه یکسان‌اند.')}</p>}
    <div className="pe-comparison-columns">
      {versions.map(({ key, text, title, lines, excerpt }) => {
        let offset = 0
        const changes = lines.filter(line => line.changed).length
        return <div key={key} className="pe-comparison-version">
          <h3>{title}</h3>
          {text === null ? <p>{label('The file is absent in this version.', 'فایل در این نسخه وجود ندارد.')}</p>
            : <>
              {!text && <p>{label('This file is empty.', 'فایل خالی است.')}</p>}
              <pre role="region" tabIndex={0} aria-label={title} dir="ltr"><code>{lines.map(line => {
                const position = offset
                offset += line.text.length
                return line.changed ? <mark key={position} className="pe-diff-change" data-version={key}>{line.text}</mark> : line.text
              })}</code></pre>
              {changes > 0 && <p>{key === 'before'
                ? label(`${changes.toLocaleString('en-US')} removed or edited`, `${changes.toLocaleString('fa-IR')} سطر حذف‌شده یا تغییرکرده`)
                : label(`${changes.toLocaleString('en-US')} added or edited`, `${changes.toLocaleString('fa-IR')} سطر افزوده‌شده یا تغییرکرده`)}</p>}
            </>}
          {excerpt && <p>{label('Showing an excerpt near the first difference.', 'بخشی از متن نزدیک نخستین تفاوت نمایش داده می‌شود.')}</p>}
        </div>
      })}
    </div>
  </section>
}
