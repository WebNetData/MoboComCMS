'use client'
import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { formatMoney } from '@/shared/money'
import { storeCheckoutLanguagePath, type StoreCheckoutLocale } from '@/modules/checkout/domain/language'
import type { TranslationLocale } from '@/i18n/publication-languages'
import styles from './shared-cart.module.css'
import type { GuestCartCopy } from '@/modules/store/domain/guest-cart-copy'
import type { SharedCartPageCopy } from '@/modules/store/domain/shared-cart-page-copy'
type Line = { productId: number; variantId: number | null; quantity: number; name: string; variantName: string; href: string; maxQuantity: number; currency: string; unitMinor: string; issue: string }
export type ShareView = { id: number; title: string; expiresAt: string; fingerprint: string; lines: Line[] }
class SharedCartError extends Error {}
async function read(response: Response) {
  const body = await response.json()
  if (!response.ok) throw new SharedCartError(typeof body.error === 'string' ? body.error : '')
  return body
}
export function ShareCartControl({ locale = 'fa', language = locale, copy }: { locale?: StoreCheckoutLocale; language?: string; copy?: GuestCartCopy['share'] } = {}) {
  const L = (fa: string, en: string) => locale === 'en' ? en : fa
  const [title, setTitle] = useState((copy?.defaultTitle ?? L('پیشنهاد خرید', 'Shopping suggestion'))), [result, setResult] = useState<{ href: string; id: number; version: number } | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false)
  const [shares, setShares] = useState<{ id: number; title: string; version: number; revokedAt: string | null }[]>([])
  const showError = (cause: unknown, fallback: string) =>
    setError(cause instanceof SharedCartError && cause.message && !copy ? cause.message : fallback)
  async function load() { try { const body = await fetch('/api/cart/share', { cache: 'no-store' }).then(read); setShares(body.shares) } catch (cause) { showError(cause, copy?.loadFailed ?? 'دریافت نشد') } }
  async function create() { setBusy(true); setError(''); setCopied(false); try { setResult(await fetch('/api/cart/share', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title }) }).then(read)); await load() } catch (cause) { showError(cause, copy?.createFailed ?? 'ثبت نشد') } finally { setBusy(false) } }
  async function revoke(id: number, version: number) { setBusy(true); setError(''); try { await fetch('/api/cart/share', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'revoke', id, version }) }).then(read); if (result?.id === id) setResult(null); await load() } catch (cause) { showError(cause, copy?.revokeFailed ?? 'لغو نشد') } finally { setBusy(false) } }
  const href = result ? storeCheckoutLanguagePath(result.href, language) : ''
  const shareUrl = href && typeof window !== 'undefined' ? new URL(href, window.location.origin).href : href
  return <details className={`${styles.card} ${styles.shareControl}`}><summary>{(copy?.heading ?? L('اشتراک‌گذاری ترکیب سبد', 'Share cart items'))}</summary><p>{(copy?.privacyDescription ?? L('یک کپی از کالاها و تعدادها می‌سازید؛ اطلاعات حساب، نشانی و پاسخ‌های سفارش ارسال نمی‌شود. لینک تا هفت روز معتبر است و هر دارندهٔ لینک آن را می‌بیند.', 'Anyone with the link can see a copy of the items and quantities for seven days. Your account details, address and order answers stay private.'))}</p><label>{(copy?.publicTitle ?? L('عنوان عمومی لینک', 'Public link title'))}<input className="input" maxLength={100} value={title} onChange={event => setTitle(event.target.value)} /></label><div className={styles.actions}><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void create()}>{(copy?.createLink ?? L('ساخت لینک سبد', 'Create cart link'))}</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void load()}>{(copy?.manageLinks ?? L('مدیریت لینک‌های ساخته‌شده', 'Manage existing links'))}</button></div>
    {error && <p role="alert">{error}</p>}{result && <div role="status"><Link href={href}>{(copy?.viewSharedCart ?? L('مشاهدهٔ سبد مشترک', 'View shared cart'))}</Link><input aria-label={(copy?.shareableLink ?? L('لینک قابل اشتراک سبد', 'Shareable cart link'))} className="input" readOnly value={shareUrl} /><button type="button" className="btn" onClick={() => { void navigator.clipboard.writeText(shareUrl).then(() => setCopied(true), () => setError((copy?.copyFromField ?? L('لینک را از کادر کپی کنید', 'Copy the link from the text field.')))) }}>{copied ? (copy?.copied ?? L('کپی شد', 'Copied')) : (copy?.copyLink ?? L('کپی لینک', 'Copy link'))}</button></div>}
    {!!shares.length && <ul>{shares.map(share => <li key={share.id}>{share.title} #{share.id} · {share.revokedAt ? (copy?.revoked ?? L('لغوشده', 'Revoked')) : <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void revoke(share.id, share.version)}>{(copy?.revokeLink ?? L('لغو دسترسی این لینک', 'Revoke this link'))}</button>}</li>)}</ul>}
  </details>
}
export default function SharedCart({ token, language, copy, quantityLabel }: {
  token: string; language: 'fa' | TranslationLocale; copy: SharedCartPageCopy; quantityLabel: string
}) {
  const [view, setView] = useState<ShareView | null>(null), [selected, setSelected] = useState<Line[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState(false), [confirmed, setConfirmed] = useState(false), [added, setAdded] = useState(false), [reviewed, setReviewed] = useState(false)
  const [requestId, setRequestId] = useState('')
  const moneyLocale = language === 'fa' ? 'fa-IR' : language === 'en' ? 'en-US' : language
  async function refresh(lines?: Line[]) {
    setBusy(true); setError(''); setConfirmed(false)
    try { const next: ShareView = await fetch(`/api/cart/share/${token}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'preview', lines }) }).then(read); setView(next); setSelected(next.lines); setReviewed(true); setRequestId(crypto.randomUUID()) } catch (cause) { setError(language === 'fa' && cause instanceof SharedCartError && cause.message ? cause.message : copy.previewFailed) } finally { setBusy(false) }
  }
  useEffect(() => { const controller = new AbortController(); setBusy(true); fetch(`/api/cart/share/${token}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'preview' }), signal: controller.signal }).then(read).then((next: ShareView) => { if (!controller.signal.aborted) { setView(next); setSelected(next.lines); setReviewed(true); setRequestId(crypto.randomUUID()) } }).catch(cause => { if (!controller.signal.aborted) setError(language === 'fa' && cause instanceof SharedCartError && cause.message ? cause.message : copy.previewFailed) }).finally(() => { if (!controller.signal.aborted) setBusy(false) }); return () => controller.abort() }, [token, language, copy.previewFailed])
  async function add() {
    if (!confirmed || !reviewed || !view) return
    setBusy(true); setError('')
    try { await fetch(`/api/cart/share/${token}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lines: selected, confirmed, fingerprint: view.fingerprint, requestId }) }).then(read); setAdded(true); window.dispatchEvent(new Event('cart:changed')) } catch (cause) { setError(language === 'fa' && cause instanceof SharedCartError && cause.message ? cause.message : copy.addFailed); setConfirmed(false) } finally { setBusy(false) }
  }
  return <section className={`container content-surface ${styles.page}`} aria-label={copy.title}>
    <h1>{view?.title ? <bdi>{view.title}</bdi> : copy.title}</h1>
    <p className={styles.intro}>{copy.intro}</p>
    {error && <p role="alert">{error}</p>}{busy && <p role="status">{copy.loading}</p>}
    {added ? <div role="status"><h2>{copy.added}</h2><Link className="btn btn-primary" href={storeCheckoutLanguagePath('/cart', language)}>{copy.openCart}</Link></div> : <>
      <ul className={styles.lines}>{selected.map((line, index) => <li className={styles.card} key={`${line.productId}:${line.variantId}`}>
        <h2>{line.href ? <Link href={line.href}><bdi>{line.name}</bdi></Link> : <bdi>{line.name}</bdi>}</h2>
        <p><bdi>{line.variantName}</bdi></p>
        {line.currency && <p>{copy.unitPrice.replace('{price}', formatMoney(BigInt(line.unitMinor), line.currency, moneyLocale))}</p>}
        {line.issue && <p role="status" lang="fa" dir="rtl">{line.issue}</p>}
        <label className={styles.quantity}>{quantityLabel} <bdi>{line.name}</bdi><input className="input" type="number" min={1} max={999} value={line.quantity} disabled={busy} onChange={event => {
          setSelected(rows => rows.map((row, i) => i === index ? { ...row, quantity: Number(event.target.value) } : row)); setReviewed(false); setConfirmed(false)
        }} /></label>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => {
          setSelected(rows => rows.filter((_, i) => i !== index)); setReviewed(false); setConfirmed(false)
        }}>{copy.remove}</button>
      </li>)}</ul>
      <button type="button" className="btn" disabled={busy || !selected.length} onClick={() => void refresh(selected)}>{copy.refresh}</button>
      {view && <div className={styles.actions}>
        <label className={styles.confirmation}><input type="checkbox" checked={confirmed} disabled={!reviewed || busy} onChange={event => setConfirmed(event.target.checked)} /> {copy.confirm}</label>
        <button type="button" className="btn btn-primary" disabled={!confirmed || !reviewed || busy || !selected.length || !!view.lines.some(line => line.issue)} onClick={() => void add()}>{copy.add}</button>
        <p><Link href={`/admin/store/quotations?shared=${token}`}>{copy.quotation}</Link></p>
      </div>}
    </>}{!view && <button type="button" className="btn" disabled={busy} onClick={() => void refresh()}>{copy.retry}</button>}
  </section>
}
