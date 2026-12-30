'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { WIDGET_LABELS, type BuilderDoc, type WidgetType } from '@/modules/site/domain/builder'
import { MAX_DESIGN_BYTES, type DesignFragment as Design, type DesignImageMapping, type DesignStyleMapping } from '@/modules/site/domain/builder-design-file'
import DesignImages, { type ImageChoice } from './DesignImages'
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
  readFile: (text: string, styleMappings?: DesignStyleMapping[], queryMappings?: DesignStyleMapping[], imageMappings?: DesignImageMapping[], imageSchema?: string) => Promise<Design>
  insert: (file: Design, append: boolean, rechecked?: boolean) => boolean
}

type Upload =
  | { state: 'empty' }
  | { state: 'reading'; filename: string }
  | {
    state: 'ready'; filename: string; raw: string; design: Design
    styleMappings: DesignStyleMapping[]; queryMappings: DesignStyleMapping[]; images: ImageChoice[]
  }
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

function mappingNames(items: readonly { name: string }[], L: L) {
  const totals = new Map<string, number>()
  const seen = new Map<string, number>()
  for (const { name } of items) totals.set(name, (totals.get(name) ?? 0) + 1)
  return items.map(({ name }) => {
    if (totals.get(name) === 1) return name
    const occurrence = (seen.get(name) ?? 0) + 1
    seen.set(name, occurrence)
    return name + ' (' + formatNumber(occurrence, L) + ')'
  })
}

type MappingProps = {
  design: Design; mappings: DesignStyleMapping[]; disabled: boolean
  onChange: (source: number, target: string) => void; L: L
}

function orderedTargets<T extends { name: string; id: string }>(items: T[], L: L) {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, L('en-US', 'fa-IR')) || a.id.localeCompare(b.id))
}

function QueryMappingFields({ design, mappings, disabled, onChange, L }: MappingProps) {
  const hint = useId()
  const sources = design.querySources ?? []
  if (!sources.length) return null
  const sourceNames = mappingNames(sources, L)
  const targets = orderedTargets(design.queryTargets ?? [], L)
  const options = (type: 'posts' | 'products') => {
    const matching = targets.filter(target => target.type === type)
    const names = mappingNames(matching, L)
    return matching.map(({ id }, i) => <option value={id} key={id}>{names[i]}</option>)
  }
  const choices = { posts: options('posts'), products: options('products') }
  const selected = new Map(mappings.map(item => [item.source, item.target]))
  return <fieldset className="bld-design-file-mapping" disabled={disabled} aria-describedby={hint}>
    <legend>{L('Saved queries', 'منبع فهرست‌های پویا')}</legend>
    <p className="muted" id={hint}>{L(
      'Choose a saved query on this site for each source. The imported blocks will follow that query when it changes.',
      'برای هر فهرست یک منبع ذخیره‌شده از همین سایت انتخاب کنید. تغییرات بعدی منبع روی همهٔ بلوک‌های متصل اعمال می‌شود.',
    )}</p>
    {sources.map(({ firstLayer, type, count }, index) => <label key={firstLayer}>
      <span><bdi>{sourceNames[index]}</bdi>{' · '}{type === 'posts' ? L('Posts', 'نوشته‌ها') : L('Products', 'محصولات')}
        {' · '}{L(count === 1 ? '1 use' : formatNumber(count, L) + ' uses', formatNumber(count, L) + ' مورد استفاده')}</span>
      <select className="select" required data-design-query-source={index} disabled={!choices[type].length}
        value={selected.get(index) ?? ''} onChange={event => onChange(index, event.currentTarget.value)}>
        <option value="">{choices[type].length ? L('Choose a saved query', 'انتخاب تنظیمات ذخیره‌شده')
          : L('No matching query available', 'تنظیمات سازگار موجود نیست')}</option>
        {choices[type]}
      </select>
      {!choices[type].length && <span className="muted">{type === 'posts'
        ? L('Save a posts query on this site, then choose the file again.', 'ابتدا تنظیمات نوشته‌ها را در این سایت ذخیره کنید و سپس فایل را دوباره انتخاب کنید.')
        : L('Save a products query on this site, then choose the file again.', 'ابتدا تنظیمات محصولات را در این سایت ذخیره کنید و سپس فایل را دوباره انتخاب کنید.')}</span>}
    </label>)}
  </fieldset>
}

