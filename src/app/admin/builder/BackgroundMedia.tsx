'use client'

import { useId, useState } from 'react'
import { maskAsset } from '@/modules/site/domain/builder-mask'
import LibraryPicker from '@/components/media/LibraryPicker'
import { safeSrc } from '@/modules/site/domain/builder'
import { layerImage, layerVideo, type VideoLayer } from '@/modules/site/domain/builder-backgrounds'

type L = (en: string, fa: string) => string

type SourceKind = 'image' | 'video' | 'poster' | 'mask'
function sourceLabel(kind: SourceKind, phone: boolean | undefined, L: L) {
  if (kind === 'mask') return L('Transparent site image', 'تصویر شفاف از همین سایت')
  if (kind === 'video') return L('Video URL', 'نشانی ویدیو')
  if (kind === 'poster') return L('Still image', 'تصویر جایگزین')
  return phone ? L('Phone image (optional)', 'تصویر موبایل (اختیاری)') : L('Image URL', 'نشانی تصویر')
}

export function ImageSource({ value, change, phone, L, kind = 'image' }: {
  value: string; change: (src: string) => void; phone?: boolean; L: L; kind?: SourceKind
}) {
  const video = kind === 'video'
  const label = sourceLabel(kind, phone, L)
  const field = kind === 'image' ? (phone ? 'phone' : 'main') : kind
  const error = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  function cancel() { setDraft(null); setInvalid(false) }
  function choose(next: string) {
    const src = next.trim()
    if (src && !(kind === 'mask' ? maskAsset(src) : (video ? layerVideo : layerImage)(src, safeSrc))) { setInvalid(true); return }
    cancel()
    if (src !== value) change(src)
  }
  return <>
    <label className="bld-field"><span>{label}</span>
      <input dir="ltr" type="text" maxLength={kind === 'mask' ? 1024 : 2048} className="input" data-layer-image={field}
        placeholder={video ? '/files/clip.webm' : '/images/…'}
        aria-invalid={invalid || undefined} aria-describedby={invalid ? error : undefined} value={draft ?? value}
        onChange={e => { setDraft(e.currentTarget.value); setInvalid(false) }}
        onBlur={() => { if (draft !== null) choose(draft) }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter') { event.preventDefault(); choose(event.currentTarget.value) }
          if (event.key === 'Escape' && draft !== null) { event.stopPropagation(); event.preventDefault(); cancel() }
        }} />
    </label>
    {invalid && <p role="alert" id={error}>{kind === 'mask' ? L('Use a local transparent PNG or WebP, or a bundled SVG.', 'یک PNG یا WebP شفاف محلی یا SVG همراه سایت انتخاب کنید.') : video ? L('Choose a direct MP4 or WebM from the library or an HTTPS address.',
      'فایل مستقیم MP4 یا WebM را از کتابخانه یا با نشانی HTTPS انتخاب کنید.') : L('Use a site path or an HTTPS image URL. The previous image is unchanged.',
      'مسیر داخلی یا نشانی HTTPS تصویر را وارد کنید. تصویر قبلی حفظ شد.')}</p>}
    <LibraryPicker kind={video ? 'video' : 'image'} onSelect={asset => choose(asset.url)} />
  </>
}

type Point = { x: number; y: number }
export function PositionPicker({ src, point, change, L }: { src: string; point: Point; change: (p: Point) => void; L: L }) {
  const url = layerImage(src, safeSrc)
  if (!url) return null
  return <div className="bld-focus-picker">
    <span>{L('Choose a point on the photo or use the sliders.', 'روی تصویر نقطه‌ای انتخاب کنید یا نوارها را تغییر دهید.')}</span>
    <button type="button" aria-label={L('Select image position. Enter centres it.', 'انتخاب موقعیت تصویر. کلید ورود آن را وسط می‌گذارد.')}
      onClick={event => {
        if (!event.detail) return change({ x: 50, y: 50 })
        const box = event.currentTarget.getBoundingClientRect()
        const percent = (n: number) => Math.max(0, Math.min(100, Math.round(n * 100)))
        if (box.width && box.height) change({ x: percent((event.clientX - box.left) / box.width), y: percent((event.clientY - box.top) / box.height) })
      }}>
      <img src={url} alt="" draggable={false} loading="lazy" />
      <span aria-hidden="true" style={{ left: point.x + '%', top: point.y + '%' }} />
    </button>
  </div>
}

