'use client'

import { useId, useState } from 'react'
import { LibraryDialog } from '@/components/media/LibraryPicker'
import { MAX_DESIGN_IMAGE_MAPPINGS, type DesignFragment, type DesignImageMapping } from '@/modules/site/domain/builder-design-file'
import { maskAsset } from '@/modules/site/domain/builder-mask'
import type { BundleImage } from '@/modules/site/domain/builder-design-bundle'

export type ImageChoice = DesignImageMapping & { name: string }
type Props = {
  sources: NonNullable<DesignFragment['imageSources']>
  choices: ImageChoice[]
  included: ReadonlyMap<number, BundleImage>
  disabled: boolean
  onChange: (choices: ImageChoice[]) => void
  L: (en: string, fa: string) => string
}

const pageSize = 5

export default function DesignImages({ sources, choices, included, disabled, onChange, L }: Props) {
  const [start, setStart] = useState(0)
  const [picking, setPicking] = useState<number | null>(null)
  const hint = useId()
  const number = (value: number) => value.toLocaleString(L('en-US', 'fa-IR'))
  const selected = new Map(choices.map(choice => [choice.source, choice]))
  const end = Math.min(start + pageSize, sources.length)
  const full = choices.length >= MAX_DESIGN_IMAGE_MAPPINGS

  return <fieldset className="bld-design-file-mapping bld-design-images" disabled={disabled} aria-describedby={hint}>
    <legend>{L('Images', 'تصاویر')}</legend>
    <p className="muted" id={hint}>{L(
      'Keep the original addresses or replace every use of an image with a file from this site’s library.',
      'نشانی‌های اصلی را حفظ کنید یا همهٔ موارد استفاده از هر تصویر را با فایلی از کتابخانهٔ این سایت جایگزین کنید.',
    )}</p>
    {full && <p role="status">{L(
      'You reached the limit of ' + number(MAX_DESIGN_IMAGE_MAPPINGS) + ' replacements. Reset a choice to replace another image.',
      'به سقف ' + number(MAX_DESIGN_IMAGE_MAPPINGS) + ' جایگزینی رسیدید. برای جایگزینی تصویر دیگری یکی از انتخاب‌ها را پاک کنید.',
    )}</p>}
    {sources.slice(start, end).map(({ url, count, mask }, offset) => {
      const source = start + offset
      const choice = selected.get(source)
      const bundled = included.get(source)
      const sourceLabel = hint + '-' + source
      const address = url.replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
      return <div className="bld-design-image-row" key={url}>
        <span id={sourceLabel}>
          {L('Image ', 'تصویر ')}{number(source + 1)}{' · '}
          {L(count === 1 ? '1 use' : number(count) + ' uses', number(count) + ' مورد استفاده')}
        </span>
        <bdi className="bld-design-image-url" dir="ltr" title={address}>{address}</bdi>
        {bundled && <div className="bld-bundle-preview">
          <img width="64" height="48" alt="" loading="lazy" src={'data:' + bundled.mime + ';base64,' + bundled.data} />
          <span>{L('Included', 'همراه طرح')} · <bdi>{number(Math.ceil(bundled.bytes / 1024))} KiB</bdi></span>
        </div>}
        {mask && <span className="muted">{L(
          'Used as a mask. Choose a local PNG or WebP file.',
          'این تصویر به‌عنوان ماسک استفاده می‌شود. یک فایل محلی PNG یا WebP انتخاب کنید.',
        )}</span>}
        {choice && <span data-design-image-selected={source}>{L('Replacement', 'جایگزین')}{' · '}<bdi>{choice.name}</bdi></span>}
        <div className="bld-design-file-actions">
          <button type="button" className="btn btn-ghost btn-sm" aria-haspopup="dialog" aria-describedby={sourceLabel}
            data-design-image-source={source} disabled={full && !choice} onClick={() => setPicking(source)}>
            {choice ? L('Change image', 'تغییر تصویر') : L('Choose image', 'انتخاب تصویر')}</button>
          {choice && <button type="button" className="btn btn-ghost btn-sm" aria-describedby={sourceLabel}
            data-design-image-reset={source} onClick={event => {
              event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[data-design-image-source]')?.focus()
              onChange(choices.filter(item => item.source !== source))
            }}>{L('Keep original', 'حفظ تصویر اصلی')}</button>}
        </div>
      </div>
    })}
    {sources.length > pageSize && <div className="bld-design-file-actions">
      <button type="button" className="btn btn-ghost btn-sm" disabled={!start} data-design-image-previous=""
        onClick={() => setStart(start - pageSize)}>{L('Previous images', 'تصاویر قبلی')}</button>
      <span role="status">{L(number(start + 1) + '–' + number(end) + ' of ' + number(sources.length),
        number(start + 1) + ' تا ' + number(end) + ' از ' + number(sources.length))}</span>
      <button type="button" className="btn btn-ghost btn-sm" disabled={end === sources.length} data-design-image-next=""
        onClick={() => setStart(end)}>{L('Next images', 'تصاویر بعدی')}</button>
    </div>}
    {picking !== null && !disabled && <LibraryDialog kind="image" onClose={() => setPicking(null)}
      renderSelection={asset => {
        if (asset.kind !== 'image' || asset.archivedAt || asset.id.startsWith('connected:')) {
          return <p role="alert">{L('Choose an active image in the site library.', 'یک تصویر فعال از کتابخانهٔ سایت انتخاب کنید.')}</p>
        }
        if (sources[picking].mask && !maskAsset(asset.url)) {
          return <p role="alert">{L('Choose a local PNG or WebP for this mask.', 'برای این ماسک یک فایل محلی PNG یا WebP انتخاب کنید.')}</p>
        }
        return <button type="button" className="btn btn-primary" data-design-image-use="" onClick={() => {
          const others = choices.filter(item => item.source !== picking)
          onChange([...others, { source: picking, assetId: asset.id, revision: asset.revision, name: asset.name }])
          setPicking(null)
        }}>{L('Use this image', 'استفاده از این تصویر')}</button>
      }} />}
  </fieldset>
}
