'use client'

import { useRef, useState } from 'react'
import { MAX_BACKGROUND_SLIDES, type BackgroundSlide, type SlideshowLayer } from '@/modules/site/domain/builder-backgrounds'
import { ImageSource, PositionPicker } from './BackgroundMedia'

type Props = {
  layer: SlideshowLayer
  change: (next: SlideshowLayer, history?: boolean) => void
  L: (en: string, fa: string) => string
}

export default function BackgroundSlides({ layer, change, L }: Props) {
  const { slides } = layer
  const [selected, setSelected] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const slide = slides.find(item => item.id === selected) ?? slides[0]
  const index = slides.indexOf(slide)
  function commit(next: BackgroundSlide[], id = '') {
    change({ ...layer, slides: next })
    setSelected(id)
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(id
      ? '[data-slide-select="' + id + '"]' : '[data-slide-add]')?.focus())
  }
  function add() {
    if (slides.length >= MAX_BACKGROUND_SLIDES) return
    const item = { id: crypto.randomUUID(), src: '', x: 50, y: 50 }
    commit([...slides, item], item.id)
  }
  function move(step: number) {
    const next = slides.slice()
    next.splice(index, 1)
    next.splice(index + step, 0, slide)
    commit(next, slide.id)
  }
  function remove() {
    const next = slides.filter(item => item.id !== slide.id)
    commit(next, (next[index] ?? next[index - 1])?.id)
  }
  function update(fields: Partial<Pick<BackgroundSlide, 'src' | 'x' | 'y'>>, history = true) {
    change({ ...layer, slides: slides.map(item => item.id === slide.id ? { ...item, ...fields } : item) }, history)
  }
  return <div className="bld-show" ref={root}>
    <button type="button" data-slide-add="" className="btn btn-ghost btn-sm" disabled={slides.length >= MAX_BACKGROUND_SLIDES}
      onClick={add}>{L('Add photo', 'افزودن عکس')} · <bdi>{slides.length}/{MAX_BACKGROUND_SLIDES}</bdi></button>
    <p>{L('The first photo is the still. Add two or more to play. Empty slides are skipped.',
      'عکس اول تصویر ثابت است. برای پخش حداقل دو عکس انتخاب کنید. اسلاید خالی نمایش داده نمی‌شود.')}</p>
    <div className="bld-slide-strip">
      {slides.map((item, i) => <button type="button" key={item.id} data-slide-select={item.id}
        aria-label={L('Photo ', 'عکس ') + (i + 1) + (item.src ? '' : L(' (empty)', ' (خالی)'))}
        aria-pressed={item === slide} onClick={() => setSelected(item.id)}>
        {item.src.startsWith('/') && layer.device !== 'hidden' && <img alt="" src={item.src} loading="lazy" />}
        <span>{i + 1}</span>
      </button>)}
    </div>
    {slide && <>
      <div className="bld-background-actions">
        <button type="button" className="btn btn-sm btn-ghost" data-slide-back="" disabled={!index} onClick={() => move(-1)}>{L('Move earlier', 'انتقال به قبل')}</button>
        <button type="button" className="btn btn-sm btn-ghost" data-slide-forward="" disabled={index === slides.length - 1} onClick={() => move(1)}>{L('Move later', 'انتقال به بعد')}</button>
      </div>
      <ImageSource key={slide.id} value={slide.src} change={src => update({ src })} L={L} />
      {layer.device !== 'hidden' && <PositionPicker src={slide.src} point={slide} L={L} change={point => update(point)} />}
      {(['x', 'y'] as const).map(key => <label className="bld-field" key={key}>
        <span>{key === 'x' ? L('From left', 'از چپ') : L('From top', 'از بالا')} · <bdi>{slide[key]}%</bdi></span>
        <input type="range" min={0} max={100} data-slide-point={key} value={slide[key]}
          onChange={event => update({ [key]: event.currentTarget.valueAsNumber }, false)} />
      </label>)}
      <button type="button" className="btn btn-ghost btn-sm" data-slide-delete="" onClick={remove}>{L('Remove photo ', 'حذف عکس ') + (index + 1)}</button>
    </>}
    <label className="bld-field"><span>{L('Image size', 'اندازهٔ عکس‌ها')}</span>
      <select className="select" data-show-fit="" value={layer.fit ?? 'cover'} onChange={e =>
        change({ ...layer, fit: e.target.value === 'cover' ? undefined : e.target.value as SlideshowLayer['fit'] })}>
        <option value="cover">{L('Cover section', 'پوشاندن بخش')}</option>
        <option value="contain">{L('Show whole image', 'نمایش کامل عکس')}</option>
        <option value="none">{L('Original size', 'اندازهٔ اصلی')}</option>
        <option value="scale-down">{L('Shrink only', 'فقط کوچک‌تر کردن')}</option>
      </select>
    </label>
    <label className="bld-field"><span>{L('Display seconds', 'مدت نمایش به ثانیه')} · {layer.seconds}</span>
      <input type="range" min={2} max={60} step={0.05} value={layer.seconds} data-show-seconds=""
        onChange={e => change({ ...layer, seconds: e.currentTarget.valueAsNumber }, false)} />
    </label>
    <label className="bld-field"><span>{L('Transition', 'تغییر اسلاید')}</span>
      <select className="select" data-show-transition="" value={layer.transition}
        onChange={e => change({ ...layer, transition: e.target.value as SlideshowLayer['transition'] })}>
        <option value="fade">{L('Fade', 'محو شدن')}</option>
        <option value="slide">{L('Follow reading direction', 'در جهت خواندن')}</option>
        <option value="left">{L('Move left', 'به چپ')}</option>
        <option value="right">{L('Move right', 'به راست')}</option>
        <option value="up">{L('Move up', 'به بالا')}</option>
        <option value="down">{L('Move down', 'به پایین')}</option>
        <option value="cut">{L('Instant', 'بدون افکت')}</option>
      </select>
    </label>
    {layer.transition !== 'cut' && <label className="bld-field"><span>{L('Transition time', 'مدت تغییر')} · <bdi>{layer.duration}ms</bdi></span>
      <input type="range" min={0} max={1900} step={50} data-show-duration="" value={layer.duration}
        onChange={e => change({ ...layer, duration: e.currentTarget.valueAsNumber }, false)} />
    </label>}
    <label className="bld-field"><span>{L('Photo motion', 'حرکت عکس')}</span>
      <select className="select" data-show-zoom="" value={layer.zoom} onChange={e => change({ ...layer, zoom: e.target.value as SlideshowLayer['zoom'] })}>
        <option value="none">{L('Still', 'ثابت')}</option>
        <option value="in">{L('Slow zoom in', 'بزرگ‌نمایی آرام')}</option>
        <option value="out">{L('Slow zoom out', 'کوچک‌نمایی آرام')}</option>
      </select>
    </label>
    {(['autoplay', 'loop', 'shuffle'] as const).map(key => <label className="sa-check" key={key}>
      <input type="checkbox" data-show-option={key} checked={layer[key]} onChange={e => change({ ...layer, [key]: e.target.checked })} />
      {key === 'autoplay' ? L('Autoplay', 'پخش خودکار') : key === 'loop' ? L('Repeat', 'تکرار') : L('Shuffle', 'ترتیب تصادفی')}
    </label>)}
  </div>
}
