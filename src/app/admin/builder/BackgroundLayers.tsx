'use client'

import { useRef, useState } from 'react'
import MaskFields from './MaskFields'
import BackgroundSlides from './BackgroundSlides'
import { ImageSource, PositionPicker, VideoFields } from './BackgroundMedia'
import { safeSrc } from '@/modules/site/domain/builder'
import { BACKGROUND_DEVICES, BLEND_MODES, MAX_BACKGROUNDS, layerImage, type BackgroundLayer, type PictureLayer } from '@/modules/site/domain/builder-backgrounds'
import { gradientCss, readGradient } from '@/modules/site/domain/builder-gradient'
import { colorValue } from '@/modules/site/domain/builder-color'
import { useKit } from './kit-panel'
import { Colour } from './advanced-style'
import GradientFields from './GradientFields'
import './background-layers.css'

type L = (en: string, fa: string) => string
type Props = {
  value?: BackgroundLayer[]
  onChange: (layers: BackgroundLayer[] | undefined, history: boolean, tone?: 'dark' | 'light') => void
  L: L
}
type Update = (next: BackgroundLayer, history?: boolean) => void
const types = ['solid', 'gradient', 'image', 'video', 'slideshow'] as const
const names = { solid: ['Colour', 'رنگ'], gradient: ['Gradient', 'گرادیان'], image: ['Image', 'تصویر'], video: ['Video', 'ویدیو'], slideshow: ['Slideshow', 'اسلایدشو'] } satisfies Record<BackgroundLayer['kind'], [string, string]>
const devices = { all: ['All devices', 'همهٔ دستگاه‌ها'], wide: ['Desktop and tablet', 'دسکتاپ و تبلت'], phone: ['Phone', 'موبایل'], hidden: ['Hidden', 'مخفی'] } satisfies Record<BackgroundLayer['device'], [string, string]>
const blends = {
  normal: ['Normal', 'عادی'], multiply: ['Multiply', 'ضرب'], screen: ['Screen', 'اسکرین'], overlay: ['Overlay', 'هم‌پوشانی'],
  darken: ['Darken', 'تیره‌تر'], lighten: ['Lighten', 'روشن‌تر'], 'soft-light': ['Soft light', 'نور نرم'],
  'hard-light': ['Hard light', 'نور سخت'], difference: ['Difference', 'تفاوت'], color: ['Colour', 'رنگ'], luminosity: ['Luminosity', 'درخشندگی'],
} satisfies Record<BackgroundLayer['blend'], [string, string]>

function newLayer(kind: BackgroundLayer['kind']): BackgroundLayer {
  const base = { id: 'bg-' + crypto.randomUUID(), blend: 'normal', device: 'all', opacity: 50 } as const
  if (kind === 'slideshow') return { ...base, kind, opacity: 100, slides: [], autoplay: true, loop: true,
    shuffle: false, seconds: 5, duration: 600, zoom: 'none', transition: 'fade' }
  if (kind === 'video') return { ...base, kind, src: '', poster: '', fit: 'cover', opacity: 100, x: 50, y: 50, autoplay: true, loop: true }
  if (kind === 'image') return { ...base, kind, src: '', fit: 'cover', opacity: 100, x: 50, y: 50 }
  if (kind === 'solid') return { ...base, kind, bg: '#102438' }
  return { ...base, kind, bg: '#2152b6', bg2: '#46c4b3', bgAngle: 135 }
}

function Percent({ label, value, name, change }: { label: string; name: string; value: number; change: (n: number) => void }) {
  return <label className="bld-field"><span>{label} · <bdi>{value}%</bdi></span>
    <input type="range" data-layer-range={name} dir="ltr" min={0} max={100} value={value}
      onChange={event => change(event.currentTarget.valueAsNumber)} />
  </label>
}

