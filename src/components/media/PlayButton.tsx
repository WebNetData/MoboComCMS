'use client'
import { useSyncExternalStore } from 'react'
import { contentPath } from '@/platform/routing/aliases'

import Link from '@/components/AppLink'
import { sized } from '@/shared/media/image'
import { useI18n } from '@/i18n/LocaleProvider'
import { usePlayer } from './MusicPlayer'
import type { PlayerTrack } from './player-types'
import TrackActions from './TrackActions'

function PlaybackIcon({ playing, large }: { playing: boolean; large: boolean }) {
  if (!large) return playing ? '❚❚' : '▶'
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
    {playing ? <path d="M5 5a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zm9 0a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2z" />
      : <path d="M5 5.2a2 2 0 0 1 3-1.73l12 6.8a2 2 0 0 1 0 3.46l-12 6.8a2 2 0 0 1-3-1.73z" />}
  </svg>
}

/** Play / pause control bound to the site-wide player. */
export function PlayButton({ tracks, index = 0, variant = 'round', label, fromAccount = false }: { tracks: PlayerTrack[]; index?: number; variant?: 'round' | 'big' | 'overlay'; label?: string; fromAccount?: boolean }) {
  const player = usePlayer()
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const track = tracks[index]
  if (!player || !track) return null
  const active = player.current?.id === track.id
  const playing = active && player.playing
  const text = playing ? (fa ? 'توقف' : 'Pause') : (fa ? 'پخش' : 'Play')
  const large = variant === 'big'
  const action = !playing && label ? label : text
  return (
    <button type="button" className={`mu-pb mu-pb-${variant}${active ? ' is-active' : ''}${playing ? ' is-playing' : ''}`} onClick={(e) => {
      e.preventDefault()
      e.stopPropagation()
      if (fromAccount && !playing) player.resume(tracks, index)
      else player.play(tracks, index)
    }} aria-label={`${action}${large ? ' — ' : ' '}${track.title}`}>
      <span aria-hidden="true"><PlaybackIcon playing={playing} large={large} /></span>
      {large && <b>{action}</b>}
    </button>
  )
}

const fmt = (s: number) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '')

type PlayedAt = { iso: string; label: string }
const subscribeToStaticTime = () => () => {}

// Use the exact server label for hydration, then display the listener's local time.
function LastPlayed({ value, fa }: { value: PlayedAt; fa: boolean }) {
  const label = useSyncExternalStore(subscribeToStaticTime,
    () => new Date(value.iso).toLocaleString(fa ? 'fa-IR' : 'en-US'),
    () => value.label)
  return <><time dateTime={value.iso}>{label}</time>{' · '}</>
}

/** Numbered track list (album, playlist, charts). */
export function TrackList({ tracks, numbered = true, showCover = true, chart = false, history, reasons, fromAccount = false }: { tracks: PlayerTrack[]; numbered?: boolean; showCover?: boolean; chart?: boolean; reasons?: string[]; fromAccount?: boolean; history?: { lastPlayedAt?: PlayedAt; playCount?: number; positionSeconds?: number; durationSeconds?: number }[] }) {
  const player = usePlayer()
  const { locale } = useI18n()
  const fa = locale === 'fa'
  if (!tracks.length) return <p className="muted mu-empty">{fa ? 'هنوز آهنگی منتشر نشده.' : 'No tracks yet.'}</p>
  return (
    <ol className={`mu-tracklist${chart ? ' is-chart' : ''}`}>
      {tracks.map((track, i) => {
        const active = player?.current?.id === track.id
        return (
          <li key={track.id} className={active ? 'is-active' : ''}>
            {numbered && <span className="mu-tl-no">{active && player?.playing ? <i className="mu-eq" aria-hidden="true"><b /><b /><b /></i> : (i + 1).toLocaleString(fa ? 'fa-IR' : 'en-US')}</span>}
            <PlayButton tracks={tracks} index={i} fromAccount={fromAccount} label={fromAccount ? (fa ? 'ادامهٔ شنیدن' : 'Resume listening to') : undefined} />
            {showCover && (track.cover ? <img className="mu-tl-cover" src={sized(track.cover, 120)} alt="" loading="lazy" /> : <span className="mu-tl-cover mu-noart">♪</span>)}
            <span className="mu-tl-meta">
              <Link href={contentPath('track', track.slug, { artist: track.artistSlug })}><b>{track.title}</b></Link>
              <Link href={`/music/artist/${track.artistSlug}`} className="muted">{track.artist}</Link>
              {reasons?.[i] && <small className="muted">{reasons[i]}</small>}
              {history?.[i] && <small className="muted">{history[i].lastPlayedAt && <LastPlayed value={history[i].lastPlayedAt} fa={fa} />}{history[i].playCount && `${history[i].playCount.toLocaleString(fa ? 'fa-IR' : 'en-US')} ${fa ? 'بار پخش' : 'plays'}`}{history[i].positionSeconds && history[i].durationSeconds && history[i].durationSeconds - history[i].positionSeconds > 5 ? ` · ${fa ? 'ادامه از' : 'Resume at'} ${fmt(history[i].positionSeconds)}` : ''}</small>}
            </span>
            {track.access === 'MEMBERS' && <span className="vip-chip" title="VIP">♛ VIP</span>}
            {track.hasHq && <span className="mu-hq-chip">320</span>}
            <TrackActions trackId={track.id} title={track.title} heart={false} placement="down" />
            <span className="mu-tl-time" dir="ltr">{fmt(track.duration)}</span>
          </li>
        )
      })}
    </ol>
  )
}
