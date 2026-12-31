'use client'

import { useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react'
import { LibraryDialog } from '@/components/media/LibraryPicker'
import SiteImage from '@/components/media/SiteImage'
import type { LibraryAsset } from '@/modules/media/domain/library'
import { BUILDER_DOC_LIMIT, BUILDER_ITEM_TEXT_LIMIT, type BuilderDoc, type BuilderWidget } from '@/modules/site/domain/builder'
import { canvasImage, canvasImages, canvasImageUrl, replaceCanvasImage, type CanvasPhoto } from '@/modules/site/domain/builder-canvas-image'
import PhotoFocusField from './PhotoFocusField'
import { getWidget, locateWidget, patchWidget, type Sel, type WidgetRef } from './state'
import './canvas-image.css'

type L = (en: string, fa: string) => string
export type CanvasImageHandle = { open: (id: string, index?: number) => void; choose: (id: string, index: number) => void }
type Target = {
  ref: WidgetRef; widget: BuilderWidget; root: HTMLElement; marker: HTMLElement
  image: CanvasPhoto
}
type Props = {
  ref: Ref<CanvasImageHandle>; pageId: string; doc: BuilderDoc; selection: Sel | null; blocked: boolean
  rootFor: (id: string) => HTMLElement | undefined
  onChange: (doc: BuilderDoc, sel: Sel) => void
  notice: (text: string) => void; L: L
}

function pickTarget(doc: BuilderDoc, id: string, root?: HTMLElement, index?: number): Target | undefined {
  const ref = locateWidget(doc, id)
  const widget = ref && getWidget(doc, ref)
  if (widget?.type === 'slides' && index === undefined) {
    const raw = root?.querySelector<HTMLElement>('.br-sld.is-on[data-bld-image], .br-sld.is-on > img[data-bld-image]')?.dataset.bldImage
    if (!raw || !/^(0|[1-9]\d?)$/.test(raw)) return
    index = Number(raw)
  }
  const image = canvasImage(widget, index)
  if (!root || !ref || !widget || !image) return
  const markers = root.querySelectorAll<HTMLElement>('[data-bld-image="' + (index ?? '') + '"]')
  const marker = markers[0]
  if (markers.length !== 1 || marker.closest('[data-bid]') !== root || !marker.getClientRects().length) return
  if (marker.closest('[inert],[aria-hidden="true"]')) return
  if (image.row?.type === 'slides') {
    const slide = marker.closest('.br-sld.is-on')
    if (!slide) return
    const { width, height } = slide.getBoundingClientRect()
    if (width && height) image.row.ratio = width + ' / ' + height
  }
  if (image.src) {
    // Library thumbnails can use a resized derivative.
    const original = widget.type === 'gallery' ? marker.closest('.br-gallery > a')?.getAttribute('href')
      : widget.type === 'filter-gallery' ? marker.dataset.bldOriginal : marker.getAttribute('src')
    if (!marker.matches('img') || original !== image.src) return
    if (image.altLimit && marker.getAttribute('alt') !== image.alt) return
  } else if (!marker.matches(widget.type === 'hero' ? '.br-hero' : widget.type === 'slides' ? '.br-sld.is-on' : '.br-img-ph')) return
  return { ref, widget, image, root, marker }
}

type Commit = (url: string, alt?: string, focus?: string) => string | undefined

type SelectionProps = {
  asset: LibraryAsset; image: Target['image']; pageId: string; commit: Commit; L: L
}

export function CanvasImageSelection(props: SelectionProps) {
  const { asset, image, L } = props
  if (asset.kind !== 'image' || asset.archivedAt || asset.id.startsWith('connected:') || !canvasImageUrl(asset.url)) {
    return <p role="alert">{L('Choose an active image from this site.', 'یک تصویر فعال از کتابخانهٔ سایت انتخاب کنید.')}</p>
  }
  if (image.row && asset.url.length > BUILDER_ITEM_TEXT_LIMIT) {
    return <p role="alert">{L('The image address is too long for a row.', 'نشانی تصویر برای ذخیره در ردیف طولانی است.')}</p>
  }
  return <PictureEditor {...props} />
}

function PictureEditor({ asset, image, pageId, commit, L }: SelectionProps) {
  const [draftAlt, setAlt] = useState<string>()
  const [draftFocus, setFocus] = useState<string>()
  const alt = draftAlt ?? image.alt
  const focus = draftFocus ?? image.row?.focus
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const latest = useRef(commit)
  useLayoutEffect(() => { latest.current = commit }, [commit])
  useLayoutEffect(() => {
    // Below the library grid on phones, bring the selected file into reach.
    if (window.matchMedia('(max-width: 800px)').matches) {
      panel.current?.focus({ preventScroll: true })
      panel.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
    return () => request.current?.abort()
  }, [])

  const editedAlt = draftAlt !== undefined && draftAlt.trim() !== image.alt ? draftAlt : undefined
  const changed = image.src !== asset.url || editedAlt !== undefined || focus !== image.row?.focus

  async function apply() {
    if (request.current || !changed) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/admin/page-builder', {
        method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'canvas-image', pageId, assetId: asset.id, revision: asset.revision }),
      })
      if (response.status === 403) {
        setError(L('Check your page and library access.', 'دسترسی به صفحه و کتابخانه را بررسی کنید.'))
        return
      }
      if (response.status >= 500) throw new Error()
      const url = response.ok && (await response.json()).url
      if (controller.signal.aborted) return
      if (url !== asset.url) {
        setError(L('The file changed or is unavailable. Reopen the library.', 'فایل تغییر کرده یا در دسترس نیست. کتابخانه را دوباره باز کنید.'))
        return
      }
      const message = latest.current(url, editedAlt, focus)
      if (message) setError(message)
    } catch {
      if (!controller.signal.aborted) setError(L('Could not verify the file. Try again.', 'بررسی فایل انجام نشد. دوباره تلاش کنید.'))
    } finally {
      request.current = null
      setBusy(false)
    }
  }

  return <div ref={panel} tabIndex={-1} role="group" aria-label={L('Selected image', 'تصویر انتخابی')}
    className="bld-canvas-image" data-canvas-image-selection="">
    {image.row && <span>{L('Picture ', 'تصویر ')}{(image.row.index + 1).toLocaleString(L('en-US', 'fa-IR'))}</span>}
    <SiteImage source={asset.url} requestWidth={480} alt={asset.alt}
      data-canvas-crop={image.row?.type} style={image.row ? { objectPosition: focus || 'center', aspectRatio: image.row.ratio } : undefined} />
    {image.row && <PhotoFocusField value={focus ?? ''} onChange={setFocus} disabled={busy} L={L} />}
    <strong><bdi>{asset.name}</bdi></strong>
    {image.altLimit ? <>
      <label>{L('Alt text for this block', 'متن جایگزین این بلوک')}
        <input className="input" dir="auto" data-canvas-image-alt="" value={alt} disabled={busy}
          maxLength={image.altLimit} onChange={event => setAlt(event.currentTarget.value)} />
      </label>
      {asset.alt && asset.alt !== alt && asset.alt.length <= image.altLimit &&
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setAlt(asset.alt)}>
          {L('Use library alt text', 'استفاده از متن جایگزین کتابخانه')}
        </button>}
    </> : <p>{image.row?.type === 'slides'
      ? L('The slide background is decorative.', 'تصویر پس‌زمینهٔ اسلاید تزئینی است.')
      : L('Alt text stays linked to the current entry.', 'متن جایگزین از محتوای پویا خوانده می‌شود.')}</p>}
    <button className="btn btn-primary" data-canvas-image-apply="" type="button" disabled={!changed || busy} onClick={apply}>
      {busy ? L('Checking file…', 'در حال بررسی فایل…') : L('Apply to this block', 'اعمال روی این بلوک')}
    </button>
    {error && <p role="alert">{error}</p>}
  </div>
}

