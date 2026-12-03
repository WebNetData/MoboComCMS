'use client'

import { useId, useState } from 'react'
import { ORDER_REPLY_DRAFTS, orderReplyDraft, type OrderReplyContext } from '@/modules/support/domain/reply-drafts'
import styles from './OrderReplyDraftPicker.module.css'

export default function OrderReplyDraftPicker({ context, disabled, hasDraft, onApply }: { context: OrderReplyContext; disabled: boolean; hasDraft: boolean; onApply: (value: { text: string; purpose: 'message' | 'detail' }) => void }) {
  const [selected, setSelected] = useState('')
  const id = useId(), preview = selected ? orderReplyDraft(selected, context) : null
  return <details className={styles.picker}><summary>پاسخ آماده با پیش‌نمایش</summary><div className={styles.body}>
    <label htmlFor={id}>متن پیشنهادی</label><select id={id} disabled={disabled} value={selected} onChange={event => setSelected(event.target.value)}><option value="">یک متن انتخاب کنید</option>{ORDER_REPLY_DRAFTS.map(template => <option key={template.id} value={template.id}>{template.label}</option>)}</select>
    {preview && <section aria-label="پیش‌نمایش متن پیشنهادی"><p dir="auto">{preview.text}</p><small>{preview.purpose === 'detail' ? 'با ارسال نهایی، سفارش منتظر پاسخ مشتری می‌شود.' : 'این متن یک پیام عادی به مشتری است.'}</small><button type="button" disabled={disabled} onClick={() => onApply(preview)}>{hasDraft ? 'جایگزینی پیش‌نویس با این متن' : 'استفاده در پیش‌نویس'}</button></section>}
    {selected && !preview && <p role="alert">این متن با نام محصول فعلی قابل استفاده نیست؛ پیام را دستی بنویسید.</p>}
    <p className={styles.hint}>انتخاب یا استفاده از متن، پیامی ارسال نمی‌کند. پیش از ارسال نهایی آن را بررسی و در صورت نیاز ویرایش کنید.</p>
  </div></details>
}
