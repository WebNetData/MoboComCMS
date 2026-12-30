'use client'

import { useEffect, useRef, useState } from 'react'
import { WIDGET_LABELS, type BuilderDoc, type WidgetType } from '@/modules/site/domain/builder'
import { MAX_DESIGN_BYTES, type DesignFragment as Design } from '@/modules/site/domain/builder-design-file'
import type { TransferKind, TransferSelection } from '@/modules/site/domain/builder-transfer'
import './design-file.css'

type L = (en: string, fa: string) => string
type Props = {
  enabled: boolean
  canExport: boolean
  selected?: TransferSelection
  group?: TransferSelection
  L: L
  exportFile: (selection: TransferSelection) => Promise<void>
  readFile: (text: string) => Promise<Design>
  insert: (file: Design, append: boolean) => boolean
}

type Upload =
  | { state: 'empty' }
  | { state: 'reading'; filename: string }
  | { state: 'ready'; filename: string; design: Design }
  | { state: 'error'; message: string }

const all: TransferSelection = { kind: 'design', id: '' }
const kindLabels: Record<TransferKind, [string, string]> = {
  design: ['All sections', 'همهٔ بخش‌ها'],
  section: ['Section', 'بخش'],
  column: ['Column', 'ستون'],
  group: ['Group', 'گروه'],
  widget: ['Block', 'بلوک'],
}
const countLabels = {
  sections: ['Sections', 'بخش‌ها'],
  columns: ['Columns', 'ستون‌ها'],
  groups: ['Groups', 'گروه‌ها'],
  widgets: ['Blocks', 'بلوک‌ها'],
} as const

function formatNumber(value: number, L: L) {
  return value.toLocaleString(L('en-US', 'fa-IR'))
}

function summarize(fragment: BuilderDoc) {
  const counts = { sections: fragment.sections.length, columns: 0, groups: 0, widgets: 0 }
  const types = new Map<WidgetType, number>()
  for (const section of fragment.sections) {
    for (const column of section.columns) {
      counts.columns++
      counts.groups += column.containers?.length ?? 0
      counts.widgets += column.widgets.length
      for (const block of column.widgets) types.set(block.type, (types.get(block.type) ?? 0) + 1)
    }
  }
  return { counts, types: Array.from(types).sort((a, b) => b[1] - a[1]) }
}

function DesignReview({ design, L }: { design: Design; L: L }) {
  const { counts, types } = summarize(design.fragment)
  return <div className="bld-design-file-review" data-design-file-review={design.kind}>
    <p><strong>{L(...kindLabels[design.kind])}</strong></p>
    <dl className="bld-design-file-counts">
      {(Object.keys(counts) as (keyof typeof counts)[]).map(key => <div key={key}>
        <dt>{L(countLabels[key][0], countLabels[key][1])}</dt><dd data-design-file-count={key}>{formatNumber(counts[key], L)}</dd>
      </div>)}
    </dl>
    {types.length > 0 && <ul className="bld-design-file-types" role="list" aria-label={L('Block types', 'نوع بلوک‌ها')}>
      {types.map(([type, count]) => <li key={type} data-design-file-type={type}>
        <span>{L(WIDGET_LABELS[type].en, WIDGET_LABELS[type].fa)}</span>
        <bdi>{formatNumber(count, L)}</bdi>
      </li>)}
    </ul>}
    {design.components && <div data-design-file-packages="">
      <strong>{L('Connected packages', 'بسته‌های متصل')}</strong>
      <ul className="bld-design-file-types" role="list">
        {[...new Set(design.components.map(item => item.package))].map(id =>
          <li key={id}><bdi dir="ltr">{id}</bdi></li>)}
      </ul>
      <p className="muted">{L('These blocks use the installed packages and their defaults.',
        'این بلوک‌ها از نسخه و مقادیر پیش‌فرض بسته‌های نصب‌شده در این سایت استفاده می‌کنند.')}</p>
    </div>}
    <p className="muted">{L(
      'Links and images may still use addresses from the source site. Colours from the global kit use this site’s palette.',
      'پیوندها و تصاویر ممکن است همچنان از نشانی‌های سایت مبدأ استفاده کنند. رنگ‌های کیت سراسری از پالت همین سایت می‌آیند.',
    )}</p>
  </div>
}

