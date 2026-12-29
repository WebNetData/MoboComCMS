'use client'

import { useId, useRef, useState } from 'react'
import { PREVIEW_WIDTH } from './preview-width'
import PreviewCompareStage from './PreviewCompareStage'
import './preview-comparison.css'

type Device = keyof typeof PREVIEW_WIDTH
type Props = {
  pageId: string
  sample: string
  revision?: string
  version: string
  device: Device
  L: (en: string, fa: string) => string
}

export default function PreviewComparison({ pageId, sample, revision, version, device, L }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const [selected, setSelected] = useState<Device | null>(null)
  const ready = !!version && !!revision
  const compare = L('Compare', 'مقایسه')
  const src = (compare: 'saved' | 'draft') => {
    const query = new URLSearchParams({ compare, baseRevision: revision || '', draftVersion: version })
    if (sample) query.set('sample', sample)
    return '/builder-preview/' + encodeURIComponent(pageId) + '?' + query.toString()
  }
  const labels = {
    desktop: L('Desktop', 'دسکتاپ'), tablet: L('Tablet', 'تبلت'), mobile: L('Mobile', 'موبایل'),
  }
  return <>
    <button type="button" className="btn btn-ghost btn-sm" aria-haspopup="dialog" data-preview-compare-open=""
      aria-disabled={!ready} title={ready ? L('Compare the draft with the saved design', 'مقایسهٔ پیش‌نویس با طرح ذخیره‌شده')
        : L('Make a change and wait for preview sync', 'پس از تغییر طرح و همگام‌سازی پیش‌نمایش فعال می‌شود')}
      onClick={() => {
        if (!ready) return
        setSelected(device)
        dialog.current?.showModal()
      }}>{compare}</button>
    <dialog ref={dialog} className="bld-compare-dialog" aria-labelledby={heading} data-preview-compare-dialog=""
      onClose={() => setSelected(null)}>
      <div className="bld-compare-header">
        <h2 id={heading}>{L('Saved design and private draft', 'طرح ذخیره‌شده و پیش‌نویس خصوصی')}</h2>
        <button type="button" className="btn btn-ghost btn-sm" data-preview-compare-close=""
          onClick={() => dialog.current?.close()}>{L('Close', 'بستن')}</button>
        <div role="group" className="bld-modes" aria-label={L('Comparison width', 'عرض مقایسه')}>
          {(['desktop', 'tablet', 'mobile'] as const).map(key => <button key={key} type="button"
            data-preview-compare-device={key} aria-pressed={selected === key}
            className={selected === key ? 'is-selected' : ''} onClick={() => setSelected(key)}>
            {labels[key]} <bdi>{PREVIEW_WIDTH[key]}</bdi>
          </button>)}
        </div>
      </div>
      {selected && ready && <PreviewCompareStage key={[pageId, sample, version, revision].join(':')}
        savedSrc={src('saved')} draftSrc={src('draft')} width={PREVIEW_WIDTH[selected]} L={L} />}
      {selected && !ready && <p role="alert">{L('Close and wait for the preview to sync.', 'پنجره را ببندید و تا همگام‌سازی پیش‌نمایش صبر کنید.')}</p>}
    </dialog>
  </>
}
