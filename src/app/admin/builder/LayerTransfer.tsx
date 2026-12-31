'use client'

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import type { BuilderDoc } from '@/modules/site/domain/builder'
import { readReference, type TransferKind, type TransferSelection } from '@/modules/site/domain/builder-transfer'
import { getWidget, type Sel } from './state'
import { pasteTransfer } from './transfer-edits'
import DesignFile from './DesignFile'
import { conflictingAnchor, type DesignCardMapping, type DesignFragment, type DesignImageMapping, type DesignStyleMapping } from '@/modules/site/domain/builder-design-file'
import './layer-transfer.css'

type Props = {
  doc: BuilderDoc; sel: Sel | null; pageId: string; revision?: string
  docRef: RefObject<BuilderDoc | null>; selRef: RefObject<Sel | null>; draftVersion: RefObject<string>
  dirty: boolean; disabled: boolean; ready: boolean
  L: (en: string, fa: string) => string
  onChange: (doc: BuilderDoc, selection: Sel, history: true) => void
}

const key = 'mc-builder-layer-v1'
const labels: Record<TransferKind, [string, string]> = {
  design: ['All sections', 'همهٔ بخش‌ها'], section: ['Section', 'بخش'], column: ['Column', 'ستون'],
  group: ['Group', 'گروه'], widget: ['Block', 'بلوک'],
}
function subscribe(update: () => void) {
  window.addEventListener('storage', update)
  window.addEventListener(key, update)
  return () => { window.removeEventListener('storage', update); window.removeEventListener(key, update) }
}
function snapshot() {
  try { return window.localStorage.getItem(key) } catch { return null }
}
function read(raw: string | null) {
  if (!raw || raw.length > 512) return null
  try { return readReference(JSON.parse(raw)) } catch { return null }
}

function choice(sel: Sel | null, kind?: TransferKind): TransferSelection {
  if (!sel || kind === 'design') return { kind: 'design', id: '' }
  const id = sel.kind === 'widget' ? sel.widgetId : sel.kind === 'column' ? sel.columnId : sel.sectionId
  return { kind: kind ?? sel.kind, id }
}

function insertionLabel(sel: Sel | null, target: TransferKind | undefined, L: Props['L']) {
  return !sel ? L('At the end of the page', 'انتهای صفحه')
    : target === 'design' || target === 'section' ? L('After this section', 'بعد از این بخش')
    : target === 'column' ? L('In this section', 'در همین بخش')
    : sel.kind === 'section' ? L('In the first column', 'در ستون اول')
    : sel.kind === 'widget' ? L('After this block', 'بعد از این بلوک') : L('In this column', 'در همین ستون')
}

