'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ConsultationView } from '@/modules/store/domain/consultations'
import { ConsultationHistory, ConsultationPanel, ConsultationRecord, ConsultationText, isInboxView, MAX_CONSULTATION_TEXT, useConsultations } from './OrderConsultations'
import styles from './OrderConsultations.module.css'

function AnswerComposer({ row, submit }: { row: ConsultationView; submit: (command: object, success: string) => void }) {
  const [answer, setAnswer] = useState('')
  const [preview, setPreview] = useState('')
  const previewHeading = useRef<HTMLHeadingElement>(null)
  const disclosure = useRef<HTMLElement>(null)
  useEffect(() => { if (preview) previewHeading.current?.focus() }, [preview])

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = answer.trim()
    if (text && text.length <= MAX_CONSULTATION_TEXT) setPreview(text)
  }

  return <>
    <details className={styles.disclosure}>
      <summary ref={disclosure}>نوشتن پاسخ</summary>
      {preview ? <div className={styles.surface}>
        <h3 ref={previewHeading} tabIndex={-1}>پیش‌نمایش پاسخ</h3>
        <p className={styles.message} dir="auto">{preview}</p>
        <div className={styles.actions}>
          <button type="button" className="btn btn-primary" onClick={() => submit({ action: 'ANSWER', id: row.id, version: row.version, answer: preview }, 'پاسخ مشاوره ثبت شد.')}>ارسال پاسخ مشاوره</button>
          <button type="button" className="btn btn-secondary" onClick={() => { setPreview(''); disclosure.current?.focus() }}>ویرایش پاسخ</button>
        </div>
      </div> : <form className={styles.form} onSubmit={review}>
        <ConsultationText label="پاسخ مشاوره" value={answer} onChange={setAnswer} />
        <button type="submit" className="btn btn-secondary" disabled={!answer.trim()}>پیش‌نمایش پاسخ</button>
      </form>}
    </details>
    <button type="button" className="btn btn-secondary" onClick={() => submit({ action: 'DECLINE', id: row.id, version: row.version }, 'نپذیرفتن مشاوره ثبت شد.')}>نپذیرفتن مشاوره</button>
  </>
}

export default function ConsultationInbox() {
  const panel = useConsultations('/api/admin/store/consultations', isInboxView)
  const rows = panel.data?.consultations ?? []
  const pending = rows.filter(row => row.status === 'REQUESTED')
  return <ConsultationPanel panel={panel} id="consultation-inbox-title" title="درخواست‌های مشاورهٔ دریافتی">
    {panel.data && rows.length === 0 && <p className={styles.meta}>درخواست مشاوره‌ای برای شما وجود ندارد</p>}
    {pending.map(row => <div key={row.id} className={styles.surface}>
      <ConsultationRecord row={row} showConsultant={false} />
      {panel.controls && row.canAnswer && <AnswerComposer key={row.version} row={row} submit={panel.submit} />}
    </div>)}
    <ConsultationHistory rows={rows.filter(row => row.status !== 'REQUESTED')} showConsultant={false} />
  </ConsultationPanel>
}
