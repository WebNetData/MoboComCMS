'use client'

import { useState } from 'react'
import { FILE_RECALL_REASONS, type FileRecallReason } from '@/modules/store/domain/file-recall'

export default function FileRecallAction({ filename, disabled, onRecall }: {
  filename: string
  disabled?: boolean
  onRecall: (reason: FileRecallReason) => void
}) {
  const [reason, setReason] = useState<FileRecallReason | ''>('')
  return <details>
    <summary className="sa-link">فراخوان فایل</summary>
    <label className="sa-field"><span>دلیل فراخوان <bdi>{filename}</bdi></span>
      <select className="input" value={reason} disabled={disabled} onChange={event => setReason(event.target.value as FileRecallReason | '')}>
        <option value="">انتخاب دلیل</option>
        {Object.entries(FILE_RECALL_REASONS).map(([key, text]) => <option value={key} key={key}>{text}</option>)}
      </select>
    </label>
    <button className="btn btn-secondary" type="button" disabled={disabled || !reason} onClick={() => reason && onRecall(reason)}>ثبت فراخوان این فایل</button>
  </details>
}
