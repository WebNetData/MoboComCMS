'use client'
import dynamic from 'next/dynamic'
import { contentPath } from '@/platform/routing/aliases'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from '@/components/AppLink'
import { useI18n } from '@/i18n/LocaleProvider'
import type { PlayerTrack } from './player-types'
import { readPlaybackSession, sourceUrl, trackSource, writePlaybackSession } from './playback-session'
import { sized, srcSet } from '@/shared/media/image'
import { keyedItems } from '@/shared/keyed-items'
import { useLowData } from '@/components/site/LowDataProvider'

const TrackActions = dynamic(() => import('./TrackActions'))


const PLAYER_ICONS: Record<string, React.ReactNode> = {
  play: <path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none" />,
  pause: <><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" /><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" /></>,
  prev: <><path d="M18 6v12l-9-6 9-6Z" fill="currentColor" stroke="none" /><path d="M6 6v12" /></>,
  next: <><path d="M6 6v12l9-6-9-6Z" fill="currentColor" stroke="none" /><path d="M18 6v12" /></>,
  shuffle: <><path d="M3 7h3.5c2.5 0 4 1.5 5.5 5s3 5 5.5 5H21" /><path d="M3 17h3.5c1.4 0 2.5-.5 3.4-1.5M14.1 8.500C15 7.5 16.1 7 17.5 7H21" /><path d="m18 4 3 3-3 3M18 14l3 3-3 3" /></>,
  repeat: <><path d="M17 3l3 3-3 3" /><path d="M4 11V9a3 3 0 0 1 3-3h13" /><path d="M7 21l-3-3 3-3" /><path d="M20 13v2a3 3 0 0 1-3 3H4" /></>,
  repeatOne: <><path d="M17 3l3 3-3 3" /><path d="M4 11V9a3 3 0 0 1 3-3h13" /><path d="M7 21l-3-3 3-3" /><path d="M20 13v2a3 3 0 0 1-3 3H4" /><path d="M11.5 10.5 13 9.500v5" /></>,
  queue: <><path d="M4 6h11M4 11h11M4 16h7" /><path d="M16 14.500v5l4-2.5-4-2.500Z" fill="currentColor" stroke="none" /></>,
  download: <><path d="M12 4v11m-4.5-4.500L12 15l4.5-4.5" /><path d="M5 19h14" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  note: <><path d="M9 18V5l11-2v13" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></>,
}
function PlayerIcon({ name, size = 20 }: { name: keyof typeof PLAYER_ICONS | string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PLAYER_ICONS[name]}</svg>
}

type Lock = { reason: 'login' | 'vip' | 'buy'; track: PlayerTrack } | null

const lockReason = (status: number): 'login' | 'vip' | 'buy' | null => (status === 401 ? 'login' : status === 403 ? 'vip' : status === 402 ? 'buy' : null)
type PlayerState = {
  current: PlayerTrack | null
  queue: PlayerTrack[]
  playing: boolean
  play: (tracks: PlayerTrack[], index?: number) => void
  resume: (tracks: PlayerTrack[], index: number) => void
  toggle: () => void
  next: () => void
  prev: () => void
}

const PlayerContext = createContext<PlayerState | null>(null)

type PlayingProgress = { memberId: number; trackId: number; revision: string | null; stale: boolean }

export function usePlayer(): PlayerState | null {
  return useContext(PlayerContext)
}

const fmt = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return '0:00'
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

function readPref(key: string, fallback: string) {
  try { return localStorage.getItem(key) ?? fallback } catch { return fallback }
}
function writePref(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* storage unavailable */ }
}

/**
 * Site-wide music player. Audio is loaded from /api/media/track/:id, which checks
 * VIP access and redirects to the file; the raw file URL never reaches the page.
 */
