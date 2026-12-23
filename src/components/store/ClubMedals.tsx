'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/LocaleProvider'
import { CLUB_MEDALS, type ClubMedal, type ClubMedalId } from '@/modules/store/domain/club-medals'

type MedalShelf = { enabled: boolean; medals: ClubMedal[] }
const englishMedals: Record<ClubMedalId, { name: string; condition: string }> = {
  store: { name: 'MoboCom shopper', condition: 'Earn points from a paid or completed order.' },
  journal: { name: 'Magazine reader', condition: 'Post an approved comment on a public article.' },
  cinema: { name: 'Cinema fan', condition: 'Have an approved review with recorded experience for a public movie or series.' },
  music: { name: 'MoboCom listener', condition: 'Have an approved review with recorded experience for a public track or album.' },
  games: { name: 'Games enthusiast', condition: 'Have an approved review with recorded experience for a public game.' },
  software: { name: 'Software enthusiast', condition: 'Have an approved review with recorded experience for a public software listing.' },
  forum: { name: 'Badged forum member', condition: 'Hold one of the active forum badges.' },
  community: { name: 'Community contributor', condition: 'Have a post visible to everyone from your public profile.' },
  businesses: { name: 'Business reviewer', condition: 'Have an approved written review on a public business profile.' },
  'prompt-master': { name: 'Prompt Master member', condition: 'Pin an output in your Prompt Master history.' },
  forms: { name: 'MoboCom forms participant', condition: 'Send a valid response through a public site form.' },
  hosting: { name: 'MoboCom Cloud member', condition: 'Have an active MoboCom Cloud service in your account.' },
  membership: { name: 'MoboCom VIP member', condition: 'Have an active VIP subscription in your account.' },
  studios: { name: 'Studio supporter', condition: 'Add a public game or software developer or publisher to your favourites.' },
  celebrities: { name: 'Artist supporter', condition: 'Add a public cinema or music artist to your favourites.' },
  'mobocom-pay': { name: 'MoboCom Pay merchant', condition: 'Have an active MoboCom Pay merchant account.' },
}

export default function ClubMedals() {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const L = (english: string, persian: string) => fa ? persian : english
  const [shelf, setShelf] = useState<MedalShelf>()
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')

  async function load() {
    setShelf(undefined)
    setState('loading')
    const response = await fetch('/api/store/club?view=medals', { cache: 'no-store' }).catch(() => null)
    const body = await response?.json().catch(() => null)
    if (response?.ok && body) {
      setShelf(body)
      setState('idle')
    } else {
      setState('error')
    }
  }

  return <section className="card lc-history lc-medals" aria-labelledby="club-medals">
    <h2 id="club-medals">{L('Section medals', 'مدال‌های بخش‌ها')}</h2>
    <details onToggle={event => {
      if (event.currentTarget.open && state !== 'loading') void load()
    }}>
      <summary>{L('Show medals and requirements', 'نمایش مدال‌ها و شرایط دریافت')}</summary>
      {state === 'loading' && <p role="status">{L('Checking medals…', 'در حال بررسی مدال‌ها…')}</p>}
      {state === 'error' && <div className="lc-medals-error">
        <p role="alert">{L('Medals could not be loaded.', 'مدال‌ها بارگذاری نشدند.')}</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>{L('Try again', 'تلاش دوباره')}</button>
      </div>}
      {shelf?.enabled === false && <p>{L('The Customer Club is currently disabled.', 'باشگاه مشتریان فعلاً فعال نیست.')}</p>}
      {shelf?.enabled && <ul className="lc-medal-list">
        {shelf.medals.map(medal => {
          const definition = fa ? CLUB_MEDALS[medal.id] : englishMedals[medal.id]
          return <li key={medal.id}>
            <strong>{definition.name}</strong>
            <span className={medal.earned ? 'lc-medal-earned' : 'muted'}>{medal.earned ? L('Earned', 'کسب شده') : L('Not earned', 'کسب نشده')}</span>
            <p className="muted">{definition.condition}</p>
          </li>
        })}
      </ul>}
    </details>
  </section>
}
