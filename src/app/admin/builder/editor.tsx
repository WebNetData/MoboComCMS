'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { useI18n } from '@/i18n/LocaleProvider'
import { WIDGET_TYPES, cloneSections, safeSrc, type BuilderDoc, type WidgetType } from '@/modules/site/domain/builder'
import type { DisplayAudience } from '@/modules/site/domain/builder-visibility'
import {
  addSection as addSectionOp, addWidget,
  insertSectionAt, insertSectionNear, insertSections, locateWidget, moveSection, moveSectionTo, moveWidget,
  removeColumn, removeSection, removeWidget,
  type Sel,
} from './state'
import Palette from './palette'
import Canvas, { CodePane, type DragState } from './canvas'
import Inspector from './inspector'
import PreviewReview from './PreviewReview'
import LayerReviews from './LayerReviews'
import { editablePreviewRoot, reviewPreview, stalePreview } from './preview-review-data'
import PreviewSampleFields from './PreviewSampleFields'
import ScopedSampleFields from './ScopedSampleFields'
import { validSpecKey } from '@/modules/site/domain/builder-surfaces'
import { isDetailTemplate, type ArchiveOption, type DetailOption } from '@/modules/site/domain/preview-samples'
import { templateTypeOf } from '@/modules/site/domain/theme-templates'
import { GridPreviewContext, type TrackPreview } from './grid-preview'
import LayerTransfer from './LayerTransfer'
import DraftRecovery from './DraftRecovery'
import TemplatesPanel from './templates-panel'
import KitPanel from './kit-panel'
import PreviewComparison, { type RestoreResult } from './PreviewComparison'
import PreviewTime from './PreviewTime'
import { PREVIEW_WIDTH, previewDevice } from './preview-width'
import LivePreviewFrame from './LivePreviewFrame'
import CanvasText, { type CanvasTextHandle } from './CanvasText'
import CanvasImage, { type CanvasImageHandle } from './CanvasImage'
import AiDesignPanel from './AiDesignPanel'
import { useWorkspaceBrief } from '@/components/admin/ai/use-workspace-brief'
import { AiLauncherSlot } from '@/components/admin/ai/PageContext'
import { workspaceInstruction } from '@/modules/ai/domain/workspace'
import { useBuilderLivePreview } from './use-live-preview'
import './studio.css'
import { ensureTemplateForms } from './template-forms'
import LayerTools from './LayerTools'
import { layerShortcut, readStyleClipboard, selectedLayer, STYLE_CLIPBOARD_KEY } from './productivity'
import { useLayerTools } from './use-layer-tools'
import { BulkSelectionContext, useBulkSelectionState } from './bulk-selection-context'
import { applyBulkAction, type BulkAction } from './bulk-operations'
import { BulkToolbar } from './bulk-toolbar'

type SpecChoice = { key: string; label: string }
function specChoices(input: unknown): SpecChoice[] {
  const choices = new Map<string, string>()
  if (Array.isArray(input)) for (const item of input.slice(0, 30)) {
    if (validSpecKey(item?.key) && typeof item.label === 'string') choices.set(item.key, item.label.slice(0, 80))
  }
  return Array.from(choices, ([key, label]) => ({ key, label }))
}

type Meta = { title: string; titleEn: string; path: string; status?: string; surface?: string; archiveOptions?: ArchiveOption[]; browse?: boolean; sampleLookup?: boolean; detailOptions?: DetailOption[] }

const HISTORY_LIMIT = 80
/** Typing into one field within this window is one undo step. */
const COALESCE_MS = 1200

type Device = 'desktop' | 'tablet' | 'mobile'


const previewUrl = (pageId: string, version: number | string) => `/builder-preview/${encodeURIComponent(pageId)}?v=${version}`

