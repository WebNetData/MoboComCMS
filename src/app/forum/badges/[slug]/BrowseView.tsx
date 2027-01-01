import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import { getForumViewer } from '@/modules/forum/server/forum'
import { findBadge, getBadge } from '@/modules/forum/server/people'
import ForumShell from '@/components/forum/ForumShell'
import { Avatar, TimeAgo, UserName, num } from '@/components/forum/shared'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import { toPublicPath } from '@/platform/routing/aliases'
import { browseDesign } from '@/modules/site/server/builder-surfaces'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'

export type BrowseProps = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: BrowseProps): Promise<Metadata> {
  const badge = await findBadge((await params).slug)
  return badge ? {
    title: `نشان ${badge.name} — تالار گفتمان`, description: badge.description,
    alternates: { canonical: toPublicPath(`/forum/badges/${badge.slug}`) },
  } : { title: 'نشان پیدا نشد', robots: { index: false } }
}

export default async function BadgePage({ params, preview }: BrowseProps & { preview?: BuilderPreview }) {
  await requireModule('forum')
  const { slug } = await params
  const [viewer, data] = await Promise.all([getForumViewer(), getBadge(slug)])
  if (!data) notFound()
  const { badge, holders } = data
  const path = `/forum/badges/${badge.slug}`
  return (
    <ForumShell design={browseDesign('browse-forum-badge', badge.name, preview, path, badge.id)} viewer={viewer} active="badges">
      <CollectionPageMarkup path={path} name={badge.name} description={badge.description} />
      <header className={`fx-badge-hero is-${badge.tier.toLowerCase()}`}>
        <span aria-hidden="true">{badge.icon}</span>
        <div><h1>{badge.name}</h1><p>{badge.description}</p><p className="fx-muted">{num(badge.grantCount)} نفر این نشان را گرفته‌اند{badge.rule ? '' : ' · این نشان را تیم تالار اهدا می‌کند'}</p></div>
      </header>
      <div className="fx-members">{holders.map((row) => (
        <div key={row.id} className="fx-member"><Avatar author={row.author} size={48} /><UserName author={row.author} /><small className="fx-muted"><TimeAgo date={row.grantedAt} /></small></div>
      ))}</div>
      {!holders.length && <div className="fx-empty"><p>هنوز کسی این نشان را نگرفته است. شما اولین نفر باشید!</p></div>}
    </ForumShell>
  )
}
