'use client'

type L = (en: string, fa: string) => string

export default function DesignBundle({ count, total, pending, busy, progress, keep, onKeep, onUpload, L }: {
  count: number; total: number; pending: number; busy: boolean; progress: string; keep: boolean
  onKeep: (keep: boolean) => void; onUpload: () => void; L: L
}) {
  const number = (n: number) => n.toLocaleString(L('en-US', 'fa-IR'))
  return <fieldset className="bld-design-file-mapping" disabled={busy} data-design-bundle="">
    <legend>{L('Included images', 'تصاویر همراه طرح')}</legend>
    <p>{L(number(count) + ' of ' + number(total) + ' images included. Other images keep their addresses unless replaced.',
      number(count) + ' تصویر از ' + number(total) + ' تصویر همراه طرح است. نشانی بقیه را در صورت نیاز جایگزین کنید.')}</p>
    <p className="muted">{L('Uploading creates public library files. Undoing the design or closing this review keeps them.',
      'بارگذاری، فایل عمومی در کتابخانه می‌سازد. لغو درج طرح یا بستن این پنجره فایل‌ها را حذف نمی‌کند.')}</p>
    {pending > 0 && <>
      <button type="button" className="btn btn-ghost btn-sm" data-design-bundle-upload="" onClick={onUpload}>
        {L('Upload to public library', 'بارگذاری در کتابخانهٔ عمومی')} ({number(pending)})
      </button>
      <label className="bld-bundle-option">
        <input type="checkbox" data-design-bundle-keep="" checked={keep} onChange={e => onKeep(e.currentTarget.checked)} />
        {L('Keep original addresses for the remaining images', 'نشانی اصلی تصاویر باقی‌مانده حفظ شود')}
      </label>
    </>}
    <p role="status">{progress || (!pending && L('All included images have replacements.', 'برای همهٔ تصاویر همراه طرح جایگزین انتخاب شده است.'))}</p>
  </fieldset>
}