type Tile = NonNullable<PictureLayer['pattern']>
function PatternFields({ value, change, L }: { value: Tile; change: (tile: Tile, history?: boolean) => void; L: L }) {
  const mobile = value.phoneWidth !== undefined
  return <>
    <label className="bld-field"><span>{L('Repeat direction', 'جهت تکرار')}</span>
      <select className="select" value={value.repeat} data-pattern-axis=""
        onChange={event => change({ ...value, repeat: event.target.value as Tile['repeat'] })}>
        <option value="repeat">{L('Both directions', 'هر دو جهت')}</option>
        <option value="repeat-x">{L('Horizontal row', 'یک ردیف افقی')}</option>
        <option value="repeat-y">{L('Vertical column', 'یک ستون عمودی')}</option>
      </select>
    </label>
    <label className="bld-field">
      <span>{L('Tile width', 'عرض هر تکرار')} · <bdi>{value.width}px</bdi></span>
      <input type="range" min={8} max={1024} dir="ltr" value={value.width} data-pattern-size="wide"
        onChange={event => change({ ...value, width: event.currentTarget.valueAsNumber }, false)} />
    </label>
    <label className="sa-check"><input type="checkbox" checked={mobile} data-pattern-phone=""
      onChange={event => change({ ...value, phoneWidth: event.target.checked ? value.width : undefined })} />
      {L('Separate tile width on phones', 'عرض مستقل تکرار در موبایل')}</label>
    {mobile && <label className="bld-field">
      <span>{L('Phone tile width', 'عرض هر تکرار در موبایل')} · <bdi>{value.phoneWidth}px</bdi></span>
      <input type="range" min={8} max={1024} dir="ltr" value={value.phoneWidth} data-pattern-size="phone"
        onChange={event => change({ ...value, phoneWidth: event.currentTarget.valueAsNumber }, false)} />
    </label>}
  </>
}

function Picture({ layer, update, L }: { layer: PictureLayer; update: Update; L: L }) {
  const phone = layer.phone
  return <>
    <ImageSource value={layer.src} change={src => update({ ...layer, src })} L={L} />
    <label className="bld-field"><span>{L('Image size', 'اندازهٔ تصویر')}</span>
      <select className="select" data-layer-fit="" value={layer.pattern ? 'pattern' : layer.fit}
        onChange={event => update(event.target.value === 'pattern'
          ? { ...layer, pattern: { repeat: 'repeat', width: 160 } }
          : { ...layer, pattern: undefined, fit: event.target.value === 'contain' ? 'contain' : 'cover' })}>
        <option value="cover">{L('Cover section', 'پوشاندن بخش')}</option>
        <option value="contain">{L('Show whole image', 'نمایش کامل تصویر')}</option>
        <option value="pattern">{L('Repeat as pattern', 'تکرار تصویر')}</option>
      </select>
    </label>
    {layer.pattern && <PatternFields value={layer.pattern} L={L} change={(pattern, history) => update({ ...layer, pattern }, history)} />}
    {layer.device !== 'hidden' && <PositionPicker src={layer.src} point={layer} L={L} change={point => update({ ...layer, ...point })} />}
    <Percent label={L('From left', 'از چپ')} name="x" value={layer.x} change={x => update({ ...layer, x }, false)} />
    <Percent label={L('From top', 'از بالا')} name="y" value={layer.y} change={y => update({ ...layer, y }, false)} />
    <label className="sa-check"><input type="checkbox" data-layer-phone="" checked={!!layer.phone}
      onChange={event => update({ ...layer, phone: event.target.checked ? { x: layer.x, y: layer.y } : undefined })} />
      {L('Separate phone image and position', 'تصویر و موقعیت مستقل در موبایل')}</label>
    {phone && <>
      <ImageSource phone value={phone.src ?? ''} change={src => update({ ...layer, phone: { ...phone, src: src || undefined } })} L={L} />
      {layer.device !== 'hidden' && <PositionPicker src={phone.src || layer.src} point={phone} L={L}
        change={point => update({ ...layer, phone: { ...phone, ...point } })} />}
      <Percent label={L('Phone from left', 'موبایل از چپ')} name="phone-x" value={phone.x}
        change={x => update({ ...layer, phone: { ...phone, x } }, false)} />
      <Percent label={L('Phone from top', 'موبایل از بالا')} name="phone-y" value={phone.y}
        change={y => update({ ...layer, phone: { ...phone, y } }, false)} />
    </>}
  </>
}