function StyleMappingFields({ design, mappings, disabled, onChange, L }: MappingProps) {
  const hint = useId()
  const sources = design.styleSources ?? []
  if (!sources.length) return null
  const targets = orderedTargets(design.styleTargets ?? [], L)
  const sourceNames = mappingNames(sources, L)
  const targetNames = mappingNames(targets, L)
  const selected = new Map(mappings.map(item => [item.source, item.target]))
  return <fieldset className="bld-design-file-mapping" disabled={disabled || targets.length === 0} aria-describedby={hint}>
    <legend>{L('Shared styles', 'سبک‌های مشترک')}</legend>
    <p className="muted" id={hint}>{L(
      'Detached layers keep the appearance saved in the file. Linked layers follow the destination style while keeping their local overrides.',
      'لایه‌های مستقل ظاهر ذخیره‌شده در فایل را حفظ می‌کنند. لایه‌های پیوندخورده از سبک مقصد پیروی می‌کنند و تغییرات محلی خود را نگه می‌دارند.',
    )}</p>
    {!targets.length && <p className="muted">{L('No shared styles are available on this site.', 'سبک مشترکی در این سایت در دسترس نیست.')}</p>}
    {sources.map(({ firstLayer, count }, index) => <label key={firstLayer}>
      <span><bdi>{sourceNames[index]}</bdi>{' · '}{L(
        count === 1 ? '1 use' : formatNumber(count, L) + ' uses',
        formatNumber(count, L) + ' مورد استفاده',
      )}</span>
      <select className="select" data-design-style-source={index} value={selected.get(index) ?? ''}
        onChange={event => onChange(index, event.currentTarget.value)}>
        <option value="">{L('Keep detached', 'مستقل بماند')}</option>
        {targets.map(({ id }, i) => <option value={id} key={id}>{targetNames[i]}</option>)}
      </select>
    </label>)}
  </fieldset>
}

