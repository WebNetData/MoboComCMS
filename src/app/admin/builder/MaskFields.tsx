'use client'

import { MASK_PATHS, MASK_REPEAT, type MaskGeometry, type VisualMask } from '@/modules/site/domain/builder-mask'
import { acceptsPattern, MASK_PATTERNS, type MaskPattern } from '@/modules/site/domain/builder-artwork'
import { ImageSource } from './BackgroundMedia'
import './mask-fields.css'

type L = (en: string, fa: string) => string
type Preset = keyof typeof MASK_PATHS
const names: Record<Preset, [string, string]> = {
  circle: ['Circle', 'دایره'], blob: ['Organic', 'آزاد'], arch: ['Arch', 'طاق'],
  hexagon: ['Hexagon', 'شش‌ضلعی'], triangle: ['Triangle', 'مثلث'], flower: ['Flower', 'گل'],
  brush: ['Brush', 'قلم‌مو'], heart: ['Heart', 'قلب'], diamond: ['Diamond', 'لوزی'],
}
const repeats: Record<MaskGeometry['repeat'], [string, string]> = {
  'no-repeat': ['Once', 'یک بار'], repeat: ['Tile', 'تکرار در همه‌جهت'], 'repeat-x': ['Horizontal', 'افقی'],
  'repeat-y': ['Vertical', 'عمودی'], round: ['Fit whole tiles', 'تکرار با تغییر اندازه'], space: ['Space evenly', 'تکرار با فاصلهٔ برابر'],
}
const initial: MaskGeometry = { fit: 'contain', size: 65, x: 50, y: 50, repeat: 'no-repeat' }
function geometry({ fit, size, x, y, repeat }: MaskGeometry) { return { fit, size, x, y, repeat } }

function Geometry({ value, change, L, device }: {
  value: MaskGeometry; change: (g: MaskGeometry, history: boolean) => void; L: L; device: 'base' | 'phone'
}) {
  function range(field: 'size' | 'x' | 'y', title: string) {
    return <label className="bld-field"><span>{title} · <bdi>{value[field]}%</bdi></span>
      <input dir="ltr" type="range" min={field === 'size' ? 5 : 0} max={field === 'size' ? 200 : 100}
        value={value[field]} data-mask-range={field}
        onChange={e => change({ ...value, [field]: e.currentTarget.valueAsNumber }, false)} />
    </label>
  }
  return <fieldset className="bld-mask-geometry" data-mask-layout={device}>
    <legend>{device === 'phone' ? L('Phone layout', 'چیدمان موبایل') : L('Mask layout', 'چیدمان ماسک')}</legend>
    <label className="bld-field"><span>{L('Size', 'اندازه')}</span>
      <select className="select" data-mask-fit="" value={value.fit}
        onChange={e => change({ ...value, fit: e.target.value as MaskGeometry['fit'] }, true)}>
        <option value="contain">{L('Fit inside', 'نمایش کامل')}</option>
        <option value="cover">{L('Fill area', 'پوشش کامل')}</option>
        <option value="custom">{L('Custom width', 'عرض دلخواه')}</option>
      </select>
    </label>
    {value.fit === 'custom' && range('size', L('Width', 'عرض'))}
    {range('x', L('From left', 'از چپ'))}
    {range('y', L('From top', 'از بالا'))}
    <label className="bld-field"><span>{L('Repeat', 'تکرار')}</span>
      <select className="select" data-mask-repeat="" value={value.repeat}
        onChange={e => change({ ...value, repeat: e.target.value as MaskGeometry['repeat'] }, true)}>
        {MASK_REPEAT.map(mode => <option key={mode} value={mode}>{L(...repeats[mode])}</option>)}
      </select>
    </label>
  </fieldset>
}

const patterns: Record<MaskPattern, [string, string]> = {
  first: ['First only', 'فقط اولین تصویر'], odd: ['Odd positions', 'تصویرهای فرد'], even: ['Even positions', 'تصویرهای زوج'],
  'mirror-x': ['Alternate horizontally', 'قرینهٔ افقی یک‌درمیان'], 'mirror-y': ['Alternate vertically', 'قرینهٔ عمودی یک‌درمیان'],
}