export default function MusicPlayerProvider({ children }: { children: ReactNode }) {
  const { locale } = useI18n()
  const { enabled: lowData } = useLowData()
  const fa = locale === 'fa'
  const audio = useRef<HTMLAudioElement | null>(null)
  const restoredTrackId = useRef<number | null>(null)
  const reportedTrackId = useRef<number | null>(null)
  const playingProgress = useRef<PlayingProgress | null>(null)
  const progressSyncAt = useRef(0)
  const progressRequest = useRef<Promise<void> | null>(null)
  const loadRequestId = useRef(0)
  const requestedResume = useRef<number | null>(null)
  const resumeAt = useRef(0)
  const pendingSeek = useRef<number | null>(null)
  const [queue, setQueue] = useState<PlayerTrack[]>([])
  const [sessionReady, setSessionReady] = useState(false)
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [length, setLength] = useState(0)
  const [volume, setVolume] = useState(0.9)
  const [hq, setHq] = useState(false)
  const [repeat, setRepeat] = useState<'off' | 'all' | 'one'>('off')
  const [shuffle, setShuffle] = useState(false)
  const [lock, setLock] = useState<Lock>(null)
  const [notice, setNotice] = useState('')
  const [showQueue, setShowQueue] = useState(false)
  const [loading, setLoading] = useState(false)
  const current = queue[index] || null

  useEffect(() => {
    setVolume(Number(readPref('mu.volume', '0.9')) || 0.9)
    setHq(readPref('mu.hq', '0') === '1')
    const saved = readPlaybackSession()
    if (saved) {
      restoredTrackId.current = saved.queue[saved.index].id
      resumeAt.current = saved.time
      setQueue(saved.queue)
      setIndex(saved.index)
      setTime(saved.time)
    }
    setSessionReady(true)
  }, [])
  useEffect(() => { if (audio.current) audio.current.volume = volume }, [volume])
  useEffect(() => {
    if (sessionReady) writePlaybackSession(queue.length ? { queue, index, time } : null)
  }, [sessionReady, queue, index, time])

  const load = useCallback(async (track: PlayerTrack, wantHq: boolean, fromAccount = false) => {
    const el = audio.current
    if (!el) return
    const requestId = ++loadRequestId.current
    const sameSource = Number(el.dataset.trackId) === track.id
    const keepPosition = sameSource && !fromAccount && el.currentTime > 0
    const previousProgress = keepPosition ? playingProgress.current : null
    if (sameSource && fromAccount && playingProgress.current) playingProgress.current.stale = true
    let position = fromAccount ? 0 : keepPosition ? el.currentTime : resumeAt.current
    playingProgress.current = null
    reportedTrackId.current = null
    el.pause()
    progressSyncAt.current = 0
    setLock(null); setNotice(''); setLoading(true)
    let source = trackSource(track, wantHq)
    let useHq = source.quality === 'hq'
    if (track.access === 'MEMBERS' || useHq) {
      const res = await fetch(sourceUrl(source, true), { headers: { accept: 'application/json' } }).catch(() => null)
      if (requestId !== loadRequestId.current) return
      if (res?.status === 402) { setLoading(false); setPlaying(false); setLock({ reason: 'buy', track }); return }
      if (res && (res.status === 401 || res.status === 403)) {
        if (useHq && track.access !== 'MEMBERS') {
          useHq = false
          source = trackSource(track, false)
          setNotice(fa ? 'کیفیت ۳۲۰ مخصوص اعضای VIP است؛ با کیفیت عادی پخش می‌شود.' : 'HQ audio is for VIP members — playing standard quality.')
        } else {
          setLoading(false); setPlaying(false)
          setLock({ reason: res.status === 401 ? 'login' : 'vip', track })
          return
        }
      }
    }
    if (requestId !== loadRequestId.current) return
    const progress = await fetch(`/api/music/history?trackId=${track.id}`, { cache: 'no-store', signal: AbortSignal.timeout(1500) }).catch(() => null)
    const data = progress?.ok ? await progress.json().catch(() => null) : null
    if (requestId !== loadRequestId.current) return
    if (data && Number.isSafeInteger(data.memberId) && data.memberId > 0 &&
      (data.progressUpdatedAt === null || typeof data.progressUpdatedAt === 'string')) {
      if (!keepPosition) {
        position = !data.completedAt && Number.isFinite(data.positionSeconds) && Number.isFinite(data.durationSeconds) &&
          data.positionSeconds > 5 && data.durationSeconds - data.positionSeconds > 5 ? data.positionSeconds : 0
      }
      // Switching the quality of a stale stream cannot claim a newer device's revision.
      if (!previousProgress || previousProgress.memberId === data.memberId) {
        playingProgress.current = previousProgress ?? { memberId: data.memberId, trackId: track.id, revision: data.progressUpdatedAt, stale: false }
      }
    } else if (fromAccount) {
      setNotice(fa ? 'جای پخش حساب در دسترس نبود. آهنگ از ابتدا پخش می‌شود.' : 'Your account position was unavailable. Playback starts from the beginning.')
    }
    resumeAt.current = position
    pendingSeek.current = position > 0 ? position : null
    el.dataset.loadId = String(requestId)
    el.dataset.trackId = String(track.id)
    el.src = sourceUrl(source)
    el.play().then(() => { if (requestId === loadRequestId.current) setPlaying(true) }).catch(async () => {
      if (requestId !== loadRequestId.current) return
      setPlaying(false)
      // A paid track (or one locked after the page loaded) fails to load: ask why and show the right gate.
      const res = await fetch(`/api/media/track/${track.id}?check=1`, { headers: { accept: 'application/json' } }).catch(() => null)
      if (requestId !== loadRequestId.current) return
      const reason = res ? lockReason(res.status) : null
      if (reason) setLock({ reason, track })
    }).finally(() => { if (requestId === loadRequestId.current) setLoading(false) })
  }, [fa])

  const syncProgress = useCallback((completed = false) => {
    const el = audio.current
    const session = playingProgress.current
    if (!el || !session || session.stale || pendingSeek.current !== null || Number(el.dataset.loadId) !== loadRequestId.current) return
    const trackId = Number(el.dataset.trackId)
    const duration = el.duration
    if (session.trackId !== trackId || !Number.isFinite(duration) || duration <= 0) return
    const position = completed ? duration : el.currentTime
    if (!Number.isFinite(position) || position < 0) return
    progressSyncAt.current = Date.now()
    progressRequest.current = (progressRequest.current?.catch(() => undefined) ?? Promise.resolve()).then(async () => {
      if (session.stale) return
      const body = JSON.stringify({ trackId, position, duration, completed, revision: session.revision, memberId: session.memberId })
      const response = await fetch('/api/music/history', {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body, keepalive: true, signal: AbortSignal.timeout(5000),
      })
      if (response.status === 409 || response.status === 401 || response.status === 404) {
        session.stale = true
        if (response.status === 409 && playingProgress.current === session) {
          setNotice(fa ? 'جای پخش ذخیره‌شده تغییر کرده است. برای همگام‌سازی، دوباره «ادامهٔ شنیدن» را بزنید.' : 'Your saved position changed. Choose Continue listening again to sync.')
        }
        return
      }
      if (response.ok) {
        const saved = await response.json().catch(() => null)
        if (typeof saved?.progressUpdatedAt === 'string') session.revision = saved.progressUpdatedAt
      }
    })
    void progressRequest.current.catch(() => undefined)
  }, [fa])

  const { download, explainFailure } = useTrackRequests(fa, setLock, setNotice)

  useEffect(() => {
    if (current?.id === restoredTrackId.current) return
    if (current) {
      if (audio.current && reportedTrackId.current === Number(audio.current.dataset.trackId) && !audio.current.ended) syncProgress()
      const fromAccount = requestedResume.current === current.id
      requestedResume.current = null
      resumeAt.current = 0; setTime(0); load(current, hq && !lowData, fromAccount)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, index, queue, lowData])

  const play = useCallback((tracks: PlayerTrack[], start = 0) => {
    if (!tracks.length) return
    restoredTrackId.current = null
    const same = current && tracks[start]?.id === current.id
    if (same && audio.current) {
      if (Number(audio.current.dataset.loadId) !== loadRequestId.current || !audio.current.getAttribute('src')) void load(current, hq && !lowData)
      else if (audio.current.paused) audio.current.play().then(() => setPlaying(true)).catch(() => undefined)
      else audio.current.pause()
      return
    }
    setQueue(tracks)
    setIndex(Math.max(0, Math.min(start, tracks.length - 1)))
  }, [current, hq, lowData, load])

  const toggle = useCallback(() => {
    const el = audio.current
    if (!el || !current) return
    restoredTrackId.current = null
    if (Number(el.dataset.loadId) !== loadRequestId.current || !el.getAttribute('src')) void load(current, hq && !lowData)
    else if (el.paused) el.play().then(() => setPlaying(true)).catch(() => undefined)
    else el.pause()
  }, [current, hq, lowData, load])

  const resume = useCallback((tracks: PlayerTrack[], start: number) => {
    const track = tracks[start]
    if (!track) return
    restoredTrackId.current = null
    if (current?.id === track.id) {
      void load(track, hq && !lowData, true)
      return
    }
    requestedResume.current = track.id
    setQueue(tracks)
    setIndex(start)
  }, [current, hq, lowData, load])

  const next = useCallback(() => {
    if (!queue.length) return
    if (shuffle && queue.length > 1) {
      const offset = 1 + Math.floor(Math.random() * (queue.length - 1))
      setIndex(currentIndex => (currentIndex + offset) % queue.length)
      return
    }
    if (index + 1 >= queue.length && repeat !== 'all') { setPlaying(false); return }
    setIndex(currentIndex => currentIndex + 1 < queue.length ? currentIndex + 1 : repeat === 'all' ? 0 : currentIndex)
  }, [queue.length, index, repeat, shuffle])

  const prev = useCallback(() => {
    const el = audio.current
    if (el && el.currentTime > 4) { el.currentTime = 0; return }
    if (index > 0) setIndex(currentIndex => Math.max(0, currentIndex - 1))
    else if (el) el.currentTime = 0
  }, [index])

  // Lock-screen / headset controls.
  useEffect(() => {
    if (!current || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: current.title, artist: current.artist, artwork: current.cover ? [{ src: current.cover, sizes: '512x512' }] : [] })
      navigator.mediaSession.setActionHandler('play', toggle)
      navigator.mediaSession.setActionHandler('pause', toggle)
      navigator.mediaSession.setActionHandler('nexttrack', next)
      navigator.mediaSession.setActionHandler('previoustrack', prev)
    } catch { /* unsupported */ }
  }, [current, toggle, next, prev])

  const value = useMemo(() => ({ current, queue, playing, play, resume, toggle, next, prev }), [current, queue, playing, play, resume, toggle, next, prev])

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <PlaybackElement audio={audio} current={current} fa={fa} duration={length} loadRequestId={loadRequestId} reportedTrackId={reportedTrackId}
        resumeAt={resumeAt} pendingSeek={pendingSeek} progressSyncAt={progressSyncAt} syncProgress={syncProgress}
        setPlaying={setPlaying} setTime={setTime} setLength={setLength} setLoading={setLoading}
        repeat={repeat} next={next} explainFailure={explainFailure}
      />
      {current && <MusicPlayerBar
        current={current} queue={queue} index={index} playing={playing} time={time} length={length}
        loading={loading} fa={fa} lowData={lowData} volume={volume} hq={hq} repeat={repeat}
        shuffle={shuffle} showQueue={showQueue} lock={lock} notice={notice}
        play={play} next={next} prev={prev} toggle={toggle} setShowQueue={setShowQueue} setRepeat={setRepeat} setShuffle={setShuffle}
        seek={position => { if (audio.current) { pendingSeek.current = null; audio.current.currentTime = position } }}
        changeVolume={value => { setVolume(value); writePref('mu.volume', String(value)) }}
        changeQuality={() => { const on = !lowData && !hq; setHq(on); writePref('mu.hq', on ? '1' : '0'); void load(current, on) }}
        close={() => {
          if (!audio.current?.ended) syncProgress()
          loadRequestId.current++
          audio.current?.pause()
          audio.current?.removeAttribute('src')
          audio.current?.removeAttribute('data-track-id')
          setQueue([])
          setTime(0)
          setLock(null)
        }}
        download={() => void download(current)} dismissNotice={() => setNotice('')}
      />}
    </PlayerContext.Provider>
  )
}

