'use client'

import { useState } from 'react'
import type { ArchiveTrial } from '@/modules/packages/domain/archive-trial'

const policy = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"

export default function ArchiveTrialPanel({ trial, label }: {
  trial: ArchiveTrial
  label: (english: string, persian: string) => string
}) {
  const [index, setIndex] = useState(0)
  const [mobile, setMobile] = useState(false)
  const target = trial.targets[index]
  const direction = trial.locale === 'fa' ? 'rtl' : 'ltr'
  const title = label('Package sandbox preview', 'پیش‌نمایش آزمایشی بسته')
  // CSS is in a raw-text element. Escape markup delimiters before embedding it.
  const css = trial.css.replaceAll('<', '\\3c ')
  const document = `<!doctype html><html lang="${trial.locale}" dir="${direction}"><head>
    <meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}</title><style>body{font:16px/1.6 system-ui,sans-serif;color:#18212a;background:#fff}${css}</style>
    </head><body>${trial.html[target.path]}</body></html>`

  return <details className="pm-trial">
    <summary>{title}</summary>
    <p className="muted">{label('Pages and slots use sample settings. Links and media are disabled in this preview.', 'صفحه‌ها و محل‌های نمایش با تنظیمات نمونه باز می‌شوند. پیوندها و رسانه در این پیش‌نمایش غیرفعال‌اند.')}</p>
    <div className="pm-trial-controls">
      <label>
        <span>{label('Preview content', 'محتوای پیش‌نمایش')}</span>
        <select className="input" value={index} onChange={event => setIndex(Number(event.target.value))}>
          {trial.targets.map((item, position) => <option key={`${item.kind}:${item.id}`} value={position}>
            {item.kind === 'page' ? label('Page', 'صفحه') : label('Slot', 'محل نمایش')} · {item.label}
          </option>)}
        </select>
      </label>
      <button type="button" className="btn btn-ghost btn-sm" aria-pressed={!mobile} onClick={() => setMobile(false)}>{label('Desktop', 'دسکتاپ')}</button>
      <button type="button" className="btn btn-ghost btn-sm" aria-pressed={mobile} onClick={() => setMobile(true)}>{label('Mobile', 'موبایل')}</button>
    </div>
    <div className="pm-trial-viewport" role="region" aria-label={title} tabIndex={0}>
      <iframe title={title} srcDoc={document} width={mobile ? 390 : 960} height={360} sandbox="" referrerPolicy="no-referrer" loading="lazy" />
    </div>
  </details>
}
