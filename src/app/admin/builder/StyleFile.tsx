'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { kitCss, validateKit, type BuilderKit } from '@/modules/site/domain/builder-kit'
import type { LinkedStyle } from '@/modules/site/domain/builder-linked-styles'
import { advancedCss, styleClass, type AdvancedStyle } from '@/modules/site/domain/builder-style'
import {
  parseStyleFile, STYLE_FILE_MAX_BYTES, styleFileProblem, styleListVersion, type StyleFile as FileData,
} from '@/modules/site/domain/builder-style-file'
import { acceptKit, loadKit } from './kit-panel'
import './style-file.css'

type L = (en: string, fa: string) => string
type Props = { kit: BuilderKit; source?: LinkedStyle; L: L }
type Review = { name: string; file: FileData; names: string[]; base: string }
const endpoint = '/api/admin/builder/kit'

function download(file: FileData) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'mobocom-style.json'
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

function problemLabel(problem: ReturnType<typeof styleFileProblem>, L: L) {
  if (problem === 'capacity') return L('The style library has too little space for this chain.', 'ظرفیت کتابخانه برای افزودن این زنجیره کافی نیست.')
  if (problem === 'name') return L('Give every style a valid name.', 'برای هر استایل یک نام معتبر وارد کنید.')
  if (problem === 'duplicate') return L('Each new name must be unique in the file and the library.', 'هر نام تازه باید در فایل و کتابخانه یکتا باشد.')
  return ''
}

function StyleSample({ file, kit, L }: { file: FileData; kit: BuilderKit; L: L }) {
  const id = 'style-file-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const scope = styleClass(id)
  const values = file.chain.reduce<AdvancedStyle>((current, row) => ({ ...current, ...row.values }), {})
  const preview = kitCss(kit).replaceAll(':is(.br-doc, .br-page)', '.' + scope) + '\n' + advancedCss(id, values)
  return <div className="bld-style-file-preview" data-style-file-preview="">
    <style>{preview}</style>
    <span className="muted">{L('Preview with this site’s palette', 'پیش‌نمایش با رنگ‌های این سایت')}</span>
    <div className={scope + ' bld-style-file-sample'}><span className="br-h">{L('Sample text', 'متن نمونه')}</span></div>
  </div>
}

function ReviewChain({ review, kit, busy, onName, L }: {
  review: Review; kit: BuilderKit; busy: boolean; onName: (index: number, name: string) => void; L: L
}) {
  return <>
    <bdi className="muted">{review.name}</bdi>
    <p>{L('This file creates new shared styles. Each style after the first inherits from the previous one.',
      'این فایل استایل‌های سراسری تازه می‌سازد. هر استایل بعد از مورد اول از استایل قبلی ارث می‌برد.')}</p>
    <ol className="bld-style-file-chain">
      {review.file.chain.map((row, index) => <li className="bld-style-file-item" key={index}>
        <p>{L('In file', 'در فایل')} · <bdi>{row.name}</bdi></p>
        <label className="bld-field">
          <span>{L('Name in this library', 'نام در این کتابخانه')}</span>
          <input className="input" dir="auto" maxLength={60} disabled={busy}
            value={review.names[index]} data-style-file-name={index}
            onChange={event => onName(index, event.currentTarget.value)} />
        </label>
        {index > 0 && <p className="muted">{L('Inherits from', 'ارث‌بری از')} · <bdi>{review.names[index - 1]}</bdi></p>}
      </li>)}
    </ol>
    <StyleSample file={review.file} kit={kit} L={L} />
  </>
}