function ClipRange({ layer, change, L }: { layer: VideoLayer; change: (next: VideoLayer) => void; L: L }) {
  const id = useId()
  const [draft, setDraft] = useState<{ start: string; end: string } | null>(null)
  const value = draft ?? { start: String(layer.start ?? 0), end: String(layer.end ?? '') }
  const start = Number(value.start)
  const end = value.end ? Number(value.end) : undefined
  const invalid = !Number.isInteger(start) || start < 0 || start >= 86400 ||
    (end !== undefined && (!Number.isInteger(end) || end <= start || end > 86400))
  function commit() {
    if (invalid || !draft) return
    setDraft(null)
    if (start !== (layer.start ?? 0) || end !== layer.end) change({ ...layer, start: start || undefined, end })
  }
  return <fieldset className="bld-film-range" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) commit() }}>
    <legend>{L('Clip in seconds', 'بازهٔ پخش به ثانیه')}</legend>
    {(['start', 'end'] as const).map(key => <label key={key} className="bld-field">
      <span>{key === 'start' ? L('Start', 'شروع') : L('End', 'پایان')}</span>
      <input type="number" className="input" dir="ltr" min={key === 'end' ? 1 : 0} max={key === 'end' ? 86400 : 86399}
        aria-invalid={invalid || undefined} aria-describedby={invalid ? id : undefined}
        placeholder={key === 'end' ? L('Full clip', 'تا آخر') : '0'} value={value[key]} data-video-time={key}
        onChange={e => setDraft({ ...value, [key]: e.currentTarget.value })}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); commit() }
          if (e.key === 'Escape' && draft) { e.stopPropagation(); e.preventDefault(); setDraft(null) }
        }} />
    </label>)}
    {invalid && <p role="alert" id={id}>{L('Use whole seconds with the end after the start. The previous range is unchanged.',
      'ثانیه‌ها را به عدد صحیح وارد کنید. پایان باید بعد از شروع باشد. بازهٔ قبلی حفظ شد.')}</p>}
  </fieldset>
}

export function VideoFields({ layer, change, L }: {
  layer: VideoLayer; change: (next: VideoLayer, history?: boolean) => void; L: L
}) {
  return <>
    <ImageSource kind="video" value={layer.src} change={src => change({ ...layer, src })} L={L} />
    <p className="muted">{L('Use a public MP4 or WebM. Backgrounds play silently. A still image covers reduced motion and data saving.',
      'فایل عمومی MP4 یا WebM انتخاب کنید. پخش بی‌صداست. در حالت کاهش حرکت و مصرف کمتر، تصویر جایگزین دیده می‌شود.')}</p>
    <ImageSource kind="poster" value={layer.poster} change={poster => change({ ...layer, poster })} L={L} />
    <label className="sa-check"><input type="checkbox" data-video-auto="" checked={layer.autoplay}
      onChange={event => change({ ...layer, autoplay: event.target.checked })} />
      {L('Play when visible', 'پخش خودکار هنگام نمایش بخش')}</label>
    <label className="sa-check"><input type="checkbox" data-video-loop="" checked={layer.loop}
      onChange={event => change({ ...layer, loop: event.target.checked })} />
      {L('Loop video', 'تکرار پخش')}</label>
    <ClipRange layer={layer} change={change} L={L} />
    {layer.device === 'all' && <label className="sa-check"><input type="checkbox" data-video-still="" checked={!!layer.stillOnPhone}
      onChange={event => change({ ...layer, stillOnPhone: event.target.checked || undefined })} />
      {L('Only show the still image on phones', 'فقط نمایش تصویر جایگزین در موبایل')}</label>}
    <label className="bld-field"><span>{L('Video size', 'اندازهٔ ویدیو')}</span>
      <select className="select" data-video-fit="" value={layer.fit}
        onChange={event => change({ ...layer, fit: event.target.value === 'contain' ? 'contain' : 'cover' })}>
        <option value="cover">{L('Cover section', 'پوشاندن بخش')}</option>
        <option value="contain">{L('Show whole video', 'نمایش کامل ویدیو')}</option>
      </select>
    </label>
    {layer.device !== 'hidden' && <PositionPicker src={layer.poster} point={layer} L={L}
      change={point => change({ ...layer, ...point })} />}
    {(['x', 'y'] as const).map(key => <label className="bld-field" key={key}>
      <span>{key === 'x' ? L('From left', 'از چپ') : L('From top', 'از بالا')} · <bdi>{layer[key]}%</bdi></span>
      <input type="range" min={0} max={100} dir="ltr" data-video-position={key} value={layer[key]}
        onChange={event => change({ ...layer, [key]: event.currentTarget.valueAsNumber }, false)} />
    </label>)}
  </>
}
