'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import { useI18n } from '@/i18n/LocaleProvider'
import type { ClubLeaderboard as Leaderboard } from '@/modules/store/domain/club-leaderboard'

const endpoint = '/api/store/club?view=leaderboard'
type LeaderboardStatus = { kind: 'load-error' | 'change-error'; error?: string; code?: unknown } | { kind: 'joined' | 'left' }

function statusMessage(status: LeaderboardStatus | undefined, fa: boolean) {
  switch (status?.kind) {
    case 'load-error':
      if (fa) return status.error || 'رتبه‌بندی بارگذاری نشد. دوباره تلاش کنید.'
      if (status.code === 'NEED_LOGIN') return 'Sign in to view the leaderboard.'
      return 'The leaderboard could not be loaded. Try again.'
    case 'change-error':
      if (fa) return status.error || 'نتیجهٔ تغییر مشخص نیست. وضعیت مشارکت را دوباره بررسی کنید.'
      if (status.code === 'NEED_LOGIN') return 'Sign in to change your participation.'
      return 'The change could not be confirmed. Check your participation status again.'
    case 'joined': return fa ? 'مشارکت شما ثبت شد.' : 'You joined the leaderboard.'
    case 'left': return fa ? 'انصراف شما ثبت شد.' : 'You opted out of the leaderboard.'
    default: return ''
  }
}

function LeaderboardDetails({ data }: { data: Leaderboard }) {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const L = (english: string, persian: string) => fa ? persian : english
  if (!data.enabled) return <p>{data.optedIn
    ? L('The club is disabled. You can still opt out of the leaderboard.', 'باشگاه غیرفعال است. می‌توانید از رتبه‌بندی انصراف دهید.')
    : L('You are not participating in the leaderboard.', 'در رتبه‌بندی مشارکت ندارید.')}</p>

  return <>
    {!data.publicProfile && <p>
      {L('To appear on the leaderboard, you need a ', 'برای نمایش در رتبه‌بندی به ')}
      <Link href="/dashboard/public-profile">{L('public profile and username', 'پروفایل عمومی و نام کاربری')}</Link>
      {L('.', ' نیاز دارید.')}
      {data.optedIn && L(' Your participation will resume if your profile becomes public again.', ' با عمومی‌شدن دوبارهٔ پروفایل، مشارکت قبلی شما برقرار می‌شود.')}
    </p>}
    {data.entries.length ? <table aria-labelledby="club-leaderboard">
      <thead><tr><th scope="col">{L('Rank', 'رتبه')}</th><th scope="col">{L('Username', 'نام کاربری')}</th><th scope="col">{L('Tier', 'سطح')}</th></tr></thead>
      <tbody>{data.entries.map(entry => <tr key={entry.username}>
        <td className="num">{entry.rank.toLocaleString(fa ? 'fa-IR' : 'en-US')}</td>
        <td><bdi dir="ltr">@{entry.username}</bdi>{entry.self && L(' (you)', ' (شما)')}</td>
        <td><bdi dir="auto">{entry.tier}</bdi></td>
      </tr>)}</tbody>
    </table> : <p>{L('No members appear on the leaderboard yet.', 'هنوز عضوی در جدول نیست.')}</p>}
  </>
}

export default function ClubLeaderboard({ enabled }: { enabled: boolean }) {
  const { locale } = useI18n()
  const L = (english: string, persian: string) => locale === 'fa' ? persian : english
  const [data, setData] = useState<Leaderboard>()
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState<LeaderboardStatus>()

  async function load() {
    const response = await fetch(endpoint, { cache: 'no-store' }).catch(() => null)
    const result = await response?.json().catch(() => null)
    if (!response?.ok || !result) {
      setData(undefined)
      setStatus({ kind: 'load-error', error: result?.error, code: result?.code })
      return
    }
    setData(result)
  }

  async function show() {
    setPending(true)
    setStatus(undefined)
    await load()
    setPending(false)
  }

  async function change(optIn: boolean) {
    setPending(true)
    setStatus(undefined)
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ optIn }),
    }).catch(() => null)
    const result = await response?.json().catch(() => null)
    if (response?.ok) {
      setStatus({ kind: optIn ? 'joined' : 'left' })
      await load()
    } else {
      setStatus({ kind: 'change-error', error: result?.error, code: result?.code })
    }
    setPending(false)
  }

  return <section className="card lc-history lc-leaderboard" aria-labelledby="club-leaderboard">
    <h2 id="club-leaderboard">{L('Club leaderboard', 'رتبه‌بندی باشگاه')}</h2>
    {(data?.enabled ?? enabled) && <p>{L('The top 20 members are ranked by points earned. If you join, members can see your public username, tier and rank.', '۲۰ نفر بر اساس امتیازهای کسب‌شده رتبه‌بندی می‌شوند. با مشارکت اختیاری، نام کاربری عمومی، سطح و رتبهٔ شما برای اعضا نمایش داده می‌شود.')}</p>}
    <div className="lc-leaderboard-actions">
      <button type="button" className="btn btn-ghost" disabled={pending} onClick={() => void show()}>
        {data ? L('Refresh leaderboard', 'بازخوانی رتبه‌بندی') : enabled ? L('Show leaderboard', 'نمایش رتبه‌بندی') : L('Check participation status', 'بررسی وضعیت مشارکت')}
      </button>
      {data && (data.optedIn || (data.enabled && data.publicProfile)) && <button
        type="button"
        className={data.optedIn ? 'btn btn-ghost' : 'btn btn-primary'}
        disabled={pending}
        onClick={() => void change(!data.optedIn)}
      >{data.optedIn ? L('Opt out of the leaderboard', 'انصراف از رتبه‌بندی') : L('Join the leaderboard', 'شرکت در رتبه‌بندی')}</button>}
    </div>
    {data && <LeaderboardDetails data={data} />}
    <p role="status">{pending ? L('Checking…', 'در حال بررسی…') : statusMessage(status, locale === 'fa')}</p>
  </section>
}
