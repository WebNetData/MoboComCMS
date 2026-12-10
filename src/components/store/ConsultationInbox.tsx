'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CONSULTATION_TOPICS, filterConsultationInbox, type ConsultationView } from '@/modules/store/domain/consultations'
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
  const [filters, setFilters] = useState({ q: '', topic: '', state: '', sort: '' })
  const rows = panel.data?.consultations ?? []
  const matches = filterConsultationInbox(rows, filters)
  const pending = filterConsultationInbox(rows.filter(row => row.status === 'REQUESTED'), { q: '', topic: '', state: '', sort: filters.sort })
  const shown = new Set(matches.map(row => row.id))
  return <ConsultationPanel panel={panel} id="consultation-inbox-title" title="درخواست‌های مشاورهٔ دریافتی">
    {panel.data && <div className="sa-toolbar" role="group" aria-label="فیلترهای مشاوره">
      <label className="sa-field"><span>متن پرسش یا پاسخ</span><input type="search" className="input" maxLength={100} value={filters.q} onChange={(event) => setFilters({ ...filters, q: event.target.value })} /></label>
      <label className="sa-field"><span>موضوع مشاوره</span><select className="select" value={filters.topic} onChange={(event) => setFilters({ ...filters, topic: event.target.value })}><option value="">همه</option>{Object.entries(CONSULTATION_TOPICS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="sa-field"><span>وضعیت مشاوره</span><select className="select" value={filters.state} onChange={(event) => setFilters({ ...filters, state: event.target.value })}><option value="">همه</option><option value="REQUESTED">در انتظار پاسخ</option><option value="ANSWERED">پاسخ داده شد</option><option value="DECLINED">پذیرفته نشد</option></select></label>
      <label className="sa-field"><span>ترتیب مشاوره‌ها</span><select className="select" value={filters.sort} onChange={(event) => setFilters({ ...filters, sort: event.target.value })}><option value="">جدیدترین</option><option value="due">نزدیک‌ترین مهلت</option></select></label>
      <small className={styles.meta} role="status">{matches.length.toLocaleString('fa-IR')} از {rows.length.toLocaleString('fa-IR')} مشاورهٔ دریافت‌شده</small>
    </div>}
    {panel.data && !matches.length && <p className={styles.meta}>مشاوره‌ای با این فیلترها پیدا نشد.</p>}
    {pending.map(row => <div key={row.id} hidden={!shown.has(row.id)}><div className={styles.surface}>
      <ConsultationRecord row={row} showConsultant={false} />
      {panel.controls && row.canAnswer && <AnswerComposer key={row.version} row={row} submit={panel.submit} />}
    </div></div>)}
    <ConsultationHistory rows={matches.filter(row => row.status !== 'REQUESTED')} showConsultant={false} />
  </ConsultationPanel>
}
