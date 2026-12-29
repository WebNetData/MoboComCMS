'use client'

import { useId } from 'react'
import Icon from '@/components/site/Icon'
import { BOX_ICONS, type JsonItem } from '@/modules/site/domain/builder'
import './point-appearance.css'

type Props = {
  item: JsonItem
  L: (en: string, fa: string) => string
  patch: (change: JsonItem, history?: boolean) => void
}

const ICON_LABELS: Record<(typeof BOX_ICONS)[number], [string, string]> = {
  sparkles: ['Sparkles', 'درخشش'],
  shield: ['Shield', 'سپر'],
  bolt: ['Lightning', 'آذرخش'],
  heart: ['Heart', 'قلب'],
  star: ['Star', 'ستاره'],
  check: ['Check', 'تأیید'],
  globe: ['Globe', 'کرهٔ زمین'],
  devices: ['Devices', 'دستگاه‌ها'],
  wallet: ['Wallet', 'کیف پول'],
  chat: ['Chat', 'گفت‌وگو'],
  bell: ['Bell', 'زنگ'],
  gift: ['Gift', 'هدیه'],
  crown: ['Crown', 'تاج'],
  lock: ['Lock', 'قفل'],
  key: ['Key', 'کلید'],
  users: ['Group', 'گروه'],
  user: ['Person', 'شخص'],
  cart: ['Cart', 'سبد خرید'],
  bag: ['Bag', 'کیف خرید'],
  tag: ['Tag', 'برچسب قیمت'],
  box: ['Box', 'جعبه'],
  music: ['Music', 'موسیقی'],
  film: ['Film', 'فیلم'],
  gamepad: ['Gamepad', 'دستهٔ بازی'],
  book: ['Book', 'کتاب'],
  pen: ['Pen', 'قلم'],
  image: ['Image', 'تصویر'],
  mail: ['Mail', 'نامه'],
  phone: ['Phone', 'تلفن'],
  pin: ['Location pin', 'نشان مکان'],
  clock: ['Clock', 'ساعت'],
  chart: ['Chart', 'نمودار'],
  layers: ['Layers', 'لایه‌ها'],
  code: ['Code', 'کد'],
  lifebuoy: ['Lifebuoy', 'حلقهٔ نجات'],
  megaphone: ['Megaphone', 'بلندگو'],
}

const MARKERS = [
  ['number', 'Number', 'شماره'],
  ['icon', 'Icon', 'آیکن'],
  ['label', 'Short label', 'برچسب کوتاه'],
] as const

const DETAILS = [
  ['caption', 'Below the image', 'زیر تصویر'],
  ['auto', 'Automatic', 'خودکار'],
  ['top', 'Above the point', 'بالای نقطه'],
  ['bottom', 'Below the point', 'پایین نقطه'],
  ['left', 'Left of the point', 'چپِ نقطه'],
  ['right', 'Right of the point', 'راستِ نقطه'],
] as const

function IconChoices({ selected, L, onChoose }: {
  selected: (typeof BOX_ICONS)[number]
  L: Props['L']
  onChoose: (icon: (typeof BOX_ICONS)[number]) => void
}) {
  return <details className="bld-point-icons">
    <summary>
      <Icon name={selected} size={16} />
      <span>{L('Choose icon', 'انتخاب آیکن')}</span>
      <small>{L(...ICON_LABELS[selected])}</small>
    </summary>
    <div className="bld-point-icon-grid" role="group" aria-label={L('Marker icons', 'آیکن‌های نشانگر')}>
      {BOX_ICONS.map(icon => {
        const name = L(...ICON_LABELS[icon])
        return <button type="button" className="btn btn-ghost btn-sm" aria-label={name} title={name}
          aria-pressed={icon === selected} data-point-icon={icon} key={icon}
          onClick={() => { if (icon !== selected) onChoose(icon) }}>
          <Icon name={icon} size={18} />
        </button>
      })}
    </div>
  </details>
}

export default function PointAppearance({ item, L, patch }: Props) {
  const activationHint = useId()
  const marker = MARKERS.find(([value]) => value === item.marker)?.[0] ?? 'number'
  const detail = DETAILS.find(([value]) => value === item.detail)?.[0] ?? 'caption'
  const activation = item.activation === 'hover' ? 'hover' : 'manual'
  const icon = BOX_ICONS.find(value => value === item.icon) ?? 'pin'
  return <fieldset className="bld-point-appearance">
    <legend>{L('Point appearance', 'ظاهر نقطه')}</legend>
    <div className="bld-point-settings">
      <label className="bld-item-row">
        <span>{L('Marker type', 'نوع نشانگر')}</span>
        <select className="select" data-point-field="marker" value={marker} onChange={event => patch({ marker: event.currentTarget.value }, true)}>
          {MARKERS.map(([value, en, fa]) => <option value={value} key={value}>{L(en, fa)}</option>)}
        </select>
      </label>
      <label className="bld-item-row">
        <span>{L('Details position', 'محل نمایش جزئیات')}</span>
        <select className="select" data-point-field="detail" value={detail} onChange={event => patch({ detail: event.currentTarget.value }, true)}>
          {DETAILS.map(([value, en, fa]) => <option value={value} key={value}>{L(en, fa)}</option>)}
        </select>
      </label>
      <div className="bld-point-activation">
        <label className="bld-item-row">
          <span>{L('Open details with', 'بازشدن جزئیات با')}</span>
          <select className="select" data-point-field="activation" value={activation} aria-describedby={activationHint}
            onChange={event => patch({ activation: event.currentTarget.value }, true)}>
            <option value="manual">{L('Click or tap', 'کلیک یا لمس')}</option>
            <option value="hover">{L('Hover or keyboard focus', 'عبور نشانگر یا تمرکز صفحه‌کلید')}</option>
          </select>
        </label>
        <small id={activationHint}>
          {activation === 'hover'
            ? L('Click, tap or press Enter to keep the card open. Press Escape to close it.',
                'با کلیک، لمس یا Enter کارت را باز نگه دارید. برای بستن Escape را بزنید.')
            : detail === 'caption'
              ? L('The caption stays visible below the image.', 'توضیح زیر تصویر همیشه دیده می‌شود.')
              : L('Click, tap or press Enter to open. Press Escape to close.', 'با کلیک، لمس یا Enter باز کنید و با Escape ببندید.')}
          {activation === 'hover' && detail === 'caption' && <> {L(
            'The card opens below the image.', 'کارت زیر تصویر باز می‌شود.',
          )}</>}
        </small>
      </div>
      {marker === 'icon' && <IconChoices selected={icon} L={L} onChoose={next => patch({ icon: next }, true)} />}
      {marker === 'label' && <div className="bld-point-labels">
        <label className="bld-item-row"><span>{L('Marker label (Persian)', 'برچسب نشانگر (فارسی)')}</span>
          <input className="input" data-point-field="label" dir="rtl" maxLength={24} value={item.label ?? ''}
            onChange={event => patch({ label: event.currentTarget.value })} />
        </label>
        <label className="bld-item-row"><span>{L('Marker label (English)', 'برچسب نشانگر (انگلیسی)')}</span>
          <input className="input" data-point-field="labelEn" dir="ltr" maxLength={24} value={item.labelEn ?? ''}
            onChange={event => patch({ labelEn: event.currentTarget.value })} />
        </label>
      </div>}
    </div>
  </fieldset>
}
