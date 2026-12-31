'use client'

import { useRef, useState, type FormEvent } from 'react'
import Link from '@/components/AppLink'
import { useI18n } from '@/i18n/LocaleProvider'
import { membershipPlansPath } from '@/modules/membership/domain/presentation'
import { latinDigits } from '@/shared/text/digits'
import { newIdempotencyKey } from '@/shared/security/idempotency'

type Attempt = { points: number; pointValueToman: number; requestId: string }
type Notice =
  | { status: 'done'; points: number; toman: number }
  | { status: 'unknown' | 'failed'; error?: string; code?: string }
  | { status: 'key-failed' }
const formats = { fa: new Intl.NumberFormat('fa-IR'), en: new Intl.NumberFormat('en-US') }

function readAttempt(storageKey: string): Attempt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey) || 'null')
    return value && typeof value.requestId === 'string' && Number.isSafeInteger(value.points) &&
      value.points > 0 && Number.isSafeInteger(value.pointValueToman) && value.pointValueToman > 0 ? value : null
  } catch {
    return null
  }
}

function saveAttempt(storageKey: string, attempt: Attempt | null) {
  try {
    if (attempt) sessionStorage.setItem(storageKey, JSON.stringify(attempt))
    else sessionStorage.removeItem(storageKey)
  } catch {
    // A restricted browser can still retry the same request while the page stays open.
  }
}

async function submitConversion(memberId: number, attempt: Attempt, retry: boolean): Promise<Notice> {
  const response = await fetch('/api/store/club', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op: 'redeem', memberId, ...attempt }),
  }).catch(() => null)
  const result = await response?.json().catch(() => null)
  if (!response || !result || response.status >= 500 || response.status === 429 ||
    result.code === 'CLUB_CONVERSION_RETRY' || result.code === 'CLUB_MEMBER_CHANGED' ||
    (retry && [401, 403, 404].includes(response.status))) {
    return { status: 'unknown', error: result?.error, code: result?.code }
  }
  if (response.ok) {
    if (result.points !== attempt.points || result.toman !== attempt.points * attempt.pointValueToman) {
      return { status: 'unknown' }
    }
    return { status: 'done', points: result.points, toman: result.toman }
  }
  return { status: 'failed', error: result.error, code: result.code }
}

function conversionMessage(notice: Notice | undefined, uncertain: boolean, fa: boolean) {
  const format = formats[fa ? 'fa' : 'en']
  if (!notice) return uncertain
    ? (fa ? 'نتیجهٔ درخواست قبلی مشخص نیست. همین تبدیل را دوباره بررسی کنید.' : 'The previous result is unknown. Check the same conversion again.')
    : ''
  if (notice.status === 'done') return fa
    ? `${format.format(notice.points)} امتیاز به ${format.format(notice.toman)} تومان اعتبار کیف پول تبدیل شد.`
    : `${format.format(notice.points)} points converted to ${format.format(notice.toman)} toman in wallet credit.`
  if (notice.status === 'key-failed') return fa ? 'شناسهٔ امن تبدیل ساخته نشد.' : 'Could not prepare the conversion. Try again.'
  if (!fa && notice.code === 'CLUB_MEMBER_CHANGED') return 'Your account changed. Reopen the club before checking the conversion.'
  if (!fa && notice.code === 'CLUB_RATE_CHANGED') return 'The conversion rate changed. Check the new amount before confirming.'
  if (notice.status === 'unknown') return fa
    ? notice.error || 'نتیجهٔ تبدیل مشخص نیست. همین درخواست را دوباره بررسی کنید.'
    : 'The conversion result is unknown. Check the same request again.'
  return fa ? notice.error || 'تبدیل انجام نشد.' : 'Could not convert your points. Check the amount and try again.'
}

function RedemptionResult({ notice, uncertain, membership, fa }: { notice?: Notice; uncertain: boolean; membership: boolean; fa: boolean }) {
  const done = notice?.status === 'done'
  return <>
    <p role="status" className={notice ? `gc-notice ${done ? 'is-ok' : 'is-bad'}` : undefined}>
      {conversionMessage(notice, uncertain, fa)}
    </p>
    {done && <div className="lc-redemption-links">
      <Link href="/dashboard/wallet">{fa ? 'کیف پول' : 'Wallet'}</Link>
      <Link href={fa ? '/products' : '/en/products'}>{fa ? 'خرید کالا' : 'Shop products'}</Link>
      {membership && <Link href={membershipPlansPath(fa ? 'fa' : 'en')}>{fa ? 'خرید اشتراک ویژه' : 'Shop VIP memberships'}</Link>}
    </div>}
  </>
}

