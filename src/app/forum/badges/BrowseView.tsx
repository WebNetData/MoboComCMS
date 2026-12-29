import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import { browseDesign } from '@/modules/site/server/builder-surfaces'
import type { Metadata } from 'next'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import Link from '@/components/AppLink'
import { requireModule } from '@/extensions/server/modules'
import { listBadges } from '@/modules/forum/server/people'
import { getForumViewer } from '@/modules/forum/server/forum'
import ForumShell from '@/components/forum/ForumShell'
import { num } from '@/components/forum/shared'
import { toPublicPath } from '@/platform/routing/aliases'

export const metadata: Metadata = { title: 'نشان‌های تالار', alternates: { canonical: toPublicPath('/forum/badges') } }
const TIERS = [{ key: 'GOLD', label: 'طلایی' }, { key: 'SILVER', label: 'نقره‌ای' }, { key: 'BRONZE', label: 'برنزی' }]

export default async function BadgesPage({ preview }: { preview?: BuilderPreview }) {
  await requireModule('forum')
  const viewer = await getForumViewer()
  const { badges, owned } = await listBadges(viewer)
  return (
    <ForumShell design={browseDesign('browse-forum-badges', 'نشان‌ها', preview)} viewer={viewer} active="badges">
      <CollectionPageMarkup path="/forum/badges" name="نشان‌های تالار" />
      <header className="fx-page-head"><h1>نشان‌ها</h1><p className="fx-muted">با مشارکت در تالار نشان بگیرید؛ نشان‌ها روی پروفایل شما دیده می‌شوند.</p></header>
      {TIERS.map((tier) => {
        const list = badges.filter((badge) => badge.tier === tier.key)
        if (!list.length) return null
        return (
          <section key={tier.key}>
            <h2 className="fx-section-title">نشان‌های {tier.label}</h2>
            <div className="fx-badge-grid">{list.map((badge) => (
              <Link key={badge.id} href={`/forum/badges/${badge.slug}`} className={`fx-badge-card is-${badge.tier.toLowerCase()}${owned.has(badge.id) ? ' is-owned' : ''}`}>
                <span aria-hidden="true">{badge.icon}</span><b>{badge.name}</b><small>{badge.description}</small>
                <em>{num(badge.grantCount)} نفر{owned.has(badge.id) ? ' · شما دارید ✓' : ''}{!badge.rule ? ' · اهدایی' : ''}</em>
              </Link>
            ))}</div>
          </section>
        )
      })}
    </ForumShell>
  )
}