function Fill({ layer, update, L }: { layer: BackgroundLayer; update: Update; L: L }) {
  const kit = useKit()
  if (layer.kind === 'slideshow') return <BackgroundSlides layer={layer} change={update} L={L} />
  if (layer.kind === 'video') return <VideoFields layer={layer} L={L} change={update} />
  if (layer.kind === 'image') return <Picture layer={layer} update={update} L={L} />
  return <>
    <Colour label={L('Colour', 'رنگ')} L={L} value={layer.bg} clearable={false}
      onChange={bg => { if (bg) update({ ...layer, bg }) }} />
    {layer.kind === 'gradient' && <>
      <Colour label={L('End colour', 'رنگ پایان')} L={L} value={layer.bg2} clearable={false}
        onChange={bg2 => { if (bg2) update({ ...layer, bg2 }) }} />
      <GradientFields bg={layer.bg} bg2={layer.bg2} angle={layer.bgAngle} gradient={layer.gradient} colors={kit?.colors}
        Colour={Colour} L={L} patch={(change, history) => update({
          ...layer, bg: change.bg ?? layer.bg, bg2: change.bg2 ?? layer.bg2, bgAngle: change.bgAngle ?? layer.bgAngle,
          gradient: change.gradient ? readGradient(change.gradient) : layer.gradient,
        }, !!history)} />
    </>}
  </>
}

function LayerSettings({ layer, update, L }: { layer: BackgroundLayer; update: Update; L: L }) {
  return <div className="bld-layer-settings">
    <label className="bld-field"><span>{L('Display', 'نمایش')}</span>
      <select className="select" data-layer-device="" value={layer.device}
        onChange={event => update({ ...layer, device: event.target.value as BackgroundLayer['device'] })}>
        {BACKGROUND_DEVICES.map(mode => <option key={mode} value={mode}>{L(...devices[mode])}</option>)}
      </select>
    </label>
    <label className="bld-field"><span>{L('Blend with layers below', 'ترکیب با لایه‌های زیرین')}</span>
      <select className="select" data-layer-blend="" value={layer.blend}
        onChange={event => update({ ...layer, blend: event.target.value as BackgroundLayer['blend'] })}>
        {BLEND_MODES.map(mode => <option key={mode} value={mode}>{L(...blends[mode])}</option>)}
      </select>
    </label>
    <Percent label={L('Opacity', 'کدری')} name="opacity" value={layer.opacity}
      change={opacity => update({ ...layer, opacity }, false)} />
    <label className="sa-check"><input type="checkbox" checked={layer.hover !== undefined} data-layer-hover=""
      onChange={event => update({ ...layer, hover: event.target.checked ? layer.opacity : undefined })} />
      {L('Change opacity on hover', 'تغییر کدری با رفتن نشانگر روی بخش')}</label>
    {layer.hover !== undefined && <Percent label={L('Hover opacity', 'کدری زیر نشانگر')} name="hover" value={layer.hover}
      change={hover => update({ ...layer, hover }, false)} />}
    <MaskFields key={layer.id} value={layer.mask} L={L} onChange={(mask, history) => update({ ...layer, mask }, history)} />
    <Fill layer={layer} update={update} L={L} />
  </div>
}

function LayerSwatch({ layer }: { layer: BackgroundLayer }) {
  const kit = useKit()
  if (layer.kind === 'image' || layer.kind === 'video' || layer.kind === 'slideshow') {
    // A hidden external asset must not make a request just to draw its row.
    const src = layerImage(layer.kind === 'slideshow' ? layer.slides.find(slide => slide.src)?.src : layer.kind === 'video' ? layer.poster :
      (layer.device === 'phone' && layer.phone?.src) || layer.src || layer.phone?.src, safeSrc)
    return src.startsWith('/') && layer.device !== 'hidden'
      ? <img className="bld-layer-swatch" loading="lazy" src={src} alt="" />
      : null
  }
  const style = layer.kind === 'solid' ? { backgroundColor: colorValue(layer.bg) }
    : { backgroundImage: gradientCss(layer.bg, layer.bg2, layer.bgAngle, layer.gradient) }
  for (const colour of kit?.colors ?? []) {
    if (colour.hex) Object.assign(style, { ['--bk-' + colour.id]: colour.hex })
  }
  return <span className="bld-layer-swatch" aria-hidden="true" style={style} />
}

