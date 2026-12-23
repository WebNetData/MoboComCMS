'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/LocaleProvider'
import { missionSlots, type ClubMission } from '@/modules/store/domain/club-missions'

const dates = {
  fa: new Intl.DateTimeFormat('fa-IR', { month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' }),
  en: new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' }),
}
const progressLabels = {
  fa: { visit: 'روز حضور ثبت‌شده', review: 'نقد تأییدشدهٔ کالا', 'journal-comment': 'مقاله با دیدگاه تأییدشده' },
  en: { visit: 'check-in days recorded', review: 'approved product reviews', 'journal-comment': 'articles with an approved comment' },
}

type MissionStatus =
  | { kind: 'awarded'; points: number; title: string }
  | { kind: 'failed'; code: unknown; error?: string }
  | { kind: 'duplicate' | 'unknown' }

function missionError(code: unknown) {
  if (code === 'MISSION_CHANGED') return 'This mission has changed. Check the refreshed mission before claiming again.'
  if (code === 'MISSION_INCOMPLETE') return 'You have not met the requirements for this mission yet.'
  if (code === 'NEED_LOGIN') return 'Sign in to claim this reward.'
  return 'The mission reward could not be claimed.'
}

export default function ClubMissionPanel({ missions, onRefresh }: { missions: ClubMission[]; onRefresh: () => Promise<void> }) {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const lang = fa ? 'fa' : 'en'
  const format = (value: number) => value.toLocaleString(fa ? 'fa-IR' : 'en-US')
  const L = (english: string, persian: string) => fa ? persian : english
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<MissionStatus>()
  if (!missions.length) return null

  async function claim(mission: ClubMission) {
    if (busy) return
    setBusy(true)
    setStatus(undefined)
    try {
      const response = await fetch('/api/store/club', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ op: 'mission', id: mission.id, version: mission.version, periodStart: mission.periodStart }),
      })
      const result = await response.json()
      if (!response.ok) {
        setStatus({ kind: 'failed', code: result.code, error: result.error })
        if (response.status === 409) await onRefresh()
        return
      }
      setStatus(result.claimed ? { kind: 'awarded', points: result.points, title: mission.title } : { kind: 'duplicate' })
      await onRefresh()
    } catch {
      setStatus({ kind: 'unknown' })
    } finally {
      setBusy(false)
    }
  }

  return <section className="card lc-redeem" aria-labelledby="club-mission-title">
    <h2 id="club-mission-title">{L('Club missions', 'مأموریت‌های باشگاه')}</h2>
    <ul className="lc-missions" role="list">{missions.map(mission => {
      const { period, activity } = missionSlots[mission.id]
      return <li key={mission.id}>
        <h3 dir="auto">{mission.title}</h3>
        <p className="muted">{period === 'weekly' ? L('Weekly', 'هفتگی') : L('Daily', 'روزانه')} · {format(mission.points)} {L(mission.points === 1 ? 'point' : 'points', 'امتیاز')}</p>
        <p className="muted">{L('Until ', 'تا شروع ')}<time dateTime={mission.nextPeriodStart}>{dates[lang].format(new Date(mission.nextPeriodStart + 'T00:00:00Z'))}</time>{L(' Tehran time', ' به وقت تهران')}</p>
        <p>{format(mission.progress)} {L('of', 'از')} {format(mission.target)} {progressLabels[lang][activity]}</p>
        <progress value={mission.progress} max={mission.target} aria-label={mission.title} />
        <button type="button" className="btn btn-ghost" disabled={busy || mission.claimed || !mission.eligible || mission.progress < mission.target} onClick={() => void claim(mission)}>
          {mission.claimed ? L('Reward claimed', 'پاداش ثبت شد') : mission.eligible ? L('Claim reward', 'دریافت پاداش') : L('Earn purchase points to unlock', 'پس از کسب امتیاز خرید')}
        </button>
      </li>
    })}</ul>
    <p role="status">
      {status?.kind === 'awarded' && <>
        {format(status.points)}{L(status.points === 1 ? ' point awarded for “' : ' points awarded for “', ' امتیاز برای «')}
        <bdi dir="auto">{status.title}</bdi>{L('”.', '» ثبت شد.')}
      </>}
      {status?.kind === 'failed' && (fa ? status.error || 'ثبت پاداش ممکن نشد.' : missionError(status.code))}
      {status?.kind === 'duplicate' && L('The reward for this period has already been claimed.', 'پاداش این دوره قبلاً ثبت شده است.')}
      {status?.kind === 'unknown' && L('The reward status is unknown. Reload the page to check.', 'نتیجهٔ دریافت پاداش مشخص نیست. برای بررسی، صفحه را تازه کنید.')}
    </p>
  </section>
}
