'use client'

import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import Link from '@/components/AppLink'
import styles from './home-recommendations.module.css'

type Recommendation = { type: string; id: number; title: string; titleEn: string; url: string }
type Result = { memberId: number; items: Recommendation[] }
type Surface = 'home' | 'store'

async function fetchRecommendations(surface: Surface, signal: AbortSignal): Promise<Result | null> {
  const response = await fetch(`/api/account/recommendations/${surface}`, { cache: 'no-store', signal })
  return response.ok ? response.json() : null
}

function MemberRecommendations({ memberId, fa, surface }: { memberId: number; fa: boolean; surface: Surface }) {
  const [items, setItems] = useState<Recommendation[]>([])
  useEffect(() => {
    let controller: AbortController | null = null
    const refresh = () => {
      if (document.hidden) return
      controller?.abort()
      const request = new AbortController()
      controller = request
      fetchRecommendations(surface, request.signal).then(result => {
        if (!request.signal.aborted) setItems(result?.memberId === memberId ? result.items : [])
      }).catch(() => { if (!request.signal.aborted) setItems([]) })
    }
    const whenVisible = () => {
      if (document.hidden) {
        controller?.abort()
        setItems([])
      } else refresh()
    }
    const onPreferences = () => { setItems([]); refresh() }
    refresh()
    document.addEventListener('visibilitychange', whenVisible)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('mobocom:recommendation-preferences', onPreferences)
    return () => {
      controller?.abort()
      document.removeEventListener('visibilitychange', whenVisible)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('mobocom:recommendation-preferences', onPreferences)
    }
  }, [memberId, surface])

  if (!items.length) return null
  const titleId = `${surface}-recommendations-title`
  const title = surface === 'store'
    ? (fa ? 'کالاهای پیشنهادی برای شما' : 'Products recommended for you')
    : (fa ? 'پیشنهاد برای شما' : 'Recommended for you')
  return <section className={styles.shelf} aria-labelledby={titleId}>
    <header className={styles.header}>
      <h2 id={titleId}>{title}</h2>
      <Link href="/dashboard/profile#recommendation-preference-title">{fa ? 'تنظیم پیشنهادها' : 'Recommendation settings'}</Link>
    </header>
    <ul className={styles.items}>
      {items.map(item => <li key={`${item.type}:${item.id}`}>
        <Link href={item.url}><bdi>{fa ? item.title : item.titleEn || item.title}</bdi></Link>
      </li>)}
    </ul>
  </section>
}

export default function HomeRecommendations({ fa, surface = 'home' }: { fa: boolean; surface?: Surface }) {
  const { data, status } = useSession()
  const memberId = Number((data?.user as { id?: string } | undefined)?.id)
  if (status !== 'authenticated' || !Number.isSafeInteger(memberId) || memberId < 1) return null
  return <MemberRecommendations key={`${surface}:${memberId}`} memberId={memberId} fa={fa} surface={surface} />
}