export default function DesignFile({ enabled, canExport, selected, group, exportFile, readFile, insert, L }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const chooseButton = useRef<HTMLButtonElement>(null)
  const generation = useRef(0)
  const active = useRef(false)
  const exportPending = useRef(false)
  const [upload, setUpload] = useState<Upload>({ state: 'empty' })
  const [exporting, setExporting] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const insertingDisabled = !enabled || exporting

  useEffect(() => {
    active.current = true
    return () => { active.current = false; generation.current++ }
  }, [])

  async function choose(file: File) {
    const id = ++generation.current
    setNotice('')
    setError('')
    if (file.size > MAX_DESIGN_BYTES) {
      setUpload({ state: 'error', message: L('The design file exceeds the size limit.', 'حجم فایل طرح بیشتر از حد مجاز است.') })
      return
    }
    setUpload({ state: 'reading', filename: file.name })
    try {
      const raw = await file.text()
      if (id !== generation.current) return
      const design = await readFile(raw)
      if (id === generation.current) setUpload({ state: 'ready', filename: file.name, design })
    } catch (reason) {
      if (id !== generation.current) return
      const message = reason instanceof Error && reason.message ? reason.message
        : L('Could not read this design file.', 'فایل طرح خوانده نشد.')
      setUpload({ state: 'error', message })
    }
  }

  async function download(selection: TransferSelection) {
    if (!canExport || upload.state === 'reading' || exportPending.current) return
    exportPending.current = true
    setExporting(true)
    setNotice('')
    setError('')
    try {
      await exportFile(selection)
      if (active.current) setNotice(L('Design download started.', 'دانلود طرح آغاز شد.'))
    } catch (reason) {
      if (active.current) setError(reason instanceof Error && reason.message ? reason.message
        : L('Could not download the design.', 'دانلود طرح انجام نشد.'))
    } finally {
      exportPending.current = false
      if (active.current) setExporting(false)
    }
  }

  function clear(message: string) {
    generation.current++
    setUpload({ state: 'empty' })
    setNotice(message)
    setError('')
    chooseButton.current?.focus()
  }

  function apply(append: boolean) {
    if (insertingDisabled || upload.state !== 'ready') return
    setNotice('')
    setError('')
    try {
      if (!insert(upload.design, append)) {
        setError(L('Choose another destination or adjust the current layout, then try again.',
          'مقصد دیگری انتخاب کنید یا چیدمان فعلی را تغییر دهید و دوباره تلاش کنید.'))
        return
      }
      clear(L('Design inserted into your draft. Undo removes the inserted content.',
        'طرح در پیش‌نویس درج شد. با بازگردانی می‌توانید محتوای درج‌شده را حذف کنید.'))
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message
        : L('Could not insert the design.', 'طرح درج نشد.'))
    }
  }

  const limit = formatNumber(MAX_DESIGN_BYTES, L)
  const blocked = !canExport || exporting || upload.state === 'reading'
  const status = exporting ? L('Preparing download…', 'در حال آماده‌سازی دانلود…')
    : upload.state === 'reading' ? L('Checking design file…', 'در حال بررسی فایل طرح…')
      : notice || (upload.state === 'ready' ? L('Design ready to insert.', 'طرح آمادهٔ درج است.') : '')

  return <details className="bld-design-file" data-design-file="">
    <summary>{L('Import or export a design file', 'ورود یا خروجی فایل طرح')}</summary>
    <div className="bld-design-file-body">
      <p className="muted">{L(
        'A design file may contain private content. It carries link and media addresses. Transfer media files separately.',
        'فایل طرح ممکن است محتوای خصوصی داشته باشد و نشانی پیوندها و رسانه‌ها را همراه دارد. فایل‌های رسانه را جداگانه منتقل کنید.',
      )}</p>
      <div className="bld-design-file-actions">
        <button className="btn btn-ghost btn-sm" type="button" data-design-file-export="design" disabled={blocked}
          onClick={() => void download(all)}>{L('Download all sections', 'دانلود همهٔ بخش‌ها')}</button>
        {selected && <button className="btn btn-ghost btn-sm" type="button" data-design-file-export="selected" disabled={blocked}
          onClick={() => void download(selected)}>{L('Download selected layer', 'دانلود لایهٔ انتخابی')}</button>}
        {group && <button className="btn btn-ghost btn-sm" type="button" data-design-file-export="group" disabled={blocked}
          onClick={() => void download(group)}>{L('Download parent group', 'دانلود گروه والد')}</button>}
      </div>
      <p className="muted">{L('Choose a MoboCom JSON file up to ' + limit + ' bytes.', 'یک فایل JSON موبوکام تا ' + limit + ' بایت انتخاب کنید.')}</p>
      <div className="bld-design-file-actions">
        <button className="btn btn-ghost btn-sm" type="button" ref={chooseButton} data-design-file-choose=""
          disabled={insertingDisabled} onClick={() => input.current?.click()}>{L('Choose design file', 'انتخاب فایل طرح')}</button>
        {upload.state !== 'empty' && <button className="btn btn-ghost btn-sm" type="button" data-design-file-clear=""
          disabled={exporting} onClick={() => clear(L('File cleared.', 'فایل پاک شد.'))}>{L('Clear file', 'پاک کردن فایل')}</button>}
        <input type="file" ref={input} hidden data-design-file-input="" accept=".json,application/json" onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file && !insertingDisabled) void choose(file)
        }} />
      </div>
      {(upload.state === 'reading' || upload.state === 'ready') && <bdi className="bld-design-file-name">{upload.filename}</bdi>}
      <p role="status" data-design-file-status="">{status}</p>
      {upload.state === 'error' && <p role="alert" data-design-file-error="">{upload.message}</p>}
      {error && <p role="alert" data-design-file-error="">{error}</p>}
      {upload.state === 'ready' && <>
        <DesignReview design={upload.design} L={L} />
        <div className="bld-design-file-actions">
          {selected && <button className="btn btn-primary btn-sm" type="button" data-design-file-insert="" disabled={insertingDisabled}
            onClick={() => apply(false)}>{L('Insert here', 'درج در همین‌جا')}</button>}
          <button className={selected ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm'} type="button" data-design-file-append=""
            disabled={insertingDisabled} onClick={() => apply(true)}>{L('Append to page', 'افزودن به انتهای صفحه')}</button>
        </div>
      </>}
    </div>
  </details>
}