const selKey = (sel: Sel | null | undefined) => (!sel ? '' : sel.kind === 'widget' ? `w:${sel.widgetId}` : sel.kind === 'column' ? `c:${sel.columnId}` : `s:${sel.sectionId}`)

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement
  && (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"], [role="combobox"], [role="spinbutton"]') !== null)

function backTarget(pageId: string): { href: string; label: [string, string] } {
  if (pageId.startsWith('tpl-')) return { href: '/admin/theme-builder', label: ['Theme builder', 'سازندهٔ قالب'] }
  if (pageId === 'home') return { href: '/admin/studio', label: ['Studio', 'استودیو'] }
  if (pageId === 'blog') return { href: '/admin/site-management', label: ['Site management', 'مدیریت سایت'] }
  if (pageId.startsWith('post-')) return { href: '/admin/posts', label: ['Posts', 'مطالب'] }
  if (pageId.startsWith('product-')) return { href: '/admin/products', label: ['Products', 'محصولات'] }
  if (/^\d+$/.test(pageId)) return { href: '/admin/pages', label: ['Pages', 'صفحه‌ها'] }
  return { href: '/admin', label: ['Dashboard', 'داشبورد'] }
}

type LayoutOption = { id: string; fa: string; en: string; group: 'style' | 'mystyle' | 'theme' | 'builtin' | 'mine'; status?: 'draft' | 'published' }
type PostTemplateState = { templateId: string; options: LayoutOption[] }
type ChromeTemplate = { id: string; type: string; name: string; nameEn: string; status: string }

export default function BuilderEditor({ pageId }: { pageId: string }) {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const L = useCallback((en: string, persian: string) => (fa ? persian : en), [fa])

  const [doc, setDoc] = useState<BuilderDoc | null>(null)
  const docRef = useRef<BuilderDoc | null>(null)
  const [meta, setMeta] = useState<Meta | null>(null)
  const [saved, setSaved] = useState('')
  const [past, setPast] = useState<BuilderDoc[]>([])
  const [future, setFuture] = useState<BuilderDoc[]>([])
  const [sel, setSel] = useState<Sel | null>(null)
  const [drag, setDrag] = useState<DragState>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState('')
  const [saveInterrupted, setSaveInterrupted] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [showKit, setShowKit] = useState(false)
  const [showAi, setShowAi] = useState(false)
  const aiBrief = useWorkspaceBrief('builder')
  useEffect(() => { if (aiBrief) setShowAi(true) }, [aiBrief])
  const [revision, setRevision] = useState<string | undefined>()
  const [view, setView] = useState<'live' | 'structure'>('live')
  const [panels, setPanels] = useState({ left: true, right: true })
  useEffect(() => {
    const query = window.matchMedia('(max-width: 900px)')
    const collapse = () => {
      if (query.matches) setPanels({ left: false, right: !!document.querySelector('dialog[open][data-inspector-dialog]') })
    }
    collapse(); query.addEventListener('change', collapse)
    return () => query.removeEventListener('change', collapse)
  }, [])
  const [previewSrc, setPreviewSrc] = useState(() => previewUrl(pageId, 0))
  const [previewAudience, setPreviewAudience] = useState<DisplayAudience | ''>('')
  const [displayAt, setDisplayAt] = useState('')
  const [tabConflict, setTabConflict] = useState(false)
  const [sampleChoice, setSampleChoice] = useState<{ key: string; item?: DetailOption }>({ key: '' })
  const sample = sampleChoice.key
  const setSample = (key: string) => setSampleChoice({ key })
  const selectedExample = sample ? meta?.detailOptions?.find(item => item.key === sample) ?? sampleChoice.item : meta?.detailOptions?.[0]
  const pagePath = selectedExample?.path || meta?.path
  const [specs, setSpecs] = useState<{ page: string; sample: string; choices: SpecChoice[] }>()
  const [pinCover, setPinCover] = useState<{ widgetId: string; sample: string; src: string } | null>(null)
  const templateKind = templateTypeOf(pageId)
  const baseFrame = tabConflict ? `${previewSrc}&savedOnly=1&revision=${revision ?? ''}` : previewSrc
  const sampleFrame = sample ? baseFrame + '&' + new URLSearchParams({ sample }) : baseFrame
  const audienceFrame = previewAudience ? sampleFrame + '&' + new URLSearchParams({ audience: previewAudience }) : sampleFrame
  const frameSrc = displayAt ? audienceFrame + '&' + new URLSearchParams({ displayAt }) : audienceFrame
  const [reduceMotion, setReduceMotion] = useState(false)
  useEffect(() => {
    try { setReduceMotion(sessionStorage.getItem('mobocom.builder.reduceMotion') === '1') } catch {}
  }, [])
  const toggleMotion = () => {
    setReduceMotion(!reduceMotion)
    try { sessionStorage.setItem('mobocom.builder.reduceMotion', reduceMotion ? '0' : '1') } catch {}
  }
  const [previewWidth, setPreviewWidth] = useState<number>(PREVIEW_WIDTH.desktop)
  const device = previewDevice(previewWidth)
  const setDevice = useCallback((preset: Device) => setPreviewWidth(PREVIEW_WIDTH[preset]), [])
  const draftPushed = useRef(false)
  const draftVersion = useRef('')
  const [conflict, setConflict] = useState<{ doc: BuilderDoc; revision: string } | null>(null)
  const lastEdit = useRef<{ key: string; at: number }>({ key: '', at: 0 })
  const [postTpl, setPostTpl] = useState<PostTemplateState | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const canvasText = useRef<CanvasTextHandle | null>(null)
  const canvasImage = useRef<CanvasImageHandle | null>(null)
  const previewReady = useRef(false), refreshPending = useRef(false)
  const selRef = useRef<Sel | null>(null)
  useEffect(() => { selRef.current = sel }, [sel])

  // Posts and products can pick their layout (single template) — WordPress style.
  const entry = /^(post|product)-(\d+)$/.exec(pageId)
  const entity = entry ? (entry[1] as 'post' | 'product') : null
  const entryId = entry ? Number(entry[2]) : 0
  const isPost = entity === 'post'
  const postId = isPost ? entryId : 0
  const [chromeTemplates, setChromeTemplates] = useState<ChromeTemplate[]>([])

  const refreshPreview = useCallback(() => {
    const frame = iframeRef.current
    refreshPending.current = true
    if (frame?.contentWindow && frame.getAttribute('src')?.startsWith('/builder-preview/' + encodeURIComponent(pageId))) {
      if (previewReady.current) { frame.contentWindow.postMessage({ source: 'happ-builder-editor', type: 'refresh', pageId }, window.location.origin); refreshPending.current = false }
    } else { previewReady.current = false; setPreviewSrc(previewUrl(pageId, Date.now())) }
  }, [pageId])
  useEffect(() => {
    window.addEventListener('mc-builder-kit', refreshPreview)
    return () => window.removeEventListener('mc-builder-kit', refreshPreview)
  }, [refreshPreview])
  // A new frame already requests current state. Only replay writes queued during its load.
  useEffect(() => { previewReady.current = false; refreshPending.current = false }, [pageId, view, doc?.mode, frameSrc])

  const load = useCallback(async (afterRestore = false) => {
    setLoading(true)
    const params = new URLSearchParams({ pageId })
    const requested = new URLSearchParams(window.location.search).get('sample')
    if (requested && /^entry:[1-9]\d{0,8}$/.test(requested)) params.set('sample', requested)
    const response = await fetch('/api/admin/page-builder?' + params, { cache: 'no-store' }).catch(() => null)
    const data = await response?.json().catch(() => null)
    // A navigation can interrupt a successful response before its body arrives.
    // Keep the retry screen until the server supplies the current document.
    if (response?.ok && data?.pageId === pageId && data.revision && Array.isArray(data.doc?.sections)
      && (data.draft == null || Array.isArray(data.draft.doc?.sections))) {
      const stored: BuilderDoc = data.doc
      const draftDoc: BuilderDoc | null = data.draft?.doc || null
      const restored = !!draftDoc && JSON.stringify(draftDoc) !== JSON.stringify(stored)
      const next = restored && draftDoc ? draftDoc : stored
      draftPushed.current = !!data.draft
      draftVersion.current = data.draft?.version ?? ''
      const stale = restored && data.draft.baseRevision !== data.revision
      setConflict(stale ? { doc: stored, revision: data.revision } : null)
      docRef.current = next
      setDoc(next); setMeta(data.meta); setRevision(stale ? data.draft.baseRevision ?? undefined : data.revision); setSaved(JSON.stringify(stored)); setPast([]); setFuture([])
      setSel(next.sections[0] ? { kind: 'section', sectionId: next.sections[0].id } : null)
      const initial = requested && data.meta?.detailOptions?.find((item: DetailOption) => item.key === requested)
      if (requested) setSampleChoice({ key: initial?.key ?? '', item: initial })
      setMessage([
        afterRestore && L('Historical version restored.', 'نسخهٔ تاریخی بازگردانی شد.'),
        restored && !stale && L('Unsaved draft restored.', 'پیش‌نویس ذخیره‌نشده بازیابی شد.'),
        requested && !initial && L('Selected sample unavailable. Using automatic preview.', 'نمونهٔ انتخابی در دسترس نیست. پیش‌نمایش خودکار فعال شد.'),
      ].filter(Boolean).join(' '))
      refreshPreview()
      // Opened from «＋ صفحه با صفحه‌ساز» with a whole-page template: an empty page starts from it (once; the address is cleaned).
      const asked = new URLSearchParams(window.location.search).get('template')
      if (asked && !afterRestore && !restored && !next.sections.length) {
        const url = new URL(window.location.href); url.searchParams.delete('template'); window.history.replaceState(null, '', url)
        const listed = await fetch(`/api/admin/builder/templates?pageId=${encodeURIComponent(pageId)}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
        const template = (listed?.pageBundled || []).find((entry: { id: string }) => entry.id === asked) as { doc: BuilderDoc; fa: string } | undefined
        if (template) {
          const started = { ...next, sections: cloneSections(template.doc.sections) }
          docRef.current = started; setDoc(started); setSel(started.sections[0] ? { kind: 'section', sectionId: started.sections[0].id } : null)
          const made = await ensureTemplateForms(template.doc)
          setMessage(L('Started from a template; save to keep it.', `صفحه از قالب «${template.fa}» ساخته شد؛ برای ماندگاری ذخیره کنید.`) + (made ? ` ${made}` : ''))
        }
      }
    } else {
      setMessage(data?.error || L('Unable to open the builder.', 'باز کردن صفحه‌ساز ممکن نشد.'))
    }
    setLoading(false)
  }, [pageId, L, refreshPreview])
  useEffect(() => { void load() }, [load])

  const dirty = useMemo(() => !!doc && JSON.stringify(doc) !== saved, [doc, saved])

  /**
   * `history = true` records an undo step; `false` is used for continuous edits
   * (typing, sliders) and groups them per field into a single step.
   */
  const onChange = useCallback((next: BuilderDoc, newSel?: Sel | null, history = true) => {
    const previous = docRef.current
    if (previous && next !== previous) {
      const now = Date.now()
      const key = selKey(newSel === undefined ? selRef.current : newSel)
      const record = history || lastEdit.current.key !== key || now - lastEdit.current.at > COALESCE_MS
      lastEdit.current = history ? { key: '', at: 0 } : { key, at: now }
      if (record) {
        setPast((stack) => [...stack.slice(-(HISTORY_LIMIT - 1)), previous])
        setFuture([])
      }
    }
    docRef.current = next
    setDoc(next)
    if (newSel !== undefined) setSel(newSel)
  }, [])
  const layerTools = useLayerTools({ docRef, selRef, onChange, notice: setMessage, L })
  const runLayerCommand = layerTools.run
  const layer = selectedLayer(doc, sel)
  const startBulkEditing = useCallback(() => {
    setDrag(null)
    const narrow = window.matchMedia('(max-width: 900px)').matches
    setPanels({ left: true, right: !narrow })
  }, [])
  const { context: bulk, setSelected: setBulkSelected } = useBulkSelectionState(doc, startBulkEditing)

  function applyBatch(action: BulkAction) {
    if (!docRef.current || !bulk.active) return
    const result = applyBulkAction(docRef.current, bulk.selected, action)
    if ('error' in result) {
      const notice = {
        empty: L('Select one or more blocks first.', 'ابتدا یک یا چند بلوک را انتخاب کنید.'),
        stale: L('The selected blocks have changed. Select them again.', 'بلوک‌های انتخاب‌شده تغییر کرده‌اند. دوباره انتخاب کنید.'),
        parent: L('Select blocks in the same column and container.', 'بلوک‌ها را از یک ستون و یک کانتینر انتخاب کنید.'),
        target: L('Choose an existing destination column.', 'یکی از ستون‌های موجود را برای مقصد انتخاب کنید.'),
        limits: L('The edit would exceed this document’s limits.', 'این ویرایش از محدودیت‌های سند بیشتر می‌شود.'),
      }
      setMessage(notice[result.error])
      return
    }
    if (result.doc === docRef.current) {
      setMessage(L('The selected blocks already match.', 'بلوک‌های انتخاب‌شده از قبل این تنظیم را دارند.'))
      return
    }
    onChange(result.doc, undefined, true)
    setBulkSelected(result.selection)
    setMessage(L('Batch edit applied.', 'ویرایش گروهی انجام شد.'))
  }

  function readBatchStyle() {
    let style
    try { style = readStyleClipboard(window.localStorage.getItem(STYLE_CLIPBOARD_KEY)) } catch {}
    if (!style) setMessage(L('Copy an advanced style first.', 'ابتدا یک استایل پیشرفته کپی کنید.'))
    return style
  }

  const undo = useCallback(() => {
    const previous = past[past.length - 1]
    if (!previous || !docRef.current) return
    const current = docRef.current
    setPast((stack) => stack.slice(0, -1))
    setFuture((stack) => [...stack, current])
    docRef.current = previous
    lastEdit.current = { key: '', at: 0 }
    setDoc(previous)
    setSel(current => selectedLayer(previous, current) ? current : null)
  }, [past])

  const redo = useCallback(() => {
    const next = future[future.length - 1]
    if (!next || !docRef.current) return
    const current = docRef.current
    setFuture((stack) => stack.slice(0, -1))
    setPast((stack) => [...stack, current])
    docRef.current = next
    lastEdit.current = { key: '', at: 0 }
    setDoc(next)
    setSel(current => selectedLayer(next, current) ? current : null)
  }, [future])

  const live = useBuilderLivePreview({
    doc, saved, pageId, draftPushed, draftVersion, revision,
    loading: loading || busy || tabConflict, setTabConflict, refresh: refreshPreview,
  })
  // A router refresh may leave the previous server snapshot mounted. Retry once
  // for this settled edit, never on a new sample, an in-flight write or a conflict.
  useEffect(() => {
    if (view !== 'live' || live.state !== 'ready' || !doc || !revision || busy || uploading ||
        conflict || tabConflict || (dirty && !live.comparisonVersion)) return
    const frame = iframeRef.current
    if (!frame) return
    const src = frame.src
    const expected = { pageId, sample, audience: previewAudience, displayAt, revision, version: dirty ? live.comparisonVersion : '' }
    const timer = window.setTimeout(() => {
      if (frame !== iframeRef.current || frame.src !== src || docRef.current !== doc ||
          refreshPending.current || !stalePreview(frame, expected, window.location.origin)) return
      previewReady.current = false
      setPreviewSrc(previewUrl(pageId, Date.now()))
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [view, live.state, live.comparisonVersion, doc, revision, busy, uploading, conflict, tabConflict,
    dirty, pageId, sample, previewAudience, displayAt])

  const beforeSave = live.beforeSave
  const save = useCallback(async () => {
    // Blur can commit an inspector field in the same event as the save shortcut.
    const doc = docRef.current
    if (!doc || busy || uploading || conflict || !revision) return
    setBusy(true); setMessage(''); setSaveInterrupted(false)
    try {
      await beforeSave()
      const response = await fetch('/api/admin/page-builder', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pageId, doc, expectedRevision: revision, draftVersion: draftVersion.current }),
      }).catch(() => null)
      const data = await response?.json().catch(() => null)
      if (response?.ok && data?.revision) {
        const stored: BuilderDoc = data.doc || doc
        setRevision(data.revision)
        if (docRef.current === doc) { docRef.current = stored; setDoc(stored) }
        if (data.cleared) { draftPushed.current = false; draftVersion.current = '' }
        else setTabConflict(true)
        setSaved(JSON.stringify(stored))
        setMessage(data.cleared ? L('Saved.', 'ذخیره شد.') : L('Saved. A separate draft from another window remains.', 'ذخیره شد. پیش‌نویس پنجرهٔ دیگر هم حفظ شد.'))
        if (data.cleared) {
          // A fast save can finish while the frame is still streaming an older
          // draft. Request the saved document even if that frame never announces ready.
          if (previewReady.current) refreshPreview()
          else {
            refreshPending.current = false
            setPreviewSrc(previewUrl(pageId, Date.now()))
          }
        }
      } else if (response?.status === 409) {
        const latest = await fetch(`/api/admin/page-builder?pageId=${encodeURIComponent(pageId)}`, { cache: 'no-store' })
          .then(r => r.ok ? r.json() : null).catch(() => null)
        if (latest?.revision && latest.doc) {
          // Keep the original revision on any private autosave until the author resolves the conflict.
          setConflict({ doc: latest.doc, revision: latest.revision })
          setMeta(latest.meta)
        } else setMessage(data?.error || L('Unable to compare versions.', 'مقایسهٔ نسخه‌ها انجام نشد.'))
      } else if (response?.status === 503 && data?.code === 'BUILDER_SAVE_INTERRUPTED') {
        setSaveInterrupted(true)
      } else setMessage(data?.error || L('Save failed.', 'ذخیره انجام نشد.'))
    } finally {
      // Let the preview hook queue the latest edits even after a failed save.
      setBusy(false)
    }
  }, [pageId, busy, uploading, L, refreshPreview, revision, conflict, beforeSave])

  async function restoreHistory(version: number): Promise<RestoreResult> {
    if (!revision || dirty || busy || uploading || conflict || tabConflict) return 'blocked'
    setBusy(true)
    try {
      const response = await fetch('/api/admin/history', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'builder:' + pageId, id: 1, version, expectedRevision: revision }),
      }).catch(() => null)
      if (response?.status === 409) return 'stale'
      if (!response?.ok) return 'error'
      // A committed restore must never leave the previous document editable, even if the reload fails.
      docRef.current = null
      setDoc(null)
      setSaveInterrupted(false)
      await load(true)
      return 'restored'
    } finally {
      setBusy(false)
    }
  }

  function resolveConflict(useSaved: boolean, merged?: BuilderDoc) {
    if (!conflict) return
    if (merged) onChange(merged, null)
    else if (useSaved) onChange(conflict.doc, null)
    setSaved(JSON.stringify(conflict.doc))
    setRevision(conflict.revision)
    setConflict(null)
    setMessage(merged ? L('Selected changes applied to your draft. Review before saving. Undo restores your edits.',
      'تغییرات انتخابی در پیش‌نویس اعمال شد. پیش از ذخیره آن را بررسی کنید. با بازگردانی می‌توانید ویرایش‌های خود را برگردانید.') :
      useSaved ? L('Saved version opened. Undo restores your edits.', 'نسخهٔ ذخیره‌شده باز شد. با بازگردانی می‌توانید ویرایش‌های خود را برگردانید.') :
      L('Draft kept. Review it before saving.', 'پیش‌نویس شما حفظ شد. پیش از ذخیره آن را بررسی کنید.'))
    if (!draftPushed.current && (useSaved || (merged && JSON.stringify(merged) === JSON.stringify(conflict.doc)))) refreshPreview()
  }

  const [gridBand, setGridBand] = useState<TrackPreview['band']>('desktop')
  const trackPreview = useMemo<TrackPreview>(() => ({
    viewportWidth: previewWidth, setViewportWidth: setPreviewWidth,
    device, switchDevice: setDevice, band: gridBand, switchBand: setGridBand,
    resize(groupId, widths, commit = false, band = device) {
      const current = selRef.current
      if (widths && (!current || current.kind === 'section')) return
      iframeRef.current?.contentWindow?.postMessage({
        source: 'happ-builder-editor', type: 'grid-preview', pageId, device: band, widths, commit,
        sectionId: current?.sectionId, columnId: current && current.kind !== 'section' ? current.columnId : undefined, groupId,
      }, window.location.origin)
    },
  }), [pageId, device, gridBand, setDevice, previewWidth])

  const sendMotion = useCallback((replay = false) => {
    iframeRef.current?.contentWindow?.postMessage({
      source: 'happ-builder-editor', type: 'motion', pageId, reduced: reduceMotion, replay,
    }, window.location.origin)
  }, [pageId, reduceMotion])
  useEffect(() => { sendMotion() }, [sendMotion])

  const sendSelection = useCallback(() => {
    const current = selRef.current
    const target = iframeRef.current?.contentWindow
    if (!target) return
    target.postMessage({
      source: 'happ-builder-editor',
      type: 'select',
      sectionId: current?.sectionId || null,
      columnId: current && current.kind !== 'section' ? current.columnId : null,
      widgetId: current?.kind === 'widget' ? current.widgetId : null,
    }, window.location.origin)
  }, [])

  // Clicks inside the preview iframe select elements in the editor; drops move or insert blocks.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== iframeRef.current?.contentWindow) return
      const data = event.data as {
        pageId?: string; source?: string; type?: string; sectionId?: string | null; columnId?: string | null; widgetId?: string | null
        fromId?: string | null; toId?: string | null; after?: number | boolean; index?: number; parent?: string | null
        widgetType?: string; columns?: number; key?: string; field?: string; shift?: boolean; sample?: string; cover?: string; specs?: unknown
      } | null
      if (!data || data.source !== 'happ-builder-preview' || data.pageId !== pageId) return
      if (data.type === 'edit-image') {
        if (typeof data.widgetId === 'string' && (data.index === undefined || Number.isInteger(data.index))) {
          canvasImage.current?.open(data.widgetId, data.index)
        }
        return
      }
      if (data.type === 'edit-text') {
        if (typeof data.widgetId === 'string' && typeof data.field === 'string') canvasText.current?.open(data.widgetId, data.field)
        return
      }
      if (data.type === 'pin-cover') {
        const current = selRef.current
        if (!data.cover) setPinCover(null)
        else if (current?.kind === 'widget' && current.widgetId === data.widgetId && typeof data.sample === 'string'
          && typeof data.cover === 'string' && data.cover.length <= 2048) {
          setPinCover({ widgetId: current.widgetId, sample: data.sample, src: safeSrc(data.cover) })
        }
        return
      }
      if (data.type === 'ready') {
        if (refreshPending.current) {
          // A write overtook the streamed HTML. Start a fresh document instead of
          // patching the router tree while the original frame is still hydrating.
          refreshPending.current = false
          previewReady.current = false
          setPreviewSrc(previewUrl(pageId, Date.now()))
        } else {
          previewReady.current = true
          if (typeof data.sample === 'string') setSpecs({ page: pageId, sample: data.sample, choices: specChoices(data.specs) })
          sendMotion()
          sendSelection()
        }
        return
      }
      if (data.type === 'key') {
        if (data.key === 's') void saveRef.current()
        else if (data.key === 'z' && !data.shift) undoRef.current()
        else if (data.key === 'y' || (data.key === 'z' && data.shift)) redoRef.current()
        return
      }
      const current = docRef.current
      if (!current) return
      const index = typeof data.index === 'number' && Number.isFinite(data.index) ? data.index : undefined
      const parent = typeof data.parent === 'string' || data.parent === null ? data.parent : undefined
      if (data.type === 'move-widget') {
        const { widgetId, sectionId, columnId } = data
        if (!widgetId || !sectionId || !columnId) return
        const source = locateWidget(current, widgetId)
        if (!source) return
        const result = moveWidget(current, source, { sectionId, columnId, index, parent })
        onChange(result.doc, result.sel)
        return
      }
      if (data.type === 'insert-widget') {
        const type = WIDGET_TYPES.find((entry) => entry === data.widgetType)
        if (!type) return
        if (data.sectionId && data.columnId && current.sections.some((section) => section.id === data.sectionId)) {
          const result = addWidget(current, data.sectionId, data.columnId, type, index, parent)
          onChange(result.doc, result.sel)
        } else {
          const created = addSectionOp(current, 1)
          const section = created.doc.sections[created.doc.sections.length - 1]
          const result = addWidget(created.doc, section.id, section.columns[0].id, type)
          onChange(result.doc, result.sel)
        }
        return
      }
      if (data.type === 'insert-section') {
        const columns = Math.min(4, Math.max(1, Number(data.columns) || 1))
        const result = insertSectionNear(current, columns, typeof data.toId === 'string' ? data.toId : null, !!data.after)
        onChange(result.doc, result.sel)
        return
      }
      if (data.type === 'move-section') {
        if (typeof data.fromId !== 'string' || typeof data.toId !== 'string') return
        onChange(moveSectionTo(current, data.fromId, data.toId, !!data.after), undefined, true)
        return
      }
      if (data.type !== 'select') return
      const sectionId = typeof data.sectionId === 'string' && data.sectionId ? data.sectionId : null
      const columnId = typeof data.columnId === 'string' && data.columnId ? data.columnId : null
      const widgetId = typeof data.widgetId === 'string' && data.widgetId ? data.widgetId : null
      if (widgetId && sectionId && columnId) {
        if (index !== undefined) canvasImage.current?.choose(widgetId, index)
        setSel({ kind: 'widget', sectionId, columnId, widgetId })
      }
      else if (sectionId && columnId) setSel({ kind: 'column', sectionId, columnId })
      else if (sectionId) setSel({ kind: 'section', sectionId })
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [sendSelection, sendMotion, onChange, pageId])

  // Tell the preview iframe that a palette item is being dragged from the editor.
  const setDragBridged = useCallback((next: DragState) => {
    setDrag(next)
    const target = iframeRef.current?.contentWindow
    if (!target) return
    const message = next?.kind === 'palette'
      ? { active: true, kind: 'widget', widgetType: next.type }
      : next?.kind === 'palette-section'
        ? { active: true, kind: 'section', columns: next.columns }
        : { active: false }
    target.postMessage({ source: 'happ-builder-editor', type: 'palette-drag', ...message }, window.location.origin)
  }, [])

  useEffect(() => { if (view === 'live') sendSelection() }, [sel, view, sendSelection])

  // Per-post / per-product layout choice (WordPress-style).
  useEffect(() => {
    if (!entity || !entryId) return
    void fetch(`/api/admin/builder/post-template?${entity}Id=${entryId}`, { cache: 'no-store' })
      .then((response) => response.json().then((data) => ({ ok: response.ok, data })))
      .then(({ ok, data }) => {
        if (ok) setPostTpl({ templateId: data.templateId || '', options: data.options || [] })
      })
      .catch(() => undefined)
  }, [entity, entryId])

  // The magazine's page styles, offered to an article template (layout.postStyle).
  const [postStyles, setPostStyles] = useState<LayoutOption[]>([])
  useEffect(() => {
    if (templateKind !== 'single-post') return
    void fetch('/api/admin/builder/post-template?options=post', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setPostStyles((data?.options || []).filter((option: LayoutOption) => option.group === 'style' || option.group === 'mystyle')))
      .catch(() => undefined)
  }, [templateKind])

  // Header / footer templates for the page-frame choice.
  useEffect(() => {
    if (templateKind === 'header' || templateKind === 'footer') return
    void fetch('/api/admin/theme-templates', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setChromeTemplates((data?.templates || []).filter((tpl: ChromeTemplate) => tpl.type === "header" || tpl.type === "footer")))
      .catch(() => undefined)
  }, [templateKind])

  const changePostTemplate = useCallback(async (templateId: string) => {
    if (!entity || !entryId) return
    setBusy(true)
    const response = await fetch('/api/admin/builder/post-template', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [`${entity}Id`]: entryId, templateId }),
    }).catch(() => null)
    if (response?.ok) {
      setPostTpl((previous) => (previous ? { ...previous, templateId } : previous))
      refreshPreview()
      setMessage(L('Layout updated.', 'قالب به‌روزرسانی شد.'))
    } else {
      const data = await response?.json().catch(() => null)
      setMessage(data?.error || L('Could not change the layout.', 'تغییر قالب ممکن نشد.'))
    }
    setBusy(false)
  }, [entity, entryId, L, refreshPreview])

  const saveRef = useRef(save)
  const undoRef = useRef(undo)
  const redoRef = useRef(redo)
  useEffect(() => { saveRef.current = save; undoRef.current = undo; redoRef.current = redo }, [save, undo, redo])

  const toolMenu = useRef<HTMLDetailsElement>(null)
  function togglePanel(side: 'left' | 'right', forceOpen = false) {
    const narrow = window.matchMedia('(max-width: 900px)').matches
    setPanels(current => ({
      ...current,
      ...(narrow ? { left: false, right: false } : {}),
      [side]: forceOpen || !current[side],
    }))
    closeToolMenu()
  }

  function closeToolMenu() {
    if (toolMenu.current?.open) {
      toolMenu.current.open = false
      toolMenu.current.querySelector('summary')?.focus()
    }
  }

  function currentSnapshot() {
    const current = docRef.current
    if (!current || refreshPending.current || !revision || live.state !== 'ready'
      || busy || uploading || conflict || tabConflict || (dirty && !live.comparisonVersion)) return null
    return { current, expected: {
      pageId, sample, audience: previewAudience, displayAt, revision, version: dirty ? live.comparisonVersion : '',
    } }
  }

  function reviewFrame() {
    const snapshot = currentSnapshot()
    return snapshot && reviewPreview(iframeRef.current, snapshot.current, snapshot.expected)
  }

  function canvasRoot(id: string) {
    const snapshot = currentSnapshot()
    if (snapshot && snapshot.current === doc) return editablePreviewRoot(iframeRef.current, snapshot.current, snapshot.expected, id)
  }

  function inspectReviewedWidget(widgetId: string) {
    const current = docRef.current
    const target = current && locateWidget(current, widgetId)
    if (!target || !reviewFrame()?.widgets.has(widgetId)) return false
    inspectLayer({ kind: 'widget', ...target })
    return true
  }

  function inspectLayer(target: Sel) {
    if (bulk.active) bulk.setActive(false)
    setSel(target)
    togglePanel('right', true)
    requestAnimationFrame(() => {
      const title = document.querySelector<HTMLElement>('.builder-inspector h2')
      if (title) { title.tabIndex = -1; title.focus() }
    })
  }

  const findLayer = useCallback(() => {
    if (docRef.current?.mode !== 'builder') return
    const narrow = window.matchMedia('(max-width: 900px)').matches
    if (toolMenu.current) toolMenu.current.open = false
    setPanels(current => ({ left: true, right: !narrow && current.right }))
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.builder-panel [data-layer-search] input')?.focus())
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || showTemplates || showKit) return
      if (event.target instanceof Element && event.target.closest('dialog.mcl-dialog')) {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') event.preventDefault()
        return
      }
      if (event.target instanceof Element && event.target.closest('[data-preview-compare-dialog],[data-preview-review-dialog],[data-preview-time-dialog],[data-canvas-dialog],[data-layer-reviews-dialog]')) return
      if (event.key === 'Escape' && !event.isComposing && toolMenu.current?.open
        && event.target instanceof Node && toolMenu.current.contains(event.target)) {
        event.preventDefault()
        closeToolMenu()
        return
      }
      if (!isTyping(event.target)) {
        const command = bulk.active ? null : layerShortcut(event)
        if (command && runLayerCommand(command)) { event.preventDefault(); return }
        if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.isComposing
          && !event.repeat && event.code === 'KeyF' && docRef.current?.mode === 'builder') {
          event.preventDefault()
          findLayer()
          return
        }
      }
      if (!(event.ctrlKey || event.metaKey)) return
      const key = event.key.toLowerCase()
      if (key === 's') { event.preventDefault(); void save(); return }
      // Inside text fields Ctrl+Z is the field's own undo.
      const layerCheckbox = bulk.active && event.target instanceof HTMLInputElement
        && event.target.matches('.bld-bulk-layer-choice input[type="checkbox"]')
      if (!layerCheckbox && isTyping(event.target)) return
      if (key === 'z' && !event.shiftKey) { event.preventDefault(); undo() }
      else if (key === 'y' || (key === 'z' && event.shiftKey)) { event.preventDefault(); redo() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save, undo, redo, showTemplates, showKit, runLayerCommand, findLayer, bulk.active])

  useEffect(() => {
    const onBefore = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener('beforeunload', onBefore)
    return () => window.removeEventListener('beforeunload', onBefore)
  }, [dirty])

  const handleAddWidget = (type: WidgetType) => {
    if (!doc) return
    let target: { sectionId: string; columnId: string } | null = null
    if (sel?.kind === 'widget' || sel?.kind === 'column') target = { sectionId: sel.sectionId, columnId: sel.columnId }
    else if (sel?.kind === 'section') {
      const section = doc.sections.find((item) => item.id === sel.sectionId)
      if (section?.columns[0]) target = { sectionId: section.id, columnId: section.columns[0].id }
    }
    if (!target) {
      const last = doc.sections[doc.sections.length - 1]
      if (last?.columns[0]) target = { sectionId: last.id, columnId: last.columns[0].id }
      else {
        const created = addSectionOp(doc, 1)
        const column = created.doc.sections[created.doc.sections.length - 1].columns[0]
        onChange(created.doc, created.sel)
        const result = addWidget(created.doc, created.doc.sections[created.doc.sections.length - 1].id, column.id, type)
        onChange(result.doc, result.sel)
        return
      }
    }
    const result = addWidget(doc, target.sectionId, target.columnId, type)
    onChange(result.doc, result.sel)
  }

  const handleDropWidget = (to: { sectionId: string; columnId: string; index?: number }) => {
    if (!doc || !drag) return
    if (drag.kind === 'widget') {
      const result = moveWidget(doc, drag.ref, to)
      onChange(result.doc, result.sel)
    } else if (drag.kind === 'palette') {
      const result = addWidget(doc, to.sectionId, to.columnId, drag.type, to.index)
      onChange(result.doc, result.sel)
    }
    setDrag(null)
  }

  const handleDropSection = (toId: string) => {
    if (!doc || !drag) return
    if (drag.kind === 'section') onChange(moveSection(doc, drag.sectionId, toId), sel || undefined, true)
    else if (drag.kind === 'palette-section') { const result = insertSectionAt(doc, drag.columns, toId); onChange(result.doc, result.sel) }
    setDrag(null)
  }

  const handleDropEmptyCanvas = () => {
    if (!doc || !drag) return
    if (drag.kind === 'palette') {
      const created = addSectionOp(doc, 1)
      const section = created.doc.sections[created.doc.sections.length - 1]
      const column = section.columns[0]
      const result = addWidget(created.doc, section.id, column.id, drag.type)
      onChange(result.doc, result.sel)
    } else if (drag.kind === 'palette-section') {
      const result = insertSectionAt(doc, drag.columns, null)
      onChange(result.doc, result.sel)
    }
    setDrag(null)
  }

  const duplicateSelection = () => runLayerCommand('duplicate')

  const removeSelection = () => {
    if (!doc || !sel) return
    if (sel.kind === 'widget') onChange(removeWidget(doc, { sectionId: sel.sectionId, columnId: sel.columnId, widgetId: sel.widgetId }), { kind: 'column', sectionId: sel.sectionId, columnId: sel.columnId })
    else if (sel.kind === 'section') { onChange(removeSection(doc, sel.sectionId), null); setSel(null) }
    else if (sel.kind === 'column') { onChange(removeColumn(doc, sel.sectionId, sel.columnId), { kind: 'section', sectionId: sel.sectionId }) }
  }

  const back = backTarget(pageId)
  if (loading || !doc) {
    return <div className="builder-workspace"><div className="card">{message || L('Loading builder…', 'بارگذاری صفحه‌ساز…')}</div>{message && <button className="btn btn-ghost" onClick={() => void load()}>{L('Retry', 'تلاش دوباره')}</button>}</div>
  }

  const title = fa ? meta?.title : meta?.titleEn
  const setMode = (mode: BuilderDoc['mode']) => {
    if (mode === doc.mode) return
    if (mode === 'code') bulk.setActive(false)
    onChange({ ...doc, mode }, sel)
  }
  const setChrome = (part: 'header' | 'footer', value: string) => {
    const layout = { ...doc.layout, header: doc.layout?.header ?? 'default', footer: doc.layout?.footer ?? 'default', [part]: value }
    onChange({ ...doc, layout: layout as BuilderDoc['layout'] }, sel)
  }
  const chromeSelect = (part: 'header' | 'footer') => <select value={doc.layout?.[part] ?? 'default'} onChange={(event) => setChrome(part, event.target.value)}>
    <option value="default">{part === 'header' ? L('Site header (auto)', 'هدر سایت (خودکار)') : L('Site footer (auto)', 'فوتر سایت (خودکار)')}</option>
    <option value="none">{part === 'header' ? L('No header', 'بدون هدر') : L('No footer', 'بدون فوتر')}</option>
    {chromeTemplates.filter((tpl) => tpl.type === part).map((tpl) => <option key={tpl.id} value={tpl.id}>{L(tpl.nameEn || tpl.name, tpl.name)}{tpl.status !== 'published' ? L(' (draft)', ' (پیش‌نویس)') : ''}</option>)}
  </select>
  const showChrome = doc.mode === 'builder' && templateKind !== 'header' && templateKind !== 'footer' && templateKind !== 'surface'
  // An article template wears one of the magazine's page styles on its header and reading column (layout.postStyle).
  const setPostStyle = (value: string) => {
    const { postStyle: _previous, ...rest } = doc.layout || { header: 'default', footer: 'default' }
    void _previous
    onChange({ ...doc, layout: { header: rest.header ?? 'default', footer: rest.footer ?? 'default', ...(value ? { postStyle: value } : {}) } }, sel)
  }

  return <BulkSelectionContext.Provider value={bulk}><div className="builder-workspace">
    <datalist id="bld-product-specs">
      {view === 'live' && specs?.page === pageId && specs.sample === sample &&
        specs.choices.map(option => <option key={option.key} value={option.key} label={option.label} />)}
    </datalist>
    <header className="builder-head">
      <div>
        <Link href={back.href} className="muted text-sm">← {L(...back.label)}</Link>
        <h1>{L('Page builder', 'صفحه‌ساز')}</h1>
        <p>
          <b>{title || pageId}</b>
          {pagePath && <span className="muted"> · <span dir="ltr" className="mono">{pagePath}</span></span>}
          {dirty && <span className="bld-dirty">{L(' · unsaved changes', ' · تغییرات ذخیره‌نشده')}</span>}
        </p>
      </div>
      <div className="builder-head-actions"><span className={`bld-sync is-${live.state}`} role="status">{tabConflict ? L('Previewing the saved version', 'نمایش نسخهٔ ذخیره‌شده') : conflict && !revision ? L('Review the draft before previewing it.', 'برای پیش‌نمایش، نسخه را انتخاب کنید.') : live.state === 'syncing' ? 'همگام‌سازی پیش‌نمایش…' : live.state === 'error' ? 'پیش‌نمایش همگام نیست' : 'پیش‌نمایش همگام است'}</span>
        <AiLauncherSlot />
        <button type="button" className="btn btn-ghost" aria-pressed={showAi} onClick={() => setShowAi(value => !value)}>دستیار طراحی</button><button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy || uploading || !!conflict || !dirty}>
          {busy ? L('Saving…', 'در حال ذخیره…') : uploading ? L('Uploading…', 'در حال بارگذاری…') : dirty ? meta?.status === 'DRAFT' ? L('Save draft', 'ذخیره پیش‌نویس') : L('Save', 'ذخیره') : L('Saved ✓', 'ذخیره شد ✓')}
        </button><details className="bld-tool-menu" ref={toolMenu}><summary>ابزارها و تنظیمات</summary><div className="bld-tool-content">
        <div className="bld-modes" role="tablist">
          <button type="button" role="tab" aria-selected={doc.mode === 'builder'} className={doc.mode === 'builder' ? 'is-selected' : ''} onClick={() => setMode('builder')}>{L('Builder', 'صفحه‌ساز')}</button>
          <button type="button" role="tab" aria-selected={doc.mode === 'code'} className={doc.mode === 'code' ? 'is-selected' : ''} onClick={() => setMode('code')}>{L('Code', 'کد')}</button>
        </div>
        {doc.mode === 'builder' && (
          <div className="bld-modes bld-views" role="tablist">
            <button type="button" role="tab" aria-selected={view === 'live'} className={view === 'live' ? 'is-selected' : ''} onClick={() => setView('live')}>{L('Live preview', 'پیش‌نمایش زنده')}</button>
            <button type="button" role="tab" aria-selected={view === 'structure'} className={view === 'structure' ? 'is-selected' : ''} onClick={() => setView('structure')}>{L('Structure', 'ساختار')}</button>
          </div>
        )}
        <button
          type="button"
          className={`btn btn-ghost${panels.left ? '' : ' is-on'}`}
          aria-label={L('Toggle blocks panel', 'نمایش/مخفی‌کردن پنل بلوک‌ها')}
          title={L('Toggle blocks panel', 'نمایش/مخفی‌کردن پنل بلوک‌ها')}
          aria-expanded={panels.left}
          onClick={() => togglePanel('left')}
        >{L('◦ Blocks', '◦ بلوک‌ها')}</button>
        {doc.mode === 'builder' && <button type="button" className="btn btn-ghost btn-sm"
          aria-keyshortcuts="Alt+Shift+F" title="Alt+Shift+F" onClick={findLayer}>
          {L('Find a layer', 'یافتن لایه')}
        </button>}
        <button
          type="button"
          className={`btn btn-ghost${panels.right ? '' : ' is-on'}`}
          aria-label={L('Toggle settings panel', 'نمایش/مخفی‌کردن پنل تنظیمات')}
          title={L('Toggle settings panel', 'نمایش/مخفی‌کردن پنل تنظیمات')}
          aria-expanded={panels.right}
          onClick={() => togglePanel('right')}
        >{L('◧ Settings', '◧ تنظیمات')}</button>
        {bulk.active && <button type="button" className="btn btn-ghost btn-sm" aria-expanded={panels.right}
          onClick={() => togglePanel('right', true)}>
          {L('Open batch actions', 'اقدام‌های ویرایش گروهی')}
        </button>}
        {templateKind === 'single-post' && doc.mode === 'builder' && postStyles.length > 0 && (
          <label className="bld-post-tpl" title={L('The magazine page style this article template wears', 'استایل صفحهٔ نوشته‌ای که این قالب می‌پوشد')}>
            <span>{L('Article style', 'استایل نوشته')}</span>
            <select value={doc.layout?.postStyle || ''} onChange={(event) => setPostStyle(event.target.value)}>
              <option value="">{L('Plain', 'ساده (بدون استایل)')}</option>
              {(['style', 'mystyle'] as const).map((group) => <optgroup key={group} label={group === 'style' ? L('Article styles', 'استایل‌های آماده') : L('My styles', 'استایل‌های من')}>
                {postStyles.filter((option) => option.group === group).map((option) => <option key={option.id} value={option.id}>{L(option.en, option.fa)}</option>)}
              </optgroup>)}
            </select>
          </label>
        )}
        {showChrome && (
          <>
            <label className="bld-post-tpl" title={L('Header of this page', 'هدر این صفحه')}><span>{L('Header', 'هدر')}</span>{chromeSelect('header')}</label>
            <label className="bld-post-tpl" title={L('Footer of this page', 'فوتر این صفحه')}><span>{L('Footer', 'فوتر')}</span>{chromeSelect('footer')}</label>
          </>
        )}
        {postTpl && (
          <label className="bld-post-tpl">
            <span>{entity === 'product' ? L('Product layout', 'قالب محصول') : L('Post layout', 'قالب مقاله')}</span>
            <select value={postTpl.templateId} disabled={busy} onChange={(event) => void changePostTemplate(event.target.value)}>
              <option value="">{L('Automatic (theme rules)', 'خودکار (طبق شرط‌ها)')}</option>
              {(['style', 'mystyle', 'theme', 'builtin', 'mine'] as const).map((group) => {
                const list = postTpl.options.filter((option) => option.group === group)
                if (!list.length) return null
                return <optgroup key={group} label={group === 'style' ? L('Article styles', 'استایل‌های نوشته') : group === 'mystyle' ? L('My styles', 'استایل‌های من') : group === 'theme' ? L('Theme templates', 'قالب‌های سازنده') : group === 'builtin' ? L('Built-in', 'آماده') : L('My saved templates', 'قالب‌های ذخیره‌شده')}>
                  {list.map((option) => <option key={option.id} value={option.id}>{L(option.en, option.fa)}{option.status === 'draft' ? L(' (draft)', ' (پیش‌نویس)') : ''}</option>)}
                </optgroup>
              })}
            </select>
          </label>
        )}
        <button type="button" className="btn btn-ghost" onClick={undo} disabled={!past.length} title="Ctrl+Z">{L('Undo', 'بازگردانی')}</button>
        <button type="button" className="btn btn-ghost" onClick={redo} disabled={!future.length} title="Ctrl+Shift+Z">{L('Redo', 'دوباره')}</button>
        <button type="button" className="btn btn-ghost" onClick={() => setShowTemplates(true)}>{L('Templates', 'قالب‌ها')}</button>
        <button type="button" className="btn btn-ghost" onClick={() => setShowKit(true)}>{L('Global kit', 'کیت سراسری')}</button>
        {meta && pagePath && <Link className="btn btn-ghost" href={meta.status === 'DRAFT' ? sampleFrame : pagePath} target="_blank">{meta.status === 'DRAFT' ? L('Private preview ↗', 'پیش‌نمایش خصوصی ↗') : L('Open page ↗', 'نمایش صفحه ↗')}</Link>}
        {meta?.status && /^\d+$/.test(pageId) && <Link className="btn btn-ghost" href={`/admin/pages?edit=${pageId}`}>{L('Publication & page settings', 'انتشار و تنظیمات صفحه')}</Link>}
        <Link className="btn btn-ghost" href={`/admin/history?type=${encodeURIComponent(`builder:${pageId}`)}&id=1`} title={L('Every saved version of this design; an earlier one can be put back', 'هر نسخهٔ ذخیره‌شدهٔ این طرح؛ می‌توانید نسخهٔ قبلی را برگردانید')}>{L('History', 'تاریخچه')}</Link>
        {layer && sel && !bulk.active && <LayerTools {...layerTools}
          layer={sel.kind === 'section' ? L('Section', 'بخش') : sel.kind === 'column' ? L('Column', 'ستون') : L('Block', 'بلوک')}
          L={L} canCopy={!!layer.advanced} canDuplicate={layer.canDuplicate !== false} visibility={layer.visibility} />}

      </div></details></div>
    </header>
    {conflict && <DraftRecovery local={doc} remote={conflict.doc} busy={busy || uploading} L={L}
      layoutName={(key, value) => {
        if (key === 'postStyle') {
          if (templateKind !== 'single-post') return null
          if (!value) return L('Plain', 'ساده')
          const style = postStyles.find(item => item.id === value)
          return style ? L(style.en, style.fa) : value
        }
        if (!showChrome) return null
        if (!value || value === 'default') return L('Site default', 'پیش‌فرض سایت')
        if (value === 'none') return L('Hidden', 'بدون نمایش')
        const template = chromeTemplates.find(item => item.type === key && item.id === value)
        return template ? L(template.nameEn || template.name, template.name) : value
      }}
      savedPreview={tabConflict ? sampleFrame : `${sampleFrame}&savedOnly=1`}
      onMerge={merged => resolveConflict(false, merged)} onUseRemote={() => resolveConflict(true)} onKeepLocal={() => resolveConflict(false)} />}
    {message && <p role="status" className="builder-status">{message}</p>}
    {saveInterrupted && dirty && !conflict && !tabConflict && <p role="alert" className="builder-status" data-save-interrupted="">
      {L('Save could not be confirmed. Review the current edits before trying again.', 'ذخیرهٔ طرح تأیید نشد. پیش از تلاش دوباره، تغییرات فعلی را بررسی کنید.')}
      {' '}<button type="button" className="btn btn-ghost btn-sm" disabled={busy || uploading} onClick={() => void save()}>
        {L('Retry saving current edits', 'ذخیرهٔ دوبارهٔ تغییرات فعلی')}
      </button>
    </p>}
    {tabConflict && <p className="builder-status" role="alert">
      {L('Another window changed your draft. Preview shows only the saved design. Automatic updates are paused to protect the other draft.',
        'پیش‌نویس شما در پنجرهٔ دیگری تغییر کرد. پیش‌نمایش فقط طرح ذخیره‌شده را نشان می‌دهد. برای حفظ پیش‌نویس دیگر، همگام‌سازی خودکار متوقف شد.')}
      {!dirty && <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.location.reload()}>{L('Review draft', 'بررسی پیش‌نویس')}</button>}
    </p>}
    {!tabConflict && live.error && <p className="builder-status" role="alert">{live.error} <button type="button" className="btn btn-ghost btn-sm" onClick={live.retry}>تلاش دوبارهٔ پیش‌نمایش</button></p>}
    {showAi && <AiDesignPanel key={aiBrief?.expires || 'manual'} initialInstruction={aiBrief ? workspaceInstruction(aiBrief.instruction, aiBrief.source) : ''} pageId={pageId} doc={doc} close={() => setShowAi(false)} apply={next => onChange(next, null)} />}
    {meta?.status === 'DRAFT' && <p className="builder-status">{templateKind ? <>این قالب پیش‌نویس است؛ ذخیرهٔ طرح آن را منتشر نمی‌کند. <Link href="/admin/theme-builder">انتشار و شرط‌های نمایش</Link></> : L('This page is private. Saving the design keeps it a draft; review and publish it in Publication & page settings.', 'این صفحه پیش‌نویس است و عمومی نیست. ذخیرهٔ طرح آن را منتشر نمی‌کند؛ انتشار نهایی از «انتشار و تنظیمات صفحه» انجام می‌شود.')}</p>}
    {(meta?.status === 'PUBLISHED' || !!entry || pageId === 'home' || pageId === 'blog') && <p className="builder-status">ذخیرهٔ طرحِ محتوای منتشرشده، نمایش آن را به‌روز می‌کند. برای بررسی جداگانه ابتدا یک قالب پیش‌نویس بسازید.</p>}
    <div className={`builder-grid${panels.left ? '' : ' is-left-hidden'}${panels.right ? '' : ' is-right-hidden'}`}>
      {doc.mode === 'builder'
        ? <Palette
            onLayerMove={onChange}
            transfer={!bulk.active && <LayerTransfer {...{ doc, sel, L, pageId, onChange, docRef, selRef, draftVersion, dirty, revision }}
              disabled={busy || uploading || !!conflict || tabConflict} ready={live.state === 'ready'} />}
            doc={doc} sel={sel} L={L} drag={drag} setDrag={setDragBridged}
            pageId={pageId}
            onSelect={setSel}
            onAddSection={(count) => { const result = addSectionOp(doc, count); onChange(result.doc, result.sel) }}
            onAddWidget={handleAddWidget}
            onDropWidget={handleDropWidget}
            onDropSection={handleDropSection}
          />
        : <aside className="builder-panel">
            <h2>{L('Page code', 'کد صفحه')}</h2>
            <p className="muted text-sm">{L('Custom HTML/CSS replaces the builder canvas below. JavaScript requires advanced mode.', 'HTML/CSS سفارشی جای بوم صفحه‌ساز را می‌گیرد. جاوااسکریپت نیازمند حالت پیشرفته است.')}</p>
            <div className="bld-group">
              <h3>{L('Backup', 'پشتیبان')}</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange({ ...doc, mode: 'builder' }, sel)}>{L('Back to builder canvas', 'بازگشت به بوم صفحه‌ساز')}</button>
            </div>
          </aside>}

      {doc.mode === 'builder'
        ? (view === 'live'
            ? (
              <div className="bld-preview-wrap">
                <div className="bld-preview-bar">
                  <span>{L('Click to select, drag to move or double-click text or an image to edit.', 'برای انتخاب کلیک کنید، برای جابه‌جایی بکشید و برای ویرایش متن یا تصویر دوبار کلیک کنید.')}</span>
                  <div className="bld-preview-tools">
                    <div className="bld-modes bld-devices" role="tablist" aria-label={L('Preview width', 'عرض پیش‌نمایش')}>
                      {(['desktop', 'tablet', 'mobile'] as Device[]).map((entry) => <button
                        key={entry}
                        type="button"
                        role="tab"
                        aria-selected={device === entry}
                        className={device === entry ? 'is-selected' : ''}
                        onClick={() => setDevice(entry)}
                      >{entry === 'desktop' ? L('Desktop', 'دسکتاپ') : entry === 'tablet' ? L('Tablet', 'تبلت') : L('Mobile', 'موبایل')}</button>)}
                    </div>
                    <label className="bld-preview-audience">
                      <span>{L('View as', 'نمایش برای')}</span>
                      <select className="select" data-preview-audience="" value={previewAudience}
                        onChange={event => setPreviewAudience(event.currentTarget.value as DisplayAudience | '')}>
                        <option value="">{L('Actual viewer', 'بازدیدکنندهٔ فعلی')}</option>
                        <option value="guest">{L('Guest', 'مهمان')}</option>
                        <option value="logged-in">{L('Signed-in user', 'کاربر واردشده')}</option>
                        <option value="member">{L('VIP member', 'عضو ویژه')}</option>
                      </select>
                    </label>
                    <CanvasText ref={canvasText} doc={doc} selection={sel} blocked={bulk.active || showKit || showTemplates}
                      rootFor={canvasRoot}
                      onChange={onChange} notice={setMessage} L={L} />
                    <CanvasImage ref={canvasImage} pageId={pageId} doc={doc} selection={sel} blocked={bulk.active || showKit || showTemplates}
                      rootFor={canvasRoot}
                      onChange={onChange} notice={setMessage} L={L} />
                    <PreviewTime doc={doc} value={displayAt} onChange={setDisplayAt} L={L} />
                    <PreviewReview key={previewAudience + displayAt} pageId={pageId} L={L} read={() => reviewFrame()?.report ?? null} select={inspectReviewedWidget} />
                    <LayerReviews key={pageId} pageId={pageId} doc={doc} selection={sel} select={inspectLayer} fa={fa} L={L} revision={revision}
                      pending={dirty || busy || !!conflict || !!tabConflict} />
                    <PreviewComparison pageId={pageId} sample={sample} audience={previewAudience} displayAt={displayAt} width={previewWidth} L={L}
                      revision={conflict?.revision ?? revision} version={dirty && !conflict && !uploading ? live.comparisonVersion : ''}
                      canRestore={!dirty && !busy && !uploading && !conflict && !tabConflict} restoring={busy} onRestore={restoreHistory} />
                    <button type="button" className="btn btn-ghost btn-sm" data-motion-preview="reduce" aria-pressed={reduceMotion}
                      onClick={toggleMotion}>{L('Reduce motion', 'کاهش حرکت')}</button>
                    <button type="button" className="btn btn-ghost btn-sm" data-motion-preview="replay" disabled={reduceMotion}
                      onClick={() => sendMotion(true)}>{L('Replay motion', 'پخش دوباره')}</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={refreshPreview}>{L('Refresh', 'تازه‌سازی')}</button>
                  </div>
                </div>
                {(templateKind === 'archive' || templateKind === 'search') && <PreviewSampleFields
                  type={templateKind} options={meta?.archiveOptions ?? []} value={sample} onChange={setSample} L={L} />}
                {meta?.browse && <PreviewSampleFields
                  type="browse" options={[]} value={sample} onChange={setSample} L={L} />}
                {meta?.sampleLookup && meta.detailOptions && isDetailTemplate(templateKind) && (templateKind !== 'surface' || meta.detailOptions.length >= 40)
                  ? <ScopedSampleFields key={pageId} pageId={pageId} type={templateKind} options={meta.detailOptions} L={L}
                    selected={sample ? selectedExample : undefined}
                    onChange={item => setSampleChoice({ key: item?.key ?? '', item })} />
                  : meta?.detailOptions && isDetailTemplate(templateKind) && <PreviewSampleFields
                  type={templateKind} options={meta.detailOptions} value={sample} onChange={setSample} L={L} />}
                <LivePreviewFrame device={device} width={previewWidth} onWidth={setPreviewWidth} L={L}
                  src={frameSrc} frameRef={iframeRef} title={L('Live preview', 'پیش‌نمایش زنده')} />
              </div>
            )
            : (
              <Canvas
                doc={doc} sel={sel} L={L} drag={drag} setDrag={setDragBridged}
                onSelect={setSel}
                onDropWidget={handleDropWidget}
                onDropSection={handleDropSection}
                onDropEmpty={handleDropEmptyCanvas}
              />
            )
          )
        : <CodePane doc={doc} L={L} onChange={(next) => onChange(next, sel, false)} />}

      <GridPreviewContext.Provider value={trackPreview}>
        {bulk.active ? <BulkToolbar doc={doc} selected={bulk.selected} L={L}
          onAction={applyBatch} onReadStyle={readBatchStyle} onExit={() => bulk.setActive(false)} /> : <Inspector
          pageId={pageId}
          surface={meta?.surface}
          doc={doc} sel={sel} fa={fa} L={L}
          pinCover={view === 'live' && sel?.kind === 'widget' && pinCover?.widgetId === sel.widgetId && pinCover.sample === sample ? pinCover.src : undefined}
          onBusy={setUploading}
          onChange={onChange}
          onDuplicate={duplicateSelection}
          onRemove={removeSelection}
        />}
      </GridPreviewContext.Provider>
    </div>
    <KitPanel open={showKit} L={L} onClose={() => setShowKit(false)} onSaved={setMessage} />
    <TemplatesPanel
      open={showTemplates}
      pageId={pageId}
      currentDoc={doc}
      L={L}
      postTemplateId={postTpl?.templateId ?? null}
      onSetTemplate={isPost && postId ? changePostTemplate : undefined}
      onClose={() => setShowTemplates(false)}
      onInsert={(sections) => { const result = insertSections(doc, sections); onChange(result.doc, result.sel) }}
      onNotice={setMessage}
    />
  </div></BulkSelectionContext.Provider>
}
