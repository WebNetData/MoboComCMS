'use client'

import type { BuilderWidget } from '@/modules/site/domain/builder'
import { bindingSources, bindingTargets, setBinding, type BindingTarget } from '@/modules/site/domain/builder-bindings'
import { DYNAMIC_LABELS, type DynamicField } from '@/modules/site/domain/builder-surfaces'
import './dynamic-fields.css'

type Props = {
  widget: BuilderWidget
  L: (en: string, fa: string) => string
  onApply: (props: BuilderWidget['props'], history?: boolean) => void
}

const targetLabels: Record<BindingTarget, [string, string]> = {
  text: ['Heading text', 'متن عنوان'],
  src: ['Image', 'تصویر'],
  alt: ['Image description', 'توضیح جایگزین تصویر'],
  href: ['Link address', 'نشانی پیوند'],
  label: ['Label', 'متن نمایشی'],
  secondaryLabel: ['Secondary button label', 'متن دکمهٔ دوم'],
  secondaryHref: ['Secondary link address', 'نشانی پیوند دوم'],
}

const sourceNames: Record<DynamicField, string> = {
  title: 'Entry title', excerpt: 'Short description', cover: 'Featured image', url: 'Entry address',
  author: 'Author or creator', date: 'Date', price: 'Public price', kind: 'Content type', category: 'Category',
}

type FieldProps = Props & { target: BindingTarget }

function BindingField({ widget, target, L, onApply }: FieldProps) {
  const choices = bindingSources(target)
  const source = choices.find(item => item === widget.props[target + 'Source']) ?? ''
  const text = !!source && source !== 'cover' && source !== 'url'
  const label = L(...targetLabels[target])
  const setAffix = (suffix: 'Before' | 'After', value: string) => {
    const updated = { ...widget, props: { ...widget.props, [target + suffix]: value } }
    onApply(setBinding(updated, target, source), false)
  }
  return <fieldset className="bld-binding-row">
    <legend>{label}</legend>
    <label className="bld-field">
      <span>{L('Value source', 'منبع مقدار')}</span>
      <select className="select" data-binding-field={target} value={source}
        aria-label={L(`${targetLabels[target][0]} source`, `منبع ${targetLabels[target][1]}`)}
        onChange={event => onApply(setBinding(widget, target, event.currentTarget.value), true)}>
        <option value="">{L('Manual value', 'مقدار دستی')}</option>
        {choices.map(choice => <option value={choice} key={choice}>{L(sourceNames[choice], DYNAMIC_LABELS[choice])}</option>)}
      </select>
    </label>
    {text && <div className="bld-binding-affixes">
      <label className="bld-field">
        <span>{L('Prefix', 'متن پیش از مقدار')}</span>
        <input className="input" type="text" dir="auto" maxLength={80} data-binding-before={target}
          aria-label={L(`Prefix for ${targetLabels[target][0]}`, `متن پیش از ${targetLabels[target][1]}`)}
          value={widget.props[target + 'Before'] ?? ''} onChange={event => setAffix('Before', event.currentTarget.value)} />
      </label>
      <label className="bld-field">
        <span>{L('Suffix', 'متن پس از مقدار')}</span>
        <input className="input" type="text" dir="auto" maxLength={80} data-binding-after={target}
          aria-label={L(`Suffix for ${targetLabels[target][0]}`, `متن پس از ${targetLabels[target][1]}`)}
          value={widget.props[target + 'After'] ?? ''} onChange={event => setAffix('After', event.currentTarget.value)} />
      </label>
    </div>}
  </fieldset>
}

export default function DynamicFields({ widget, L, onApply }: Props) {
  const targets = bindingTargets(widget.type)
  if (!targets.length) return null
  const active = targets.filter(target => bindingSources(target).some(source => source === widget.props[target + 'Source'])).length
  const count = active.toLocaleString(L('en-US', 'fa-IR'))
  const reset = () => {
    let props = widget.props
    for (const target of targets) props = setBinding({ ...widget, props }, target, '')
    onApply(props, true)
  }
  return <details className="bld-style bld-dynamic-bindings">
    <summary data-bindings="toggle">
      {L('Dynamic values', 'مقادیر پویا')}
      {active > 0 && <small>{L(`${count} linked`, `${count} اتصال`)}</small>}
    </summary>
    <div className="bld-binding-body">
      <p>{L(
        'Use data from the content shown on this page. If a value is unavailable, the manual field below is used.',
        'از داده‌های محتوای همین صفحه استفاده کنید. اگر داده‌ای در دسترس نباشد، مقدار دستی فیلد در پایین نمایش داده می‌شود.',
      )}</p>
      {targets.map(target => <BindingField key={target} widget={widget} target={target} L={L} onApply={onApply} />)}
      <button type="button" className="btn btn-ghost btn-sm" data-bindings="reset" disabled={!active} onClick={reset}>
        {L('Clear bindings', 'پاک‌کردن اتصال‌ها')}
      </button>
    </div>
  </details>
}
