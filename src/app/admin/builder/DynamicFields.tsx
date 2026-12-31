'use client'

import { bindingSources, bindingTargets, setBinding, type BindingOwner, type BindingTarget } from '@/modules/site/domain/builder-bindings'
import { isLinkField } from '@/modules/site/domain/builder-surfaces'
import DynamicFieldOptions, { DynamicMediaHint } from './DynamicFieldOptions'
import ProductSpecField from './ProductSpecField'
import './dynamic-fields.css'

type Props = {
  widget: BindingOwner
  L: (en: string, fa: string) => string
  onApply: (props: BindingOwner['props'], history?: boolean) => void
}

const targetLabels: Record<BindingTarget, [string, string]> = {
  eyebrow: ['Eyebrow', 'روتیتر'],
  text: ['Heading text', 'متن عنوان'],
  title: ['Title', 'عنوان'],
  src: ['Image', 'تصویر'],
  alt: ['Image description', 'توضیح جایگزین تصویر'],
  href: ['Link address', 'نشانی پیوند'],
  label: ['Label', 'متن نمایشی'],
  secondaryLabel: ['Secondary button label', 'متن دکمهٔ دوم'],
  secondaryHref: ['Secondary link address', 'نشانی پیوند دوم'],
}

const pointLabels: Partial<Record<BindingTarget, [string, string]>> = {
  title: ['Point title', 'عنوان نقطه'],
  text: ['Point details', 'توضیح نقطه'],
  href: ['Point link', 'پیوند نقطه'],
}

type FieldProps = Props & { target: BindingTarget }

function BindingField({ widget, target, L, onApply }: FieldProps) {
  const choices = bindingSources(target)
  const source = choices.find(item => item === widget.props[target + 'Source']) ?? ''
  const text = !!source && source !== 'cover' && !isLinkField(source)
  const [en, fa] = (widget.type === 'hero' || widget.type === 'cta') && target === 'text'
    ? ['Description', 'توضیحات']
    : (widget.type === 'hotspot-point' && pointLabels[target]) || targetLabels[target]
  const setAffix = (suffix: 'Before' | 'After', value: string) => {
    const updated = { ...widget, props: { ...widget.props, [target + suffix]: value } }
    onApply(setBinding(updated, target, source), false)
  }
  return <fieldset className="bld-binding-row">
    <legend>{L(en, fa)}</legend>
    <label className="bld-field">
      <span>{L('Value source', 'منبع مقدار')}</span>
      <select className="select" data-binding-field={target} value={source}
        aria-label={L(`${en} source`, `منبع ${fa}`)}
        onChange={event => onApply(setBinding(widget, target, event.currentTarget.value), true)}>
        <option value="">{L('Manual value', 'مقدار دستی')}</option>
        <DynamicFieldOptions choices={choices} L={L} />
      </select>
    </label>
    <DynamicMediaHint source={source} manual L={L} />
    {source === 'productSpec' && <ProductSpecField target={target} value={widget.props[target + 'SpecKey'] ?? ''} L={L}
      onChange={value => onApply({ ...widget.props, [target + 'SpecKey']: value }, false)} />}
    {text && <div className="bld-binding-affixes">
      <label className="bld-field">
        <span>{L('Prefix', 'متن پیش از مقدار')}</span>
        <input className="input" type="text" dir="auto" maxLength={80} data-binding-before={target}
          aria-label={L(`Prefix for ${en}`, `متن پیش از ${fa}`)}
          value={widget.props[target + 'Before'] ?? ''} onChange={event => setAffix('Before', event.currentTarget.value)} />
      </label>
      <label className="bld-field">
        <span>{L('Suffix', 'متن پس از مقدار')}</span>
        <input className="input" type="text" dir="auto" maxLength={80} data-binding-after={target}
          aria-label={L(`Suffix for ${en}`, `متن پس از ${fa}`)}
          value={widget.props[target + 'After'] ?? ''} onChange={event => setAffix('After', event.currentTarget.value)} />
      </label>
    </div>}
  </fieldset>
}

export default function DynamicFields({ widget, L, onApply }: Props) {
  const targets = bindingTargets(widget.type)
  if (!targets.length) return null
  const point = widget.type === 'hotspot-point'
  const active = targets.filter(target => bindingSources(target).some(source => source === widget.props[target + 'Source'])).length
  const count = active.toLocaleString(L('en-US', 'fa-IR'))
  const reset = () => {
    let props = widget.props
    for (const target of targets) props = setBinding({ ...widget, props }, target, '')
    onApply(props, true)
  }
  return <details className="bld-style bld-dynamic-bindings" data-binding-owner={widget.type}>
    <summary data-bindings="toggle">
      {point ? L('Dynamic values for this point', 'مقادیر پویای این نقطه') : L('Dynamic values', 'مقادیر پویا')}
      {active > 0 && <small>{L(`${count} linked`, `${count} اتصال`)}</small>}
    </summary>
    <div className="bld-binding-body">
      <p>{point ? L(
        'Use data from this page for the selected point. If a value is unavailable, its manual value is used. Titles and details follow the page language.',
        'برای نقطهٔ انتخابی از داده‌های همین صفحه استفاده کنید. اگر داده‌ای در دسترس نباشد، مقدار دستی همان فیلد به کار می‌رود. عنوان و توضیح متناسب با زبان صفحه نمایش داده می‌شوند.',
      ) : L(
        'Use data from the content shown on this page. If a value is unavailable, the manual field below is used.',
        'از داده‌های محتوای همین صفحه استفاده کنید. اگر داده‌ای در دسترس نباشد، مقدار دستی فیلد در پایین نمایش داده می‌شود.',
      )}</p>
      {targets.map(target => <BindingField key={target} widget={widget} target={target} L={L} onApply={onApply} />)}
      <button type="button" className="btn btn-ghost btn-sm" data-bindings="reset" disabled={!active} onClick={reset}>
        {point ? L('Clear this point’s bindings', 'پاک‌کردن اتصال‌های این نقطه') : L('Clear bindings', 'پاک‌کردن اتصال‌ها')}
      </button>
    </div>
  </details>
}
