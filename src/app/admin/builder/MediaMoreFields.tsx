import { useId } from 'react'
import type { BuilderWidget } from '@/modules/site/domain/builder'

type Props = {
  props: BuilderWidget['props']
  L: (en: string, fa: string) => string
  onProp: (key: string, value: string, history?: boolean) => void
}

export default function MediaMoreFields({ props, L, onProp }: Props) {
  const hrefHintId = useId()
  const mode = props.moreMode || 'section'

  return <details className="bld-style" data-media-more-settings>
    <summary>{L('View all link', 'پیوند مشاهدهٔ همه')}</summary>
    <label className="bld-field">
      <span>{L('Destination', 'مقصد پیوند')}</span>
      <select className="select" value={mode} data-media-more="moreMode"
        onChange={event => onProp('moreMode', event.currentTarget.value, true)}>
        <option value="section">{L('Media section', 'بخش رسانه')}</option>
        <option value="custom">{L('Custom address', 'نشانی دلخواه')}</option>
        <option value="hidden">{L('Hide the link', 'پنهان کردن پیوند')}</option>
      </select>
    </label>
    {mode !== 'hidden' && <>
      {mode === 'custom' && <>
        <label className="bld-field">
          <span>{L('Link address', 'نشانی پیوند')}</span>
          <input className="input" dir="ltr" inputMode="url" maxLength={2048} value={props.moreHref || ''}
            data-media-more="moreHref" aria-describedby={hrefHintId} placeholder="/games"
            onChange={event => onProp('moreHref', event.currentTarget.value)} />
        </label>
        <small className="muted text-sm" id={hrefHintId}>{L(
          'Enter a valid address to show the custom link.',
          'برای نمایش پیوند دلخواه، نشانی معتبر وارد کنید.',
        )}</small>
      </>}
      <label className="bld-field">
        <span>{L('Persian label', 'متن پیوند (فارسی)')}</span>
        <input className="input" dir="rtl" lang="fa" maxLength={100} value={props.moreLabel || ''}
          data-media-more="moreLabel" placeholder="مشاهدهٔ همه"
          onChange={event => onProp('moreLabel', event.currentTarget.value)} />
      </label>
      <label className="bld-field">
        <span>{L('English label', 'متن پیوند (انگلیسی)')}</span>
        <input className="input" dir="ltr" lang="en" maxLength={100} value={props.moreLabelEn || ''}
          data-media-more="moreLabelEn" placeholder="View all"
          onChange={event => onProp('moreLabelEn', event.currentTarget.value)} />
      </label>
      <label className="bld-field">
        <span>{L('Appearance', 'ظاهر پیوند')}</span>
        <select className="select" value={props.moreStyle || 'default'} data-media-more="moreStyle"
          onChange={event => onProp('moreStyle', event.currentTarget.value, true)}>
          <option value="default">{L('Layout default', 'پیش‌فرض چیدمان')}</option>
          <option value="primary">{L('Primary button', 'دکمهٔ اصلی')}</option>
          <option value="ghost">{L('Subtle button', 'دکمهٔ ساده')}</option>
          <option value="text">{L('Text link', 'پیوند متنی')}</option>
        </select>
      </label>
      <label className="bld-field">
        <span>{L('Position', 'جای پیوند')}</span>
        <select className="select" value={props.morePosition || 'header'} data-media-more="morePosition"
          onChange={event => onProp('morePosition', event.currentTarget.value, true)}>
          <option value="header">{L('By the heading', 'کنار عنوان')}</option>
          <option value="footer">{L('Below the cards', 'زیر کارت‌ها')}</option>
        </select>
      </label>
    </>}
  </details>
}