export default function CanvasImage({ ref, pageId, doc, selection, blocked, rootFor, onChange, notice, L }: Props) {
  const [target, setTarget] = useState<Target>()
  const selected = selection?.kind === 'widget' ? selection : null
  const widget = selected && getWidget(doc, selected)
  const pictures = useMemo(() => canvasImages(widget), [widget])
  const [choice, setChoice] = useState<{ widget: BuilderWidget; index: number }>()
  const current = (choice?.widget === widget && pictures.find(picture => picture.row?.index === choice?.index)) || pictures[0]
  const stale = L('The preview changed. Reopen the image after it syncs.', 'پیش‌نمایش تغییر کرده است. پس از همگام‌سازی، تصویر را دوباره باز کنید.')
  function open(id: string, index?: number) {
    if (blocked || target || document.querySelector('dialog[open]')) return
    const next = pickTarget(doc, id, rootFor(id), index)
    if (!next) return notice(stale)
    next.marker.closest('.br-slides')?.dispatchEvent(new Event('bld-pause-edit'))
    if (index !== undefined) setChoice({ widget: next.widget, index })
    setTarget(next)
  }
  function choose(id: string, index: number, reveal = false) {
    if (blocked || target) return
    const next = pickTarget(doc, id, rootFor(id), index)
    if (!next) {
      if (reveal) notice(stale)
      return
    }
    setChoice({ widget: next.widget, index })
    if (reveal) next.marker.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' })
  }
  useImperativeHandle(ref, () => ({ open, choose }))

  function showPhotos(id: string) {
    const root = rootFor(id)
    const first = root?.querySelector<HTMLButtonElement>('.bri-grid > button.bri-photo')
    if (!first || first.closest('[data-bid]') !== root || !first.getClientRects().length) return notice(stale)
    if (!root?.querySelector('.bri-lightbox[open]')) first.click()
  }

  function commit(url: string, alt?: string, focus?: string) {
    if (!target || blocked || !target.marker.isConnected) return stale
    const id = target.ref.widgetId
    const index = target.image.row?.index
    const next = pickTarget(doc, id, rootFor(id), index)
    if (!next || next.root !== target.root || next.marker !== target.marker || next.widget !== target.widget) return stale
    const props = replaceCanvasImage(next.widget, target.widget, url, alt, index, focus)
    if (!props) return L('The photo list is too large. Shorten the text.', 'حجم فهرست تصاویر زیاد است. متن را کوتاه‌تر کنید.')
    const updated = patchWidget(doc, target.ref, { props })
    if (JSON.stringify(updated).length > BUILDER_DOC_LIMIT) return L('The page is too large.', 'حجم صفحه بیش از حد مجاز است.')
    const changed = getWidget(updated, target.ref)
    if (changed && index !== undefined) setChoice({ widget: changed, index })
    onChange(updated, { kind: 'widget', ...target.ref })
    setTarget(undefined)
  }

  const slides = current?.row?.type === 'slides'
  const filtered = current?.row?.type === 'filter-gallery'
  return <>
    {!blocked && selected && current?.row && !slides && !filtered && <label className="bld-canvas-photo">
      {L('Picture', 'تصویر')}
      <select className="select" data-canvas-picture="" value={current.row.index}
        onChange={event => choose(selected.widgetId, Number(event.currentTarget.value), true)}>
        {pictures.map(({ row, alt, src }) => row && <option key={row.index} value={row.index}>
          {(row.index + 1).toLocaleString(L('en-US', 'fa-IR'))} · {(alt || src.split('/').pop() || '').slice(0, 32)}
        </option>)}
      </select>
    </label>}
    {!blocked && selected && current &&
      <button type="button" className="btn btn-ghost btn-sm" data-canvas-image="" aria-haspopup="dialog"
        onClick={() => filtered ? showPhotos(selected.widgetId) : open(selected.widgetId, slides ? undefined : current.row?.index)}>
        {filtered ? L('Choose gallery photo', 'انتخاب عکس از گالری')
          : slides ? L('Current slide image', 'تصویر اسلاید فعلی')
          : current.src ? L('Replace image', 'تغییر تصویر') : L('Choose image', 'انتخاب تصویر')}
      </button>}
    {target && <LibraryDialog kind="image" onClose={() => setTarget(undefined)}
      renderSelection={asset => <CanvasImageSelection key={asset.id + ':' + asset.revision} pageId={pageId}
        asset={asset} image={target.image} commit={commit} L={L} />} />}
  </>
}
