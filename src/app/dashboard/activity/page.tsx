import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { getServerLocale } from '@/i18n/server'
import { memberActivity, type ActivityFilter, type ActivityItem } from '@/modules/account/server/activity'
import { getViewer } from '@/modules/membership/server/membership'
import styles from './activity.module.css'

const href = '/dashboard/activity'
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'فعالیت‌ها و دستاوردها | Activity and achievements', robots: { index: false, follow: false } }

const filters = [
  { key: 'all', fa: 'همه', en: 'All', href },
  { key: 'views', fa: 'بازدیدها', en: 'Views', href: `${href}?filter=views` },
  { key: 'contributions', fa: 'مشارکت‌ها', en: 'Contributions', href: `${href}?filter=contributions` },
] as const

const kinds = {
  view: { fa: 'بازدید', en: 'Viewed', icon: 'eye' },
  review: { fa: 'نظر', en: 'Review', icon: 'star' },
  comment: { fa: 'دیدگاه مقاله', en: 'Article comment', icon: 'chat' },
  topic: { fa: 'موضوع تالار', en: 'Forum topic', icon: 'chat' },
  reply: { fa: 'پاسخ در تالار', en: 'Forum reply', icon: 'chat' },
} as const satisfies Record<ActivityItem['kind'], { fa: string; en: string; icon: string }>

const tiers = {
  BRONZE: { fa: 'برنز', en: 'Bronze' },
  SILVER: { fa: 'نقره', en: 'Silver' },
  GOLD: { fa: 'طلا', en: 'Gold' },
}

type Display = { lang: 'fa' | 'en'; date: Intl.DateTimeFormat }
const dateOptions = { dateStyle: 'medium', timeZone: 'Asia/Tehran' } as const
const dates = { fa: new Intl.DateTimeFormat('fa-IR', dateOptions), en: new Intl.DateTimeFormat('en-US', dateOptions) }

function ActivityLog({ items, filter, lang, date }: Display & { items: ActivityItem[]; filter: ActivityFilter }) {
  const fa = lang === 'fa'
  return <section className="ud-card" aria-labelledby="activity-log-title">
    <header className="ud-card-head"><h2 id="activity-log-title">{fa ? 'فعالیت‌های اخیر' : 'Recent activity'}</h2></header>
    <nav className={styles.filters} aria-label={fa ? 'صافی فعالیت‌ها' : 'Activity filters'}>
      {filters.map(tab => <Link key={tab.key} href={tab.href} aria-current={filter === tab.key ? 'page' : undefined}>{tab[lang]}</Link>)}
    </nav>
    {items.length > 0 ? <ol className={styles.timeline}>
      {items.map(item => {
        const kind = kinds[item.kind]
        return <li key={item.key}>
          <span className={styles.marker} aria-hidden="true"><Icon name={kind.icon} size={17} /></span>
          <div className={styles.event}>
            <small>{kind[lang]}</small>
            <Link href={item.href}>{item.title || (fa ? 'مشاهده در نظرهای من' : 'Open My reviews')}</Link>
          </div>
          <time dateTime={item.at.toISOString()}>{date.format(item.at)}</time>
        </li>
      })}
    </ol> : <p className="ud-muted">{fa ? 'فعالیتی برای نمایش وجود ندارد.' : 'No activity to show.'}</p>}
    <div className={styles.historyLinks}>
      <Link href="/dashboard/recent">{fa ? 'تاریخچهٔ کامل بازدیدها' : 'Full browsing history'}</Link>
      <Link href="/dashboard/reviews">{fa ? 'نظرها و دیدگاه‌های من' : 'My reviews and comments'}</Link>
    </div>
  </section>
}

type Achievements = NonNullable<NonNullable<Awaited<ReturnType<typeof memberActivity>>>['achievements']>

function EarnedBadges({ achievements, lang, date }: Display & { achievements: Achievements }) {
  const fa = lang === 'fa'
  return <section className="ud-card" aria-labelledby="activity-achievements-title">
    <header className="ud-card-head">
      <h2 id="activity-achievements-title">{fa ? 'نشان‌های کسب‌شده در تالار' : 'Earned forum badges'}</h2>
      {achievements.total > 0 && <span className={styles.count}>{achievements.total.toLocaleString(fa ? 'fa-IR' : 'en-US')}</span>}
    </header>
    {achievements.badges.length ? <ul className={styles.badges}>
      {achievements.badges.map(({ badge, grantedAt }) => {
        const tier = Object.hasOwn(tiers, badge.tier) ? tiers[badge.tier as keyof typeof tiers][lang] : ''
        return <li key={badge.slug}>
          <span className={styles.marker} aria-hidden="true">{badge.icon || '🏅'}</span>
          <div className={styles.event}>
            <Link href={`/forum/badges/${encodeURIComponent(badge.slug)}`}>{badge.name}</Link>
            <small>{tier && <>{tier} <span aria-hidden="true">·</span> </>}<time dateTime={grantedAt.toISOString()}>{date.format(grantedAt)}</time></small>
          </div>
        </li>
      })}
    </ul> : <p className="ud-muted">{fa ? 'هنوز نشانی کسب نکرده‌اید.' : 'You have not earned a badge yet.'}</p>}
    <div className={styles.historyLinks}><Link href="/forum/badges">{fa ? 'همهٔ نشان‌های تالار' : 'All forum badges'}</Link></div>
  </section>
}

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const [viewer, locale, query] = await Promise.all([getViewer(), getServerLocale(), searchParams])
  const filter = filters.find(tab => tab.key === query.filter)?.key ?? 'all'
  const data = await memberActivity(viewer.userId, filter)
  if (!data) redirect('/login?next=/dashboard/activity')
  const lang = locale === 'fa' ? 'fa' : 'en'
  const date = dates[lang]
  return <div className="ud">
    <header className={`ulib-head ${styles.heading}`}>
      <span className="ulib-head-icon" aria-hidden="true"><Icon name="activity" size={25} /></span>
      <div>
        <h1>{lang === 'fa' ? 'فعالیت‌ها و دستاوردها' : 'Activity and achievements'}</h1>
        <p className="ud-muted">{lang === 'fa' ? 'بازدیدها و مشارکت‌های اخیر حساب شما' : 'Your recent views and contributions'}</p>
      </div>
    </header>
    <div className={data.achievements ? styles.columns : undefined}>
      <ActivityLog items={data.items} filter={filter} lang={lang} date={date} />
      {data.achievements && <EarnedBadges achievements={data.achievements} lang={lang} date={date} />}
    </div>
  </div>
}