export default function StyleFile({ kit, source, L }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const choose = useRef<HTMLButtonElement>(null)
  const generation = useRef(0)
  const request = useRef(false)
  const [review, setReview] = useState<Review>()
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const styles = kit.styles ?? []
  const version = styleListVersion(styles)
  const custom = source?.id.startsWith('ls_') && !source.archived ? source : undefined
  const candidate = review && {
    ...review.file, chain: review.file.chain.map((row, index) => ({ ...row, name: review.names[index].trim() })),
  }
  const stale = !!review && (review.base !== version || retry)
  const problem = candidate ? problemLabel(styleFileProblem(candidate, styles), L) : ''

  useEffect(() => () => { generation.current++ }, [])

  async function read(file: File) {
    if (request.current) return
    const reading = ++generation.current
    setReview(undefined)
    setRetry(false)
    setError('')
    setMessage('')
    if (file.size > STYLE_FILE_MAX_BYTES) {
      setError(L('The style file exceeds the 64 KB limit.', 'حجم فایل استایل بیشتر از ۶۴ کیلوبایت است.'))
      return
    }
    try {
      const parsed = parseStyleFile(await file.text())
      if (reading !== generation.current) return
      if (!parsed) {
        setError(L('This file is not a supported MoboCom shared style.', 'این فایل استایل سراسری معتبر موبوکام نیست.'))
        return
      }
      setReview({ name: file.name, file: parsed, names: parsed.chain.map(row => row.name), base: version })
    } catch {
      if (reading === generation.current) setError(L('Could not read the style file.', 'فایل استایل خوانده نشد.'))
    }
  }

  async function run(action: () => Promise<void>, failure: string) {
    if (request.current) return
    request.current = true
    setBusy(true)
    setError('')
    setMessage('')
    try { await action() }
    catch { setError(failure) }
    finally {
      request.current = false
      setBusy(false)
    }
  }

  function exportStyle() {
    if (!custom) return
    return run(async () => {
      const response = await fetch(endpoint + '?' + new URLSearchParams({ styleFile: custom.id }), { cache: 'no-store' })
      if (response.status === 404) {
        setError(L('Export needs an active custom style and active custom parents. Restore archived parents before exporting.',
          'برای برون‌بری، استایل و والدهای آن باید سفارشی و فعال باشند. ابتدا والدهای بایگانی‌شده را بازگردانید.'))
        return
      }
      if (!response.ok) throw new Error('Style export failed')
      const result = await response.json()
      const file = parseStyleFile(JSON.stringify(result?.file ?? null))
      if (!file) throw new Error('Invalid export')
      download(file)
      setMessage(L('Style download started.', 'دریافت فایل استایل آغاز شد.'))
    }, L('Could not export this style.', 'برون‌بری استایل انجام نشد.'))
  }

  function clear() {
    generation.current++
    setReview(undefined)
    setRetry(false)
    setError('')
    setMessage('')
    requestAnimationFrame(() => choose.current?.focus())
  }

  function apply() {
    if (!candidate || stale || problem) return
    return run(async () => {
      const response = await fetch(endpoint, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'import-style', file: candidate, expectedStyles: version }),
      })
      if (response.status === 409) {
        setRetry(true)
        const latest = await loadKit(true)
        if (latest.unavailable) throw new Error('Kit reload failed')
        window.dispatchEvent(new Event('mc-builder-kit'))
        return
      }
      if (!response.ok) throw new Error('Style import failed')
      const result = await response.json()
      if (!Array.isArray(result.kit?.colors)) throw new Error('Invalid kit')
      acceptKit(validateKit(result.kit))
      clear()
      setMessage(L('Styles created. Choose one from the list to use it here.',
        'استایل‌ها ساخته شدند. برای استفاده در این عنصر، یکی را از فهرست انتخاب کنید.'))
    }, L('Could not import these styles.', 'درون‌ریزی استایل‌ها انجام نشد.'))
  }

  async function recheck() {
    if (!review) return
    const snapshot = review
    await run(async () => {
      const latest = await loadKit(true)
      if (latest.unavailable) throw new Error('Kit reload failed')
      window.dispatchEvent(new Event('mc-builder-kit'))
      if (!latest.canManage) return
      setReview(current => current === snapshot ? { ...current, base: styleListVersion(latest.styles ?? []) } : current)
      setRetry(false)
    }, L('Could not refresh the style library. Try again.', 'کتابخانهٔ استایل تازه نشد. دوباره تلاش کنید.'))
  }

  return <details className="bld-style-file" data-style-file="">
    <summary>{L('Shared style files', 'فایل‌های استایل سراسری')}</summary>
    <div className="bld-style-file-body">
      <p id={id}>{L('Import or export a style with its parent chain. Kit colour links use this site’s palette.',
        'استایل را همراه با زنجیرهٔ والدهایش درون‌بری یا برون‌بری کنید. پیوندهای رنگ کیت از رنگ‌های این سایت استفاده می‌کنند.')}</p>
      <div className="bld-style-file-actions">
        <button type="button" className="btn btn-ghost btn-sm" data-style-file-export=""
          disabled={!custom || busy} onClick={() => void exportStyle()}>{L('Download selected style', 'دانلود استایل انتخاب‌شده')}</button>
        <button type="button" ref={choose} className="btn btn-ghost btn-sm" data-style-file-choose=""
          disabled={busy} aria-describedby={id} onClick={() => input.current?.click()}>{L('Choose style file', 'انتخاب فایل استایل')}</button>
        <input type="file" hidden ref={input} accept=".json,application/json" disabled={busy} data-style-file-input=""
          onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void read(file)
          }} />
      </div>
      {review && <fieldset className="bld-style-file-review" data-style-file-review="">
        <legend>{L('Review new styles', 'بازبینی استایل‌های تازه')}</legend>
        <ReviewChain review={review} kit={kit} busy={busy} L={L} onName={(index, value) => {
          setReview(current => current && { ...current, names: current.names.map((name, i) => i === index ? value : name) })
        }} />
        {stale && <p role="status">{L('The library changed. Refresh it and review the names again.',
          'کتابخانه تغییر کرده است. آن را تازه و نام‌ها را دوباره بررسی کنید.')}</p>}
        {problem && <p role="status" className="bld-style-file-error">{problem}</p>}
        <div className="bld-style-file-actions">
          {stale && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} data-style-file-recheck=""
            onClick={() => void recheck()}>{L('Refresh for review', 'تازه‌سازی برای بازبینی')}</button>}
          <button type="button" className="btn btn-primary btn-sm" disabled={busy || stale || !!problem}
            data-style-file-apply="" onClick={() => void apply()}>{L('Create these styles', 'ساخت این استایل‌ها')}</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} data-style-file-clear=""
            onClick={clear}>{L('Clear file', 'پاک کردن فایل')}</button>
        </div>
      </fieldset>}
      {message && <p role="status" data-style-file-status="">{message}</p>}
      {error && <p role="alert" className="bld-style-file-error" data-style-file-error="">{error}</p>}
    </div>
  </details>
}