export default function LayerTransfer({ doc, sel, L, pageId, revision, dirty, ready, disabled, docRef, selRef, draftVersion, onChange }: Props) {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null)
  const ref = read(raw)
  const [pending, setPending] = useState(false)
  const [message, notice] = useState('')
  const blocked = pending || disabled
  const latestBlocked = useRef(blocked)
  useLayoutEffect(() => { latestBlocked.current = blocked }, [blocked])
  const canCopy = !blocked && !!doc.sections.length && (!dirty || (ready && !!draftVersion.current))
  const inGroup = sel?.kind === 'widget' && getWidget(doc, sel)?.containerId
  const target = ref?.selection.kind
  const destination = insertionLabel(sel, target, L)
  const request = useRef<AbortController | null>(null)
  const fileRequest = useRef<AbortController | null>(null)
  useEffect(() => () => {
    request.current?.abort()
    fileRequest.current?.abort()
  }, [])

  async function exchange(payload:
    | { action: 'import'; file: string; styleMappings?: DesignStyleMapping[]; queryMappings?: DesignStyleMapping[]; cardMappings?: DesignCardMapping[]; imageMappings?: DesignImageMapping[]; imageSchema?: string }
    | { action: 'export'; selection: TransferSelection; version?: string; includeImages?: boolean }
  ) {
    fileRequest.current?.abort()
    const controller = new AbortController()
    fileRequest.current = controller
    const response = await fetch('/api/admin/page-builder', {
      method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pageId, ...payload }),
    }).catch(() => null)
    if (response?.status === 403) throw new Error(L('Page access required.', 'دسترسی ویرایش این صفحه لازم است.'))
    if (response?.status === 413 && payload.action === 'export') throw new Error(L(
      'This bundle exceeds 24 images or 12 MiB. Download smaller selections or turn off image bundling.',
      'این بسته از سقف ۲۴ تصویر یا ۱۲ مگابایت عبور کرد. بخش‌های کوچک‌تری دانلود کنید یا همراه کردن تصاویر را غیرفعال کنید.',
    ))
    if (response?.status === 409) {
      if (payload.action === 'import') {
        const problem = await response.json().catch(() => null)
        if (problem?.error === 'changed-image-fields') throw new Error(L(
          'The package image fields changed. Choose the design file again to review the new fields.',
          'فیلدهای تصویر بسته تغییر کرده‌اند. برای بررسی دوباره، فایل طرح را از نو انتخاب کنید.',
        ))
        if (problem?.error === 'changed-images') throw new Error(L(
          'A selected image changed or is no longer available. Choose the replacement again.',
          'یکی از تصاویر انتخابی تغییر کرده یا دیگر در دسترس نیست. تصویر جایگزین را دوباره انتخاب کنید.',
        ))
        if (problem?.error === 'changed-queries') throw new Error(L(
          'The saved queries changed. Choose the file again and review the available queries.',
          'تنظیمات ذخیره‌شده تغییر کرده‌اند. فایل را دوباره انتخاب کنید و تنظیمات موجود را بررسی کنید.',
        ))
        if (problem?.error === 'changed-cards') throw new Error(L(
          'The destination card templates changed. Choose the design file again and review the available cards.',
          'قالب‌های کارت مقصد تغییر کرده‌اند. فایل طرح را دوباره انتخاب کنید و کارت‌های موجود را بررسی کنید.',
        ))
        if (problem?.error === 'changed-styles') throw new Error(L(
          'The destination styles changed. Choose the design file again and review the available styles.',
          'سبک‌های مقصد تغییر کرده‌اند. فایل طرح را دوباره انتخاب کنید و سبک‌های موجود را بررسی کنید.',
        ))
      }
      throw new Error(L('Sync the design and try again.', 'ابتدا طرح را همگام‌سازی کنید و دوباره تلاش کنید.'))
    }
    if (response?.status === 422 && payload.action === 'import') {
      const problem = await response.json().catch(() => null)
      if (problem?.error === 'incompatible-images') throw new Error(L(
        'A selected image cannot be used here. Choose another library image or keep the original address.',
        'یکی از تصاویر انتخابی برای این بخش مناسب نیست. تصویر دیگری از کتابخانه انتخاب کنید یا نشانی اصلی را حفظ کنید.',
      ))
      if (problem?.error === 'unavailable-queries') throw new Error(L(
        'A required section is disabled or under maintenance.',
        'یکی از بخش‌های مورد نیاز غیرفعال یا در حال تعمیر است.',
      ))
      if (problem?.error === 'incompatible-components' && Array.isArray(problem.packages)) {
        throw new Error(L('Check the installation, activation and field compatibility of these packages',
          'نصب، فعال بودن و سازگاری فیلدهای این بسته‌ها را بررسی کنید') + ' — ' + problem.packages.join('، '))
      }
    }
    if (response?.status === 422) throw new Error(payload.action === 'import'
      ? L('Invalid file or unsupported site-specific content.', 'فایل معتبر نیست یا شامل محتوای وابسته به سایت مبدأ است.')
      : L('Check the design size and site-specific blocks. Lists need compatible cards and no local record selections. Posts and products require a saved query.',
        'حجم طرح و بلوک‌های وابسته به سایت را بررسی کنید. فهرست‌ها به کارت سازگار و حذف انتخاب‌های محلی نیاز دارند. برای نوشته‌ها و محصولات یک منبع ذخیره‌شده انتخاب کنید.'))
    if (!response?.ok) throw new Error(L('Transfer failed. Try again.', 'انتقال انجام نشد. دوباره تلاش کنید.'))
    return response
  }

  async function exportFile(selection: TransferSelection, includeImages: boolean) {
    const response = await exchange({ action: 'export', selection, version: dirty ? draftVersion.current : revision, includeImages: includeImages || undefined })
    const file = await response.blob()
    if (fileRequest.current?.signal.aborted) return 0
    const count = Number(response.headers.get('X-Design-Images'))
    if (includeImages && !response.headers.has('X-Design-Images')) throw new Error(L(
      'This server does not support image bundles.', 'این سرور از بستهٔ تصویری پشتیبانی نمی‌کند.',
    ))
    const link = document.createElement('a')
    const url = URL.createObjectURL(file)
    link.href = url
    link.download = 'mobocom-' + selection.kind + (includeImages ? '-bundle.json' : '.json')
    try { link.click() } finally { window.setTimeout(() => URL.revokeObjectURL(url), 1000) }
    return count
  }

  function insert({ fragment, kind }: DesignFragment, append: boolean, rechecked = false) {
    if (blocked || (rechecked && latestBlocked.current) || request.current || docRef.current !== doc || (!append && !sel)
      || ((rechecked || !append) && selRef.current !== sel)) return false
    const duplicate = conflictingAnchor(doc, fragment)
    if (duplicate) throw new Error(L('Rename the duplicate section anchor before inserting', 'پیش از درج، شناسهٔ تکراری بخش را تغییر دهید') + ' #' + duplicate)
    const result = pasteTransfer(doc, append ? null : sel, fragment, kind, pageId)
    if ('error' in result) {
      if (result.error === 'limit') throw new Error(L('Layout limit reached. Choose a smaller design or a new section.',
        'ظرفیت چیدمان کافی نیست. طرح کوچک‌تر یا بخش جدیدی انتخاب کنید.'))
      return false
    }
    onChange(result.doc, result.sel, true)
    return true
  }

  function remember(value: string | null) {
    try {
      if (value) localStorage.setItem(key, value)
      else localStorage.removeItem(key)
      window.dispatchEvent(new Event(key))
      notice(value ? L('Copied. Open another design and paste here.', 'کپی شد. در طرح دیگر از همین منو بچسبانید.') : '')
    } catch { notice(L('Browser storage is unavailable.', 'ذخیره‌سازی مرورگر در دسترس نیست.')) }
  }

  async function transfer(action: 'copy' | 'paste', selection?: TransferSelection, append = false) {
    if (blocked || request.current) return
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    try {
      const body = action === 'copy' ? { action, pageId, selection, version: dirty ? draftVersion.current : revision }
        : { action, pageId, reference: ref }
      const response = await fetch('/api/admin/page-builder', {
        signal: controller.signal, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      if (response.status === 403) return notice(L('Check your access to both pages.', 'دسترسی ویرایش هر دو صفحه لازم است.'))
      if (response.status === 409) return notice(L('The source has changed. Sync and copy again.', 'مبدا تغییر کرده است. پس از همگام‌سازی دوباره کپی کنید.'))
      if (response.status === 422) return notice(L('This selection includes a protected block, advanced code or an unavailable template.',
        'این انتخاب شامل بلوک محافظت‌شده، کد پیشرفته یا قالب ناموجود است.'))
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (controller.signal.aborted) return
      if (action === 'copy') {
        const value = readReference(data.reference)
        if (!value) throw new Error()
        return remember(JSON.stringify(value))
      }
      if (!target || docRef.current !== doc || selRef.current !== sel || raw !== snapshot()) {
        return notice(L('Selection changed. Paste again.', 'انتخاب تغییر کرد. دوباره بچسبانید.'))
      }
      const result = pasteTransfer(doc, append ? null : sel, data.fragment, target, pageId)
      if ('error' in result) return notice(result.error === 'limit'
        ? L('Layout or page limit reached. Try a new section or a smaller selection.', 'ظرفیت چیدمان یا صفحه کافی نیست. در بخش جدید یا با انتخاب کوچک‌تر امتحان کنید.')
        : L('Choose a different destination.', 'مقصد دیگری انتخاب کنید.'))
      onChange(result.doc, result.sel, true)
      notice(L('Added to your design. Undo removes the copy.', 'به طرح اضافه شد. با بازگردانی می‌توانید آن را حذف کنید.'))
    } catch {
      if (!controller.signal.aborted) notice(L('Could not transfer the layer. Try again.', 'انتقال لایه انجام نشد. دوباره تلاش کنید.'))
    } finally {
      if (request.current === controller) {
        request.current = null
        if (!controller.signal.aborted) setPending(false)
      }
    }
  }

  return <details className="bld-transfer">
    <summary>{L('Copy between pages and design files', 'کپی بین صفحه‌ها و فایل طرح')}{ref && <small>{L(...labels[ref.selection.kind])}</small>}</summary>
    <div className="bld-transfer-content" aria-busy={pending}>
      <div>
        {sel && <button className="btn btn-ghost btn-sm" type="button" disabled={!canCopy} onClick={() => transfer('copy', choice(sel))}>
          {L('Copy selected ' + labels[sel.kind][0].toLowerCase(), 'کپی ' + labels[sel.kind][1] + ' انتخابی')}
        </button>}
        {inGroup && <button className="btn btn-ghost btn-sm" type="button" disabled={!canCopy} onClick={() => transfer('copy', choice(sel, 'group'))}>
          {L('Copy parent group', 'کپی گروه والد')}
        </button>}
        <button className="btn btn-ghost btn-sm" type="button" disabled={!canCopy} onClick={() => transfer('copy', choice(null))}>
          {L('Copy all sections', 'کپی همهٔ بخش‌ها')}
        </button>
      </div>
      {ref ? <>
        <p>{L('Paste', 'چسباندن')} {L(...labels[ref.selection.kind])} · {destination}</p>
        <div>
          <button type="button" className="btn btn-primary btn-sm" disabled={blocked} onClick={() => transfer('paste')}>{L('Paste here', 'چسباندن اینجا')}</button>
          {sel && <button type="button" className="btn btn-ghost btn-sm" disabled={blocked} onClick={() => transfer('paste', undefined, true)}>{L('Append to page', 'افزودن به انتهای صفحه')}</button>}
          <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => remember(null)}>{L('Clear copy', 'پاک کردن کپی')}</button>
        </div>
      </> : <p>{L('Choose a layer, then paste it in another design in this browser.', 'لایه را کپی کنید و در طرح دیگری در همین مرورگر بچسبانید.')}</p>}
      <span role="status">{pending ? L('Checking…', 'در حال بررسی…') : message}</span>
    </div>
    <DesignFile key={pageId} enabled={!blocked && doc.mode === 'builder'} canExport={canCopy}
      selected={sel ? choice(sel) : undefined} group={inGroup ? choice(sel, 'group') : undefined}
      L={L} exportFile={exportFile} insert={insert}
      readFile={async (file, styleMappings, queryMappings, cardMappings, imageMappings, imageSchema) =>
        (await exchange({ action: 'import', file, styleMappings, queryMappings, cardMappings, imageMappings, imageSchema })).json()} />
  </details>
}