export default function BackgroundLayers({ value = [], onChange, L }: Props) {
  const [selected, setSelected] = useState('')
  const host = useRef<HTMLDetailsElement>(null)
  const active = value.find(item => item.id === selected) ?? value[0]
  const index = value.indexOf(active)
  const full = value.length >= MAX_BACKGROUNDS
  const unavailable = (kind: BackgroundLayer['kind']) => full ||
    ((kind === 'video' || kind === 'slideshow') && value.some(entry => entry.kind === kind))
  function focus(id?: string) {
    setSelected(id ?? '')
    requestAnimationFrame(() => {
      const target = host.current?.querySelector<HTMLButtonElement>(id ? '[data-background-id="' + id + '"]' : '[data-add-background]')
      target?.focus()
    })
  }
  function add(next: BackgroundLayer) {
    if (unavailable(next.kind)) return
    onChange([next, ...value], true)
    focus(next.id)
  }
  function contrast(tone: 'light' | 'dark') {
    if (full) return
    const base = newLayer('solid')
    if (base.kind !== 'solid') return
    const wash = { ...base, bg: tone === 'dark' ? '#0a1a2b' : '#f2f7fc', opacity: 70 }
    onChange([wash, ...value], true, tone)
    focus(wash.id)
  }
  function move(step: number) {
    const next = value.slice()
    next.splice(index, 1)
    next.splice(index + step, 0, active)
    onChange(next, true)
    focus(active.id)
  }
  function remove() {
    const next = value.filter(item => item.id !== active.id)
    onChange(next.length ? next : undefined, true)
    focus((next[index] ?? next[index - 1])?.id)
  }
  return <details className="bld-backgrounds" ref={host}>
    <summary>{L('Background layers', 'لایه‌های پس‌زمینه')} · {value.length}/{MAX_BACKGROUNDS}</summary>
    <p className="muted">{L('The first layer sits above the others. All layers appear behind content and dividers.',
      'اولین لایه بالاتر از بقیه است. همهٔ لایه‌ها پشت محتوا و جداکننده‌ها قرار می‌گیرند.')}</p>
    <div className="bld-background-actions">
      {types.map(kind => <button type="button" className="btn btn-ghost btn-sm" key={kind} disabled={unavailable(kind)}
        data-add-background={kind} onClick={() => add(newLayer(kind))}>＋ {L(...names[kind])}</button>)}
    </div>
    {!!value.length && <ol>
      {value.map((layer, position) => <li key={layer.id}>
        <button type="button" data-background-id={layer.id} data-layer-kind={layer.kind} aria-pressed={active.id === layer.id}
          onClick={() => setSelected(layer.id)}>
          <strong><LayerSwatch layer={layer} />{position + 1} · {L(...names[layer.kind])}</strong>
          <span>{L(...devices[layer.device])} · <bdi>{layer.opacity}%</bdi></span>
        </button>
      </li>)}
    </ol>}
    {active && <>
      <div className="bld-background-actions">
        <button className="btn btn-ghost btn-sm" type="button" data-layer-up="" disabled={!index} onClick={() => move(-1)}>{L('Move up', 'بالا')}</button>
        <button className="btn btn-ghost btn-sm" type="button" data-layer-down="" disabled={index === value.length - 1} onClick={() => move(1)}>{L('Move down', 'پایین')}</button>
        <button className="btn btn-ghost btn-sm" type="button" data-layer-copy="" disabled={unavailable(active.kind)}
          onClick={() => add({ ...active, id: newLayer(active.kind).id })}>{L('Duplicate', 'تکثیر')}</button>
        <button className="btn btn-ghost btn-sm" type="button" data-layer-delete="" onClick={remove}>{L('Remove', 'حذف')}</button>
      </div>
      {(active.kind === 'image' || active.kind === 'video' || active.kind === 'slideshow') && <div className="bld-media-contrast">
        <p>{full ? L('Free one layer to add a contrast overlay.', 'برای افزودن پوشش، یک لایه خالی کنید.')
          : L('Add a colour layer and set the section’s default text colour.', 'یک لایهٔ رنگی اضافه و رنگ پیش‌فرض متن این بخش را تنظیم کنید.')}</p>
        <div className="bld-background-actions">
          <button type="button" data-layer-contrast="dark" disabled={full} onClick={() => contrast('dark')}>{L('Light text', 'متن روشن')}</button>
          <button type="button" data-layer-contrast="light" disabled={full} onClick={() => contrast('light')}>{L('Dark text', 'متن تیره')}</button>
        </div>
      </div>}
      <LayerSettings key={active.id} layer={active} L={L}
        update={(item, history = true) => onChange(value.map(entry => entry.id === item.id ? item : entry), history)} />
    </>}
  </details>
}