function useTrackRequests(fa: boolean, setLock: (value: Lock) => void, setNotice: (value: string) => void) {
  /** The audio element only says "error"; ask the server why so the visitor (and the admin) see the real cause. */
  const explainFailure = useCallback(async (track: PlayerTrack) => {
    const generic = fa ? 'پخش این آهنگ ممکن نشد.' : 'This track could not be played.'
    setNotice(generic)
    try {
      // Not followed: a direct link to another host cannot be fetched from the page (CSP); it is the browser's own load that failed.
      const res = await fetch(`/api/media/track/${track.id}`, { headers: { Range: 'bytes=0-1', accept: '*/*' }, cache: 'no-store', redirect: 'manual' })
      if (res.type === 'opaqueredirect') { setNotice(fa ? 'مرورگر نتوانست فایل را از سرور فایل بگیرد (لینک مستقیم). احتمالاً آن سرور دسترسی را رد می‌کند یا فایل معتبر نیست.' : 'The browser could not load the file from its server (direct link).'); return }
      const reason = lockReason(res.status)
      if (reason) { setLock({ reason, track }); setNotice(''); return }
      if (res.status === 503 && (await res.clone().json().catch(() => null))?.error === 'MAINTENANCE') setNotice(fa ? 'بخش موزیک در حال به‌روزرسانی است؛ کمی بعد دوباره امتحان کنید.' : 'Music is being updated. Please try again soon.')
      else if (res.status === 404 || res.status === 410) setNotice(fa ? 'فایل این آهنگ روی سرور پیدا نشد یا حذف شده است.' : 'The audio file was not found on its server.')
      else if (res.status >= 500) setNotice(fa ? 'سرور فایل صوتی در حال حاضر در دسترس نیست؛ کمی بعد دوباره تلاش کنید.' : 'The audio server is unreachable right now — try again shortly.')
      else if (res.ok) {
        const type = res.headers.get('content-type') || ''
        setNotice(/^audio\/|octet-stream/.test(type) ? generic : fa ? `فایل صوتی معتبر نیست (نوع: ${type.split(';')[0] || 'نامشخص'}). لینک آهنگ را در پنل بررسی کنید.` : `The file is not audio (${type || 'unknown type'}).`)
      }
      await res.body?.cancel().catch(() => undefined)
    } catch { /* keep the generic message */ }
  }, [fa, setLock, setNotice])

  /** Downloads go through a freshly signed link (download protection) or the VIP/login gate. */
  const download = useCallback(async (track: PlayerTrack) => {
    const res = await fetch(`/api/media/track/${track.id}?dl=1&issue=1`, { headers: { accept: 'application/json' } }).catch(() => null)
    const reason = res ? lockReason(res.status) : null
    if (reason) { setLock({ reason, track }); return }
    const data = res?.ok ? await res.json().catch(() => null) : null
    if (typeof data?.href === 'string' && data.href.startsWith('/api/media/track/')) window.location.assign(data.href)
    else setNotice(fa ? 'دانلود انجام نشد؛ دوباره امتحان کنید.' : 'Download failed — please try again.')
  }, [fa, setLock, setNotice])
  return { download, explainFailure }
}