export default function DesignFile({ enabled, canExport, selected, group, exportFile, readFile, insert, L }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const chooseButton = useRef<HTMLButtonElement>(null)
  const restoreChooserFocus = useRef(false)
  const generation = useRef(0)
  const active = useRef(false)
  const exportPending = useRef(false)
  const mappingPending = useRef(false)
  const [upload, setUpload] = useState<Upload>({ state: 'empty' })
  const [exporting, setExporting] = useState(false)
  const [checking, setChecking] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const insertingDisabled = !enabled || exporting || checking
  const missingQueries = upload.state === 'ready' && upload.queryMappings.length < (upload.design.querySources?.length ?? 0)

  useEffect(() => {
    active.current = true
    return () => { active.current = false; generation.current++ }
  }, [])

  useEffect(() => {
    if (upload.state === 'empty' && restoreChooserFocus.current) {
      restoreChooserFocus.current = false
      chooseButton.current?.focus()
    }
  }, [upload.state])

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
      if (id === generation.current) setUpload({
        state: 'ready', filename: file.name, raw, design, styleMappings: [], queryMappings: [], images: [],
      })
    } catch (reason) {
      if (id !== generation.current) return
      const message = reason instanceof Error && reason.message ? reason.message
        : L('Could not read this design file.', 'فایل طرح خوانده نشد.')
      setUpload({ state: 'error', message })
    }
  }

  async function download(selection: TransferSelection) {
    if (!canExport || upload.state === 'reading' || exportPending.current || mappingPending.current) return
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
    mappingPending.current = false
    restoreChooserFocus.current = true
    setChecking(false)
    setUpload({ state: 'empty' })
    setNotice(message)
    setError('')
  }

  function changeMapping(field: 'styleMappings' | 'queryMappings', source: number, targetId: string) {
    if (insertingDisabled || upload.state !== 'ready') return
    const target = field === 'queryMappings'
      ? upload.design.queryTargets?.find(item => item.id === targetId && item.type === upload.design.querySources?.[source]?.type)
      : upload.design.styleTargets?.find(item => item.id === targetId)
    const mappings = upload[field].filter(item => item.source !== source)
    if (target) mappings.push({ source, target: target.id, revision: target.revision })
    setUpload({ ...upload, [field]: mappings })
  }

  async function apply(append: boolean) {
    if (insertingDisabled || missingQueries || mappingPending.current || upload.state !== 'ready') return
    const id = generation.current
    const mapped = upload.images.length > 0 || upload.styleMappings.length > 0 || !!upload.design.querySources?.length
    setNotice('')
    setError('')
    if (mapped) {
      mappingPending.current = true
      setChecking(true)
    }
    try {
      const design = mapped ? await readFile(upload.raw,
        upload.styleMappings.length ? upload.styleMappings : undefined,
        upload.queryMappings.length ? upload.queryMappings : undefined,
        upload.images.length ? upload.images.map(({ source, assetId, revision }) => ({ source, assetId, revision })) : undefined,
        upload.images.length ? upload.design.imageSchema : undefined,
      ) : upload.design
      if (id !== generation.current) return
      if (design.querySources?.length) throw new Error(L(
        'The saved queries could not be linked. Choose the file again and review the available queries.',
        'پیوند تنظیمات ذخیره‌شده انجام نشد. فایل را دوباره انتخاب کنید و تنظیمات موجود را بررسی کنید.',
      ))
      if (!insert(design, append, mapped)) {
        setError(L('Choose another destination or adjust the current layout, then try again.',
          'مقصد دیگری انتخاب کنید یا چیدمان فعلی را تغییر دهید و دوباره تلاش کنید.'))
        return
      }
      clear(L('Design inserted into your draft. Undo removes the inserted content.',
        'طرح در پیش‌نویس درج شد. با بازگردانی می‌توانید محتوای درج‌شده را حذف کنید.'))
    } catch (reason) {
      if (id === generation.current) {
        setError(reason instanceof Error && reason.message ? reason.message
          : L('Could not insert the design.', 'طرح درج نشد.'))
      }
    } finally {
      if (mapped && id === generation.current) {
        mappingPending.current = false
        setChecking(false)
      }
    }
  }

  const limit = formatNumber(MAX_DESIGN_BYTES, L)
  const blocked = !canExport || exporting || checking || upload.state === 'reading'
  const status = exporting ? L('Preparing download…', 'در حال آماده‌سازی دانلود…')
    : checking ? L('Checking your selections…', 'در حال بررسی انتخاب‌های شما…')
      : upload.state === 'reading' ? L('Checking design file…', 'در حال بررسی فایل طرح…')
        : missingQueries ? L('Choose a destination for every saved query before inserting.', 'پیش از درج طرح، منبع هر فهرست را انتخاب کنید.')
          : notice || (upload.state === 'ready' ? L('Design ready to insert.', 'طرح آمادهٔ درج است.') : '')

  return <details className="bld-design-file" data-design-file="">
    <summary>{L('Import or export a design file', 'ورود یا خروجی فایل طرح')}</summary>
    <div className="bld-design-file-body">
      <p className="muted">{L(
        'A design file may contain private content. It carries link and media addresses. Transfer media files separately or choose replacement images here.',
        'فایل طرح ممکن است محتوای خصوصی داشته باشد و نشانی پیوندها و رسانه‌ها را همراه دارد. فایل‌های رسانه را جداگانه منتقل کنید یا تصاویر جایگزین را اینجا انتخاب کنید.',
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
        {!!upload.design.imageSources?.length && <DesignImages sources={upload.design.imageSources} choices={upload.images}
          disabled={insertingDisabled} onChange={images => setUpload({ ...upload, images })} L={L} />}
        <QueryMappingFields design={upload.design} mappings={upload.queryMappings} disabled={insertingDisabled}
          onChange={(index, value) => changeMapping('queryMappings', index, value)} L={L} />
        <StyleMappingFields design={upload.design} mappings={upload.styleMappings} disabled={insertingDisabled}
          onChange={(index, value) => changeMapping('styleMappings', index, value)} L={L} />
        <div className="bld-design-file-actions">
          {selected && <button className="btn btn-primary btn-sm" type="button" data-design-file-insert="" disabled={insertingDisabled || missingQueries}
            onClick={() => void apply(false)}>{L('Insert here', 'درج در همین‌جا')}</button>}
          <button className={selected ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm'} type="button" data-design-file-append=""
            disabled={insertingDisabled || missingQueries} onClick={() => void apply(true)}>{L('Append to page', 'افزودن به انتهای صفحه')}</button>
        </div>
      </>}
    </div>
  </details>
}
