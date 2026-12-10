'use client'

import { useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { latinDigits } from '@/shared/text/digits'
import type { PlatformRefundReview } from '@/modules/repository/domain/platform-refund'
import { Notice, send, useJson } from '../shared'

const endpoint = '/api/admin/repository'

export default function PurchaseRefund({ onRefund }: { onRefund: () => void }) {
  const { data: access } = useJson<{ allowed: boolean }>(`${endpoint}?view=platform-refund-access`)
  const [receiptId, setReceiptId] = useState('')
  const [ticketId, setTicketId] = useState('')
  const [review, setReview] = useState<PlatformRefundReview | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const locked = useRef(false)

  function clearReview() {
    setReview(null)
    setConfirmed(false)
    setMessage(null)
  }

  async function inspect(event: React.FormEvent) {
    event.preventDefault()
    if (locked.current) return
    locked.current = true
    clearReview()
    setBusy(true)
    try {
      const query = new URLSearchParams({ view: 'platform-refund', receiptId, ticketId })
      const response = await fetch(`${endpoint}?${query}`, { cache: 'no-store' })
      const result = await response.json() as { review?: PlatformRefundReview; error?: string }
      if (!response.ok || !result.review) throw Error(result.error || 'بازبینی انجام نشد.')
      setReview(result.review)
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'بازبینی انجام نشد.' })
    } finally { locked.current = false; setBusy(false) }
  }

  async function cancelAndRefund() {
    if (!review || review.state !== 'ELIGIBLE' || !confirmed || locked.current) return
    locked.current = true
    setBusy(true)
    clearReview()
    try {
      const result = await send<{ refund: { walletTxId: number } }>(endpoint, 'POST', {
        op: 'platform.refund', receiptId: review.receiptId, ticketId: review.ticketId, evidence: review.evidence, confirmed,
      })
      if (!result.ok || !result.data.refund?.walletTxId) {
        setMessage({ tone: 'error', text: `${result.ok ? 'نتیجهٔ ثبت مشخص نیست.' : result.error} پیش از اقدام دوباره وضعیت را بازبینی کنید.` })
        return
      }
      setMessage({ tone: 'ok', text: `اشتراک لغو شد و اعتبار با تراکنش ${result.data.refund.walletTxId.toLocaleString('fa-IR')} به کیف پول برگشت.` })
      onRefund()
    } finally { locked.current = false; setBusy(false) }
  }

  if (!access?.allowed) return null
  return <section className="sa-card" aria-labelledby="platform-refund-heading" aria-busy={busy}>
    <div className="sa-card-head"><h2 id="platform-refund-heading">لغو و بازپرداخت اشتراک پایه</h2></div>
    <p className="sa-hint">برای خرید اولیه‌ای که دامنه‌اش فعال نشده و سایتش تحویل داده نشده است، رسید و درخواست پشتیبانی مشتری را بازبینی کنید.</p>
    <form className="sa-form" onSubmit={inspect}>
      <div className="sa-grid">
        <label className="sa-field">شناسهٔ رسید<input className="input" dir="ltr" inputMode="numeric" required maxLength={10} value={receiptId} disabled={busy}
          onChange={event => { setReceiptId(latinDigits(event.target.value).replace(/\D/g, '')); clearReview() }} /></label>
        <label className="sa-field">شناسهٔ درخواست پشتیبانی<input className="input" dir="ltr" inputMode="numeric" required maxLength={10} value={ticketId} disabled={busy}
          onChange={event => { setTicketId(latinDigits(event.target.value).replace(/\D/g, '')); clearReview() }} /></label>
      </div>
      <div className="sa-row-actions"><button className="btn btn-ghost" type="submit" disabled={busy}>بازبینی بازپرداخت</button></div>
    </form>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    {review && <div className="sa-form">
      <p>حساب <bdi>{review.userId.toLocaleString('fa-IR')}</bdi> · مبلغ رسید <bdi>{BigInt(review.amountToman).toLocaleString('fa-IR')} تومان</bdi></p>
      <Link href={`/admin/tickets/${review.ticketId}`} className="btn btn-ghost btn-sm">دیدن درخواست پشتیبانی</Link>
      {review.state === 'REFUNDED' && <p role="status">بازپرداخت قبلاً در کیف پول ثبت شده است.</p>}
      {review.state === 'REVIEW_REQUIRED' && <p role="status">شرایط این رسید برای بازپرداخت از این مسیر کامل نیست و به بررسی دستی نیاز دارد.</p>}
      {review.state === 'ELIGIBLE' && <>
        <label className="sa-check"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />درخواست مشتری و بازگشت کامل مبلغ به کیف پول را تأیید می‌کنم.</label>
        <div className="sa-row-actions"><button className="btn btn-primary" type="button" disabled={!confirmed || busy} onClick={() => void cancelAndRefund()}>لغو اشتراک و ثبت بازپرداخت</button></div>
      </>}
    </div>}
  </section>
}