type BarProps = Pick<PlayerState, 'queue' | 'playing' | 'play' | 'toggle' | 'next' | 'prev'> & {
  current: PlayerTrack
  index: number
  time: number
  length: number
  fa: boolean
  lowData: boolean
  volume: number
  hq: boolean
  repeat: 'off' | 'all' | 'one'
  shuffle: boolean
  showQueue: boolean
  lock: Lock
  notice: string
  loading: boolean
  setShowQueue: (value: boolean) => void
  setRepeat: (value: 'off' | 'all' | 'one') => void
  setShuffle: (value: boolean) => void
  seek: (position: number) => void
  changeVolume: (volume: number) => void
  changeQuality: () => void
  close: () => void
  download: () => void
  dismissNotice: () => void
}

function MusicPlayerBar({
  current, queue, index, playing, time, length, fa, lowData, volume, hq, repeat, shuffle,
  showQueue, lock, notice, loading, play, next, prev, toggle, setShowQueue, setRepeat, setShuffle,
  seek, changeVolume, changeQuality, close, download, dismissNotice,
}: BarProps) {
  return (
    <div className="mu-player" role="region" aria-label={fa ? 'پخش‌کننده موزیک' : 'Music player'} data-playing={playing || undefined}>
      {current.cover && <div className="mu-player-glow" aria-hidden="true" style={{ backgroundImage: `url("${encodeURI(current.cover)}")` }} />}
      <div className="mu-player-progress" aria-hidden="true"><span style={{ width: `${length ? (time / length) * 100 : 0}%` }} /></div>
      <div className="mu-player-inner">
        <Link href={contentPath('track', current.slug, { artist: current.artistSlug })} className="mu-player-meta" aria-label={`${current.title} — ${current.artist} · ${fa ? 'مشخصات و متن آهنگ در صورت وجود' : 'Track details and lyrics when available'}`}>
          {current.cover ? <img src={sized(current.cover, 160)} srcSet={srcSet(current.cover, 160)} alt="" className={playing ? 'is-spinning' : ''} /> : <span className="mu-player-noart"><PlayerIcon name="note" /></span>}
          <span><b>{current.title}</b><small>{current.artist}</small></span>
        </Link>
        <PlaybackControls current={current} fa={fa} shuffle={shuffle} setShuffle={setShuffle} prev={prev} toggle={toggle} playing={playing} loading={loading} next={next} showQueue={showQueue} setShowQueue={setShowQueue} repeat={repeat} setRepeat={setRepeat} time={time} length={length} seek={seek} />
        <PlaybackActions current={current} fa={fa} lowData={lowData} volume={volume} hq={hq} showQueue={showQueue} setShowQueue={setShowQueue} changeVolume={changeVolume} changeQuality={changeQuality} close={close} download={download} />
      </div>
      {notice && <div className="mu-player-notice" role="status">{notice}<button type="button" onClick={dismissNotice} aria-label={fa ? 'بستن پیام' : 'Dismiss'}><PlayerIcon name="close" size={16} /></button></div>}
      {lock && <PlaybackLock lock={lock} fa={fa}/>}
      {showQueue && <PlaybackQueue queue={queue} index={index} fa={fa} lowData={lowData} playing={playing} play={play} setShowQueue={setShowQueue} />}
    </div>
  )
}