export default function ClubRedemption({ memberId, balance, rate, minimum, membership, onRefresh }: {
  memberId: number; balance: number; rate: number; minimum: number; membership: boolean; onRefresh: () => Promise<void>
}) {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const format = formats[fa ? 'fa' : 'en']
  const storageKey = 'mobocom.club-redemption.' + memberId
  const [previous] = useState(() => readAttempt(storageKey))
  const [input, setInput] = useState(previous ? String(previous.points) : '')
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(!!previous)
  const [notice, setNotice] = useState<Notice>()
  const pending = useRef<Attempt>(previous)
  const points = Number(input)
  const canConvert = rate > 0 && Number.isSafeInteger(points) && points >= minimum && points <= balance
  const canSubmit = !busy && (canConvert || uncertain)
  const inputDisabled = busy || uncertain || rate <= 0

  async function convert(event: FormEvent) {
    event.preventDefault()
    if (!canSubmit) return
    try {
      pending.current ??= { points, pointValueToman: rate, requestId: newIdempotencyKey('club').slice(5) }
    } catch {
      setNotice({ status: 'key-failed' })
      return
    }
    saveAttempt(storageKey, pending.current)
    setBusy(true)
    setNotice(undefined)
    try {
      const result = await submitConversion(memberId, pending.current, uncertain)
      setNotice(result)
      setUncertain(result.status === 'unknown')
      if (result.status === 'unknown') return
      pending.current = null
      saveAttempt(storageKey, null)
      if (result.status === 'done') setInput('')
      if (result.status === 'done' || (result.status === 'failed' && result.code === 'CLUB_RATE_CHANGED')) await onRefresh()
    } finally {
      setBusy(false)
    }
  }

  const pointsLabel = fa ? 'تعداد امتیاز' : 'Points to convert'
  const rateLabel = fa
    ? `هر امتیاز ${format.format(rate)} تومان اعتبار دارد. حداقل تبدیل ${format.format(minimum)} امتیاز است.`
    : `Each point is worth ${format.format(rate)} toman. The minimum conversion is ${format.format(minimum)} points.`
  return <form className="card lc-redeem" aria-labelledby="club-redemption" onSubmit={convert}>
    <h2 id="club-redemption">{fa ? 'تبدیل امتیاز به اعتبار' : 'Convert points to wallet credit'}</h2>
    <p className="muted">{rate > 0 ? rateLabel : (fa ? 'تبدیل امتیاز فعلاً فعال نیست.' : 'Point conversion is currently unavailable.')}</p>
    <p className="muted">{fa
      ? `از اعتبار کیف پول برای خرید تومانی کالا${membership ? ' و اشتراک ویژه' : ''} استفاده کنید.`
      : `Use wallet credit for toman purchases of products${membership ? ' and VIP memberships' : ''}.`}</p>
    <div className="lc-redeem-row">
      <input className="input num" inputMode="numeric" value={input} onChange={e => setInput(latinDigits(e.target.value).replace(/[^\d]/g, ''))}
        aria-label={pointsLabel} placeholder={pointsLabel} disabled={inputDisabled} />
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setInput(String(balance))} disabled={inputDisabled || !balance}>{fa ? 'همه' : 'Use all'}</button>
      <button type="submit" className="btn btn-primary" disabled={!canSubmit}>
        {busy ? (fa ? 'در حال بررسی…' : 'Checking…') : uncertain ? (fa ? 'بررسی دوبارهٔ تبدیل' : 'Check conversion again') : (fa ? 'تبدیل' : 'Convert')}
      </button>
    </div>
    {canConvert && <p className="lc-value"><b className="num">{format.format(points * rate)}</b> {fa ? 'تومان اعتبار کیف پول' : 'toman in wallet credit'}</p>}
    <RedemptionResult notice={notice} uncertain={uncertain && !busy} membership={membership} fa={fa} />
  </form>
}