export default function MaskFields({ value, onChange, L, pattern, onPattern }: {
  pattern?: MaskPattern; onPattern?: (value?: MaskPattern) => void
  value?: VisualMask; onChange: (next: VisualMask | undefined, history: boolean) => void; L: L
}) {
  const current = value?.shape
  function preset(shape: Preset) {
    onChange({ ...(value ?? initial), shape, src: undefined }, true)
  }
  function custom(src: string) {
    if (!src) return onChange(undefined, true)
    onChange({ ...(value ?? initial), shape: 'custom', src, flipX: undefined, flipY: undefined }, true)
  }
  function toggle(field: 'flipX' | 'flipY' | 'inverse', label: string) {
    return value && <label className="sa-check"><input type="checkbox" data-mask-option={field}
      checked={!!value[field]} onChange={e => onChange({ ...value, [field]: e.target.checked || undefined }, true)} />{label}</label>
  }
  return <details className="bld-mask">
    <summary>{L('Mask', 'ماسک')} · {current === 'custom' ? L('Custom', 'سفارشی') : current ? L(...names[current]) : L('Off', 'خاموش')}</summary>
    <div className="bld-mask-body">
      <div className="bld-mask-shapes" role="group" aria-label={L('Shape', 'شکل ماسک')}>
        {(Object.keys(names) as Preset[]).map(shape => <button type="button" key={shape} data-mask-shape={shape}
          aria-pressed={shape === current} onClick={() => preset(shape)}>
          <svg aria-hidden="true" viewBox="0 0 100 100" width="24" height="24" fill="currentColor"><path d={MASK_PATHS[shape]} /></svg>
          {L(...names[shape])}
        </button>)}
      </div>
      <ImageSource key={current ?? 'empty'} kind="mask" value={value?.src ?? ''} change={custom} L={L} />
      {value && <>
        <button type="button" data-mask-remove="" className="btn btn-ghost btn-sm" onClick={() => onChange(undefined, true)}>
          {L('Remove mask', 'حذف ماسک')}
        </button>
        {current !== 'custom' && toggle('flipX', L('Flip horizontally', 'قرینهٔ افقی'))}
        {current !== 'custom' && toggle('flipY', L('Flip vertically', 'قرینهٔ عمودی'))}
        {toggle('inverse', L('Show outside the shape', 'نمایش بیرون شکل'))}
        {onPattern && <label className="bld-field"><span>{L('Apply in display order', 'اعمال به ترتیب نمایش')}</span>
          <select className="select" data-mask-pattern="" value={pattern ?? ''}
            onChange={event => onPattern(MASK_PATTERNS.find(item => item === event.target.value))}>
            <option value="">{L('All images', 'همهٔ تصویرها')}</option>
            {MASK_PATTERNS.filter(item => acceptsPattern(value, item)).map(item =>
              <option key={item} value={item}>{L(...patterns[item])}</option>)}
          </select>
        </label>}
        <Geometry device="base" value={geometry(value)} L={L} change={(g, history) => onChange({ ...value, ...g }, history)} />
        <label className="bld-field"><span>{L('On phones', 'در موبایل')}</span>
          <select className="select" data-mask-phone="" value={value.phone === 'off' ? 'off' : value.phone ? 'custom' : 'inherit'}
            onChange={e => onChange({ ...value, phone: e.target.value === 'custom' ? geometry(value) :
              e.target.value === 'off' ? 'off' : undefined }, true)}>
            <option value="inherit">{L('Same layout', 'همان چیدمان')}</option>
            <option value="custom">{L('Custom layout', 'چیدمان جداگانه')}</option>
            <option value="off">{L('No mask', 'بدون ماسک')}</option>
          </select>
        </label>
        {value.phone && value.phone !== 'off' && <Geometry device="phone" value={value.phone} L={L}
          change={(phone, history) => onChange({ ...value, phone }, history)} />}
      </>}
    </div>
  </details>
}
