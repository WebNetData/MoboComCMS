import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import Link from '@/components/AppLink'
import FollowingControl from '@/components/engage/FollowingControl'
import { getServerLocale } from '@/i18n/server'
import { getViewer } from '@/modules/membership/server/membership'
import { followingId, followingKinds, followingLabels, isFollowingKind } from '@/modules/account/domain/following'
import { memberFollowing } from '@/modules/account/server/following'
import styles from './following.module.css'

const href = '/dashboard/following'
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'دنبال‌شده‌ها | Following', robots: { index: false } }

export default async function FollowingPage({ searchParams }: {
  searchParams: Promise<{ kind?: string; after?: string }>
}) {
  const [viewer, locale, query] = await Promise.all([getViewer(), getServerLocale(), searchParams])
  if (!viewer.userId) redirect('/login?next=/dashboard/following')
  const fa = locale === 'fa'
  const lang = fa ? 'fa' : 'en'
  const kind = isFollowingKind(query.kind) ? query.kind : 'author'
  const after = followingId(Number(query.after))
  const result = await memberFollowing(viewer.userId, kind, after || undefined)
  const base = `${href}?kind=${kind}`
  return <div className="ud">
    <header className="ulib-head">
      <div><h1>{fa ? 'دنبال‌شده‌ها' : 'Following'}</h1></div>
      <Link className="btn btn-ghost" href="/dashboard/library">{fa ? 'کتابخانهٔ من' : 'My library'}</Link>
    </header>
    <nav className={styles.actions} aria-label={fa ? 'نوع دنبال‌شده‌ها' : 'Following categories'}>
      {followingKinds.map(type => <Link key={type} href={`${href}?kind=${type}`} aria-current={type === kind ? 'page' : undefined}
        className={`btn ${type === kind ? 'btn-primary' : 'btn-ghost'}`}>{followingLabels[type][lang]}</Link>)}
    </nav>
    <section className="ud-card" aria-labelledby="following-title">
      <header className="ud-card-head"><h2 id="following-title">{followingLabels[kind][lang]}</h2></header>
      {result.items.length ? <ul className={styles.rows}>
        {result.items.map(item => {
          const titleId = `following-${kind}-${item.id}`
          const title = fa ? item.title : item.titleEn || item.title
          return <li key={item.id} className={styles.row}>
            {item.url ? <Link href={item.url} id={titleId}><bdi>{title}</bdi></Link>
              : <span id={titleId}>{fa ? 'این مورد در دسترس نیست' : 'This item is unavailable'}</span>}
            <FollowingControl kind={kind} id={item.id} memberId={viewer.userId} initial href={base} fa={fa}
              removalOnly describedBy={titleId} />
          </li>
        })}
      </ul> : <p className="ud-muted">{fa ? 'دنبال‌شده‌ای در این صفحه ندارید.' : 'There are no follows on this page.'}</p>}
      {(after > 0 || result.next) && <nav className={styles.actions} aria-label={fa ? 'صفحه‌بندی' : 'Pagination'}>
        {after > 0 && <Link className="btn btn-ghost" href={base}>{fa ? 'صفحهٔ اول' : 'First page'}</Link>}
        {result.next && <Link className="btn btn-ghost" href={`${base}&after=${result.next}`}>{fa ? 'صفحهٔ بعد' : 'Next page'}</Link>}
      </nav>}
    </section>
  </div>
}
