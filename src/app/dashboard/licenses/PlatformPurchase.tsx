'use client'

import { useEffect, useState } from 'react'
import type { PlatformOffer, PlatformReceipt } from '@/modules/repository/domain/platform-commerce'
import Link from '@/components/AppLink'
import { lookupReceipt, pendingKey, readPending, termDate, toman, type PendingPurchase } from './platform-purchase-client'

export default function PlatformPurchase({ onPurchased }: { onPurchased: () => void }) {
  const [offer, setOffer] = useState<PlatformOffer | null>(null)
  const [months, setMonths] = useState<1 | 12>(1)
  const [review, setReview] = useState<PendingPurchase | null>(null)
  const [pending, setPending] = useState<PendingPurchase | null>(null)
  const [receipt, setReceipt] = useState<PlatformReceipt | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    void fetch('/api/repo/platform', { cache: 'no-store', signal: controller.signal }).then(async response => {
      const data = await response.json() as PlatformOffer & { error?: string }
      if (!response.ok) throw Error(data.error || 'دریافت شرایط اشتراک انجام نشد')
      if (!controller.signal.aborted) { setOffer(data); setPending(readPending(data.userId)) }
    }).catch((error: Error) => { if (!controller.signal.aborted) setNotice(error.message) })
    return () => controller.abort()
  }, [revision])

  function completed(value: PlatformReceipt, command: PendingPurchase) {
    try { sessionStorage.removeItem(pendingKey(command.owner)) } catch { /* The confirmed server receipt remains authoritative. */ }
    setReceipt(value); setPending(null); setReview(null); setNotice('خرید ثبت شد؛ تمدید بعدی خودکار نیست.')
    setRevision(value => value + 1); onPurchased()
  }
  async function checkPending() {
    if (!pending) return
    setBusy(true)
    try {
      const found = await lookupReceipt(pending.command.requestId)
      if (found) completed(found, pending)
      else setNotice('رسیدی ثبت نشده است. برای پیگیری، فقط همین درخواست را دوباره ارسال کنید؛ درخواست تازه‌ای ساخته نمی‌شود.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'نتیجه نامشخص است') }
    finally { setBusy(false) }
  }
  function prepare() {
    if (!offer?.available || pending) return
    const license = offer.license?.status === 'ACTIVE' ? offer.license : null
    const term = license?.months ?? months
    setReceipt(null); setNotice('')
    setReview({ owner: offer.userId, price: term === 1 ? offer.pricing.monthlyMinor : offer.pricing.yearlyMinor, command: { requestId: crypto.randomUUID(), operation: license ? 'RENEW' : 'BUY', months: term, quoteHash: offer.quoteHash, ...(license ? { licenseId: license.id, expectedUntil: license.entitlementUntil } : {}) } })
  }
  async function submit(command: PendingPurchase, retry = false) {
    if (busy || command.owner !== offer?.userId) return
    setBusy(true); setNotice('')
    try {
      // Persist only the nonsecret nonce and reviewed terms before sending any money command.
      sessionStorage.setItem(pendingKey(command.owner), JSON.stringify(command))
      setPending(command); setReview(null)
      if (retry) { const found = await lookupReceipt(command.command.requestId); if (found) { completed(found, command); return } }
      const response = await fetch('/api/repo/platform', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Platform-Account': String(command.owner) }, body: JSON.stringify(command.command) })
      const result = await response.json() as { receipt?: PlatformReceipt; error?: string }
      if (response.ok && result.receipt) { completed(result.receipt, command); return }
      if (!retry && response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) {
        // A definite business rejection of the first attempt rolled back its transaction.
        sessionStorage.removeItem(pendingKey(command.owner)); setPending(null)
      }
      setNotice(result.error || 'نتیجه نامشخص است؛ ابتدا نتیجهٔ همان درخواست را بررسی کنید.')
    } catch { setNotice('ارتباط قطع شد یا ذخیرهٔ وضعیت مرورگر ممکن نیست. پیش از هر پرداخت تازه، نتیجهٔ همین درخواست را بررسی کنید.') }
    finally { setBusy(false) }
  }
  const license = offer?.license?.status === 'ACTIVE' ? offer.license : null
  const term = license?.months ?? months
  const price = offer ? (term === 1 ? offer.pricing.monthlyMinor : offer.pricing.yearlyMinor) : '0'
  const insufficient = offer ? BigInt(offer.balanceMinor) < BigInt(price) : false
  return <section className="dash-card" aria-labelledby="platform-purchase-heading" aria-busy={busy}>
    <div className="dash-card-head"><div><h2 id="platform-purchase-heading">اشتراک پایه موبوکام</h2><p>هسته و مجله برای یک سایت؛ خرید و تمدید دستی از کیف پول</p></div></div>
    {notice && <p role="status" aria-live="polite">{notice}</p>}
    {!offer ? <><p>در حال دریافت شرایط اشتراک</p><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setRevision(value => value + 1)}>تلاش دوباره</button></> : <>
      <p>ماهانه {toman(offer.pricing.monthlyMinor)} · سالانه {toman(offer.pricing.yearlyMinor)}</p>
      <p>موجودی قابل استفاده: {toman(offer.balanceMinor)}</p>
      {license && <p>پایان استفاده: {termDate(license.entitlementUntil)} · به‌روزرسانی تا {license.updatesUntil ? termDate(license.updatesUntil) : 'بدون محدودیت زمانی'}</p>}
      {!offer.available && <p className="sa-hint">{offer.reason}</p>}
      {pending ? <div>
        <p>درخواست {pending.command.operation === 'BUY' ? 'خرید' : 'تمدید'} {pending.command.quoteHash === offer.quoteHash ? `به مبلغ ${toman(pending.command.months === 1 ? offer.pricing.monthlyMinor : offer.pricing.yearlyMinor)}` : 'با شرایط قبلی'} در انتظار تعیین نتیجه است.</p>
        <p className="sa-hint">شناسه: <code dir="ltr">{pending.command.requestId}</code></p>
        <div className="pr-actions"><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void checkPending()}>بررسی نتیجهٔ درخواست</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void submit(pending, true)}>ارسال دوبارهٔ همین درخواست</button></div>
      </div> : review ? <div>
        <p>{review.command.operation === 'BUY' ? 'خرید' : 'تمدید'} {review.command.months === 1 ? 'یک‌ماهه' : 'یک‌ساله'} برای یک سایت، با برداشت {toman(review.price)} از کیف پول.</p>
        <p className="sa-hint">تمدید روی همین کلید و با همان مدت انجام می‌شود. هیچ تمدید یا برداشت خودکاری فعال نمی‌شود.</p>
        <div className="pr-actions"><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void submit(review)}>تأیید و پرداخت {toman(review.price)}</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setReview(null)}>انصراف</button></div>
      </div> : <div>
        {!license && <label className="sa-field"><span>مدت اشتراک</span><select className="input" value={months} onChange={event => setMonths(event.target.value === '12' ? 12 : 1)} disabled={busy || !offer.available}><option value="1">یک ماه</option><option value="12">یک سال</option></select></label>}
        {offer.available && insufficient && <>
          <p className="sa-hint">موجودی کیف پول برای این دوره کافی نیست.</p>
          <p className="sa-hint">پس از شارژ، از «اشتراک و لایسنس‌ها» به این صفحه برگردید و شرایط خرید را دوباره بررسی کنید.</p>
        </>}
        <div className="pr-actions">
          {offer.available && insufficient && <Link href="/dashboard/wallet" className="btn btn-ghost">شارژ کیف پول</Link>}
          <button type="button" className="btn btn-primary" disabled={busy || !offer.available || insufficient} onClick={prepare}>{license ? 'بررسی تمدید اشتراک' : 'بررسی خرید اشتراک'}</button>
        </div>
      </div>}
      {notice && !pending && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setReview(null); setRevision(value => value + 1) }}>دریافت شرایط تازه</button>}
      {receipt && <p role="status">رسید {receipt.id.toLocaleString('fa-IR')} · {toman(receipt.priceMinor)} · پایان استفاده: {termDate(receipt.entitlementUntil)}</p>}
    </>}
  </section>
}
