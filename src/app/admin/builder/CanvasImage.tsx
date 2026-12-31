'use client'

import { useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { LibraryDialog } from '@/components/media/LibraryPicker'
import SiteImage from '@/components/media/SiteImage'
import type { LibraryAsset } from '@/modules/media/domain/library'
import { BUILDER_DOC_LIMIT, type BuilderDoc, type BuilderWidget } from '@/modules/site/domain/builder'
import { canvasImage, canvasImageUrl, replaceCanvasImage } from '@/modules/site/domain/builder-canvas-image'
import { getWidget, locateWidget, patchWidget, type Sel, type WidgetRef } from './state'
import './canvas-image.css'

type L = (en: string, fa: string) => string
export type CanvasImageHandle = { open: (id: string) => void }
type Target = {
  ref: WidgetRef; widget: BuilderWidget; root: HTMLElement; marker: HTMLElement
  image: NonNullable<ReturnType<typeof canvasImage>>
}
type Props = {
  ref: Ref<CanvasImageHandle>; pageId: string; doc: BuilderDoc; selection: Sel | null; blocked: boolean
  rootFor: (id: string) => HTMLElement | undefined
  onChange: (doc: BuilderDoc, sel: Sel) => void
  notice: (text: string) => void; L: L
}

function pickTarget(doc: BuilderDoc, id: string, root?: HTMLElement): Target | undefined {
  const ref = locateWidget(doc, id)
  const widget = ref && getWidget(doc, ref)
  const image = canvasImage(widget)
  if (!root || !ref || !widget || !image) return
  const markers = root.querySelectorAll<HTMLElement>('[data-bld-image]')
  const marker = markers[0]
  if (markers.length !== 1 || marker.closest('[data-bid]') !== root || !marker.getClientRects().length) return
  if (image.src) {
    if (!marker.matches('img') || marker.getAttribute('src') !== image.src) return
    if (image.altLimit && marker.getAttribute('alt') !== image.alt) return
  } else if (!marker.matches(widget.type === 'hero' ? '.br-hero' : '.br-img-ph')) return
  return { ref, widget, image, root, marker }
}

type Commit = (url: string, alt?: string) => string | undefined

function Selection({ asset, image, pageId, commit, L }: {
  asset: LibraryAsset; image: Target['image']; pageId: string; commit: Commit; L: L
}) {
  const [alt, setAlt] = useState(image.alt)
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

  if (asset.kind !== 'image' || asset.archivedAt || asset.id.startsWith('connected:') || !canvasImageUrl(asset.url)) {
    return <p role="alert">{L('Choose an active image from this site.', 'یک تصویر فعال از کتابخانهٔ سایت انتخاب کنید.')}</p>
  }
  const editedAlt = image.altLimit && alt.trim() !== image.alt ? alt : undefined
  const changed = image.src !== asset.url || editedAlt !== undefined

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
      const message = latest.current(url, editedAlt)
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
    <SiteImage source={asset.url} requestWidth={480} alt={asset.alt} />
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
    </> : <p>{L('Alt text stays linked to the current entry.', 'متن جایگزین از محتوای پویا خوانده می‌شود.')}</p>}
    <button className="btn btn-primary" data-canvas-image-apply="" type="button" disabled={!changed || busy} onClick={apply}>
      {busy ? L('Checking file…', 'در حال بررسی فایل…') : L('Apply to this block', 'اعمال روی این بلوک')}
    </button>
    {error && <p role="alert">{error}</p>}
  </div>
}

export default function CanvasImage({ ref, pageId, doc, selection, blocked, rootFor, onChange, notice, L }: Props) {
  const [target, setTarget] = useState<Target>()
  const selected = selection?.kind === 'widget' ? selection : null
  const current = selected && canvasImage(getWidget(doc, selected))
  const stale = L('The preview changed. Reopen the image after it syncs.', 'پیش‌نمایش تغییر کرده است. پس از همگام‌سازی، تصویر را دوباره باز کنید.')
  function open(id: string) {
    if (blocked || target || document.querySelector('dialog[open]')) return
    const next = pickTarget(doc, id, rootFor(id))
    if (next) setTarget(next)
    else notice(stale)
  }
  useImperativeHandle(ref, () => ({ open }))

  function commit(url: string, alt?: string) {
    if (!target || blocked || !target.marker.isConnected) return stale
    const id = target.ref.widgetId
    const next = pickTarget(doc, id, rootFor(id))
    if (!next || next.root !== target.root || next.marker !== target.marker) return stale
    const props = replaceCanvasImage(next.widget, target.widget, url, alt)
    if (!props) return stale
    const updated = patchWidget(doc, target.ref, { props })
    if (JSON.stringify(updated).length > BUILDER_DOC_LIMIT) return L('The page is too large.', 'حجم صفحه بیش از حد مجاز است.')
    onChange(updated, { kind: 'widget', ...target.ref })
    setTarget(undefined)
  }

  return <>
    {!blocked && selected && current &&
      <button type="button" className="btn btn-ghost btn-sm" data-canvas-image="" aria-haspopup="dialog"
        onClick={() => open(selected.widgetId)}>
        {current.src ? L('Replace image', 'تغییر تصویر') : L('Choose image', 'انتخاب تصویر')}
      </button>}
    {target && <LibraryDialog kind="image" onClose={() => setTarget(undefined)}
      renderSelection={asset => <Selection key={asset.id + ':' + asset.revision} pageId={pageId}
        asset={asset} image={target.image} commit={commit} L={L} />} />}
  </>
}