const CONTROL_TEXT = {
  fa: {
    shuffle: 'پخش تصادفی', previous: 'قبلی', play: 'پخش', pause: 'توقف', next: 'بعدی', queue: 'صف پخش', repeat: 'تکرار', seek: 'موقعیت پخش', download: 'دانلود', volume: 'صدا', close: 'بستن', quality: 'کیفیت ۳۲۰', turnOffQuality: 'کیفیت بالای قبلی را می‌توانید خاموش کنید'
  },
  en: {
    shuffle: 'Shuffle', previous: 'Previous', play: 'Play', pause: 'Pause', next: 'Next', queue: 'Queue', repeat: 'Repeat', seek: 'Seek', download: 'Download', volume: 'Volume', close: 'Close', quality: '320 kbps', turnOffQuality: 'Turn off the previously selected high quality'
  },
}

function PlaybackControls({
  current, fa, shuffle, setShuffle, prev, toggle, playing, loading, next, showQueue, setShowQueue, repeat, setRepeat, time, length, seek,
}: Pick<BarProps, 'current' | 'fa' | 'shuffle' | 'setShuffle' | 'prev' | 'toggle' | 'playing' | 'loading' | 'next' | 'showQueue' | 'setShowQueue' | 'repeat' | 'setRepeat' | 'time' | 'length' | 'seek'>) {
  const text = CONTROL_TEXT[fa ? 'fa' : 'en']
  return (
    <div className="mu-player-center">
      <div className="mu-player-buttons">
        <button type="button" className={`mu-ic${shuffle ? ' is-on' : ''}`} onClick={() => setShuffle(!shuffle)} aria-label={text.shuffle} title={text.shuffle}><PlayerIcon name="shuffle" size={18} /></button>
        <button type="button" className="mu-ic" onClick={prev} aria-label={text.previous}><PlayerIcon name="prev" /></button>
        <button type="button" className="mu-play-main" onClick={toggle} aria-label={playing ? text.pause : text.play}>{loading ? <span className="mu-spinner" /> : <PlayerIcon name={playing ? 'pause' : 'play'} size={22} />}</button>
        <button type="button" className="mu-ic" onClick={next} aria-label={text.next}><PlayerIcon name="next" /></button>
        <button type="button" className={`mu-ic mu-mobile-queue-button${showQueue ? ' is-on' : ''}`} onClick={() => setShowQueue(!showQueue)} aria-label={text.queue} aria-expanded={showQueue}><PlayerIcon name="queue" /></button>
        <button type="button" className={`mu-ic${repeat !== 'off' ? ' is-on' : ''}`} onClick={() => setRepeat(repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off')} aria-label={text.repeat} title={text.repeat}><PlayerIcon name={repeat === 'one' ? 'repeatOne' : 'repeat'} size={18} /></button>
      </div>
      <div className="mu-player-seek" dir="ltr">
        <span>{fmt(time)}</span>
        <input type="range" min={0} max={length || current.duration || 0} step={1} value={Math.min(time, length || time)} onChange={e => seek(Number(e.target.value))} aria-label={text.seek} />
        <span>{fmt(length || current.duration)}</span>
      </div>
    </div>
  )
}

function PlaybackActions({
  current, fa, lowData, volume, hq, showQueue, setShowQueue, changeVolume, changeQuality, close, download,
}: Pick<BarProps, 'current' | 'fa' | 'lowData' | 'volume' | 'hq' | 'showQueue' | 'setShowQueue' | 'changeVolume' | 'changeQuality' | 'close' | 'download'>) {
  const text = CONTROL_TEXT[fa ? 'fa' : 'en']
  return (
    <div className="mu-player-side">
      <TrackActions trackId={current.id} title={current.title} />
      {current.hasHq && <button type="button" className={`mu-hq${hq && !lowData ? ' is-on' : ''}`} aria-pressed={hq && !lowData} disabled={lowData && !hq} onClick={changeQuality} title={lowData ? text.turnOffQuality : text.quality}>320</button>}
      <button type="button" className="mu-ic" onClick={download} aria-label={text.download} title={text.download}><PlayerIcon name="download" /></button>
      <button type="button" className={`mu-ic${showQueue ? ' is-on' : ''}`} onClick={() => setShowQueue(!showQueue)} aria-label={text.queue} title={text.queue} aria-expanded={showQueue}><PlayerIcon name="queue" /></button>
      <input className="mu-volume" dir="ltr" type="range" min={0} max={1} step={0.05} value={volume} onChange={e => changeVolume(Number(e.target.value))} aria-label={text.volume} />
      <button type="button" className="mu-ic mu-close" onClick={close} aria-label={text.close}><PlayerIcon name="close" size={18} /></button>
    </div>
  )
}

function PlaybackLock({ lock, fa }: { lock: NonNullable<Lock>; fa: boolean }) {
  const copy = {
    login: fa ? ['برای پخش وارد شوید', 'ورود'] : ['Sign in to listen', 'Sign in'],
    buy: fa ? ['این آهنگ فروشی است', 'خرید'] : ['This track is for sale', 'Buy'],
    vip: fa ? ['این آهنگ مخصوص اعضای VIP است', 'عضویت VIP'] : ['This track is for VIP members', 'Go VIP'],
  }
  const trackPath = `/music/track/${lock.track.slug}`
  const paths = { login: `/login?next=${encodeURIComponent(trackPath)}`, buy: `${trackPath}#buy`, vip: '/vip' }
  const text = copy[lock.reason]
  const href = paths[lock.reason]
  return (
    <div className="mu-player-lock" role="alert">
      <span className="vip-crown">♛</span>
      <div><b>{text[0]}</b><small>{lock.track.title} — {lock.track.artist}</small></div>
      <Link className="btn btn-primary btn-sm" href={href}>{text[1]}</Link>
    </div>
  )
}

function PlaybackQueue({ queue, index, fa, lowData, playing, play, setShowQueue }: Pick<BarProps, 'queue' | 'index' | 'fa' | 'lowData' | 'playing' | 'play' | 'setShowQueue'>) {
  const entries = useMemo(() => keyedItems(queue, track => track.id), [queue])
  return (
    <div className="mu-queue">
      <header>
        <div><b>{fa ? 'صف پخش' : 'Up next'}</b><small>{fa ? `${(index + 1).toLocaleString('fa-IR')} از ${queue.length.toLocaleString('fa-IR')} آهنگ` : `${index + 1} of ${queue.length}`}</small></div>
        <button type="button" className="mu-ic" onClick={() => setShowQueue(false)} aria-label={fa ? 'بستن صف پخش' : 'Close queue'}><PlayerIcon name="close" size={16} /></button>
      </header>
      <ol>{entries.map(({ value: track, key }, i) => (
        <li key={key} className={i === index ? 'is-current' : i < index ? 'is-played' : ''}>
          <button type="button" onClick={() => play(queue, i)} aria-current={i === index ? 'true' : undefined}>
            <i className="mu-queue-no">{i === index && playing ? <span className="mu-eq" aria-hidden="true"><b /><b /><b /></span> : (i + 1).toLocaleString(fa ? 'fa-IR' : 'en-US')}</i>
            {track.cover ? <img src={sized(track.cover, 160, lowData)} alt="" loading="lazy" srcSet={lowData ? undefined : srcSet(track.cover, 160)} /> : <span className="mu-player-noart"><PlayerIcon name="note" size={16} /></span>}<span><b>{track.title}</b><small>{track.artist}</small></span>{track.access === 'MEMBERS' && <em className="vip-dot">VIP</em>}
          </button>
        </li>
      ))}</ol>
    </div>
  )
}

function attachCaptionTrack(element: HTMLTrackElement, vtt: string) {
  const url = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }))
  element.src = url
  return () => {
    URL.revokeObjectURL(url)
    element.removeAttribute('src')
  }
}

function PlaybackElement({
  fa, audio, current, duration, loadRequestId, reportedTrackId, resumeAt, pendingSeek, progressSyncAt, syncProgress,
  setPlaying, setTime, setLength, setLoading, repeat, next, explainFailure,
}: {
  fa: boolean
  duration: number
  audio: React.RefObject<HTMLAudioElement | null>
  current: PlayerTrack | null
  loadRequestId: React.RefObject<number>
  reportedTrackId: React.RefObject<number | null>
  resumeAt: React.RefObject<number>
  pendingSeek: React.RefObject<number | null>
  progressSyncAt: React.RefObject<number>
  syncProgress: (completed?: boolean) => void
  setPlaying: (value: boolean) => void
  setTime: (value: number) => void
  setLength: (value: number) => void
  setLoading: (value: boolean) => void
  repeat: BarProps['repeat']
  next: () => void
  explainFailure: (track: PlayerTrack) => Promise<void>
}) {
  // Identify the music for text-track consumers. Lyrics remain on the access-checked track page.
  const captions = useRef<HTMLTrackElement>(null)
  useEffect(() => {
    const element = captions.current
    if (!element || !current) return
    const end = Number.isFinite(duration) && duration > 0 ? duration : current.duration
    if (!Number.isFinite(end) || end <= 0) return
    const two = (n: number) => String(n).padStart(2, '0')
    const stamp = `${two(Math.floor(end / 3600))}:${two(Math.floor(end / 60) % 60)}:${two(Math.floor(end) % 60)}.${String(Math.floor(end * 1000) % 1000).padStart(3, '0')}`
    const text = `${fa ? 'موسیقی' : 'Music'}: ${current.title} — ${current.artist}`
      .replace(/[\r\n\0]+/g, ' ').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    const vtt = `WEBVTT\n\n00:00:00.000 --> ${stamp}\n${text}\n`
    if (element.track.mode === 'disabled') element.track.mode = 'hidden'
    return attachCaptionTrack(element, vtt)
  }, [current, duration, fa])
  return (
    <audio
      ref={audio}
      preload="none"
      onPlay={() => setPlaying(true)}
      onPause={() => { setPlaying(false); if (!audio.current?.ended && reportedTrackId.current === Number(audio.current?.dataset.trackId)) syncProgress() }}
      onTimeUpdate={(e) => { setTime(e.currentTarget.currentTime); if (!e.currentTarget.paused && Date.now() - progressSyncAt.current >= 15_000) syncProgress() }}
      onDurationChange={(e) => setLength(e.currentTarget.duration)}
      onLoadedMetadata={e => {
        const el = e.currentTarget
        if (Number(el.dataset.loadId) !== loadRequestId.current || resumeAt.current <= 0 || !Number.isFinite(el.duration)) return
        const target = Math.min(resumeAt.current, Math.max(0, el.duration - 1))
        pendingSeek.current = target > 0 ? target : null
        el.currentTime = target
        resumeAt.current = 0
      }}
      onSeeked={e => {
        const el = e.currentTarget
        if (Number(el.dataset.loadId) !== loadRequestId.current || pendingSeek.current === null || Math.abs(el.currentTime - pendingSeek.current) > 1) return
        pendingSeek.current = null
        if (!el.paused) syncProgress()
      }}
      onWaiting={() => setLoading(true)}
      onPlaying={() => {
        setLoading(false)
        const loadId = Number(audio.current?.dataset.loadId)
        if (loadId !== loadRequestId.current) return
        const trackId = Number(audio.current?.dataset.trackId)
        if (Number.isSafeInteger(trackId) && trackId > 0 && reportedTrackId.current !== trackId) {
          reportedTrackId.current = trackId
          void fetch('/api/music/history', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ trackId }), keepalive: true })
            .then((response) => { if (response.ok && loadRequestId.current === loadId) syncProgress() })
            .catch(() => undefined)
        }
      }}
      onEnded={() => { syncProgress(true); if (repeat === 'one' && audio.current) { reportedTrackId.current = null; audio.current.currentTime = 0; audio.current.play().catch(() => undefined) } else next() }}
      onError={() => { setLoading(false); setPlaying(false); if (current) void explainFailure(current) }}
    >
      <track ref={captions} kind="captions" srcLang={fa ? 'fa' : 'en'} label={fa ? 'نام آهنگ و هنرمند' : 'Track and artist'} />
    </audio>
  )
}
