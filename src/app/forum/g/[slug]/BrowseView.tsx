import type { Metadata } from 'next'
import ClubManage from '@/components/forum/ClubManage'
import { clubOf } from '@/modules/forum/server/clubs'
import Link from '@/components/AppLink'
import { notFound } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import { getForumViewer } from '@/modules/forum/server/forum'
import { getGroup } from '@/modules/forum/server/people'
import ForumShell from '@/components/forum/ForumShell'
import GroupActions from '@/components/forum/GroupActions'
import { Avatar, Pager, TimeAgo, UserName, num } from '@/components/forum/shared'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import { isPublicForumSeoGroup } from '@/modules/forum/server/seo-sources'
import { toPublicPath } from '@/platform/routing/aliases'
import { browseDesign } from '@/modules/site/server/builder-surfaces'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'

export type BrowseProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }
const LEVEL: Record<string, string> = { SEE: 'مشاهده', REPLY: 'پاسخ', CREATE: 'ایجاد موضوع' }

export async function generateMetadata({ params, searchParams }: BrowseProps): Promise<Metadata> {
  const [{ slug }, { page }, viewer] = await Promise.all([params, searchParams, getForumViewer()])
  const data = await getGroup(slug, viewer)
  if (!data) return { title: 'گروه پیدا نشد', robots: { index: false } }
  const indexable = await isPublicForumSeoGroup(slug)
  return {
    title: `${data.group.name} — گروه‌های تالار`,
    description: indexable ? data.group.description.slice(0, 160) || undefined : undefined,
    alternates: indexable ? { canonical: toPublicPath(`/forum/g/${slug}`) } : undefined,
    robots: !indexable || page ? { index: false, follow: indexable } : undefined,
  }
}

export default async function GroupPage({ params, searchParams, preview }: BrowseProps & { preview?: BuilderPreview }) {
  await requireModule('forum')
  const [{ slug }, { page }, viewer] = await Promise.all([params, searchParams, getForumViewer()])
  const [data, publicGroup] = await Promise.all([getGroup(slug, viewer, Number(page) || 1), isPublicForumSeoGroup(slug)])
  if (!data) notFound()
  const { group } = data
  if (preview && !publicGroup) notFound()
  const club = await clubOf(viewer, slug)
  const path = `/forum/g/${group.slug}`
  const design = publicGroup ? browseDesign('browse-forum-group', group.name, preview, path, group.id) : undefined
  return (
    <ForumShell design={design} viewer={viewer} active="groups">
      {!page && publicGroup && <CollectionPageMarkup path={path} name={group.name} description={group.description.slice(0, 160)} />}
      <header className="fx-group-head fg-hero" style={{ ['--g' as string]: group.color }}>
        <span className="fx-group-icon is-large" aria-hidden="true">{group.icon || '👥'}</span>
        <div>
          <h1>{group.name}</h1>
          <p className="fx-muted">{num(group.memberCount)} عضو{group.title ? ` · عنوان اعضا: «${group.title}»` : ''}</p>
        </div>
        {!group.automatic && <GroupActions slug={group.slug} joinMode={group.joinMode} status={data.membership?.status || 'NONE'} owner={!!data.membership?.owner} signedIn={!!viewer.userId} manager={data.manager} />}
      </header>
      {club && <div className="fk-club-bar">
        <span className={`fk-kind-tag is-${club.closed ? 'private' : club.kind}`}>{club.closed ? 'کلوب بسته‌شده' : club.kind === 'open' ? 'کلوب باز' : 'کلوب خصوصی'}</span>
        {club.closed && <span className="fx-muted">عضو تازه نمی‌پذیرد و موضوع تازه در آن ساخته نمی‌شود.</span>}
        <Link href={`/forum/c/${club.forum}`} className="btn btn-primary btn-sm">ورود به انجمن کلوب</Link>
        {club.runs && <ClubManage slug={group.slug} closed={club.closed} />}
      </div>}
      {group.description && <div className="fx-cooked fx-group-desc" dangerouslySetInnerHTML={{ __html: group.descriptionHtml }} />}
      {data.categories.length > 0 && <p className="fx-group-access">دسترسی ویژه: {data.categories.map((c) => <Link key={c.id} href={`/forum/c/${c.slug}`} className="fx-cat"><i style={{ background: c.color }} />{c.title} <small>({LEVEL[c.level]})</small></Link>)}</p>}
      {data.manager && data.requests.length > 0 && (
        <section className="fx-requests">
          <h2>درخواست‌های عضویت</h2>
          <ul>{data.requests.map((user) => <li key={user.id}><Avatar author={user} size={32} /><UserName author={user} showHandle /><small className="fx-muted"><TimeAgo date={user.since} /></small><GroupActions slug={group.slug} joinMode={group.joinMode} status="MANAGE" owner={false} signedIn manager target={user.username} mode="request" /></li>)}</ul>
        </section>
      )}
      <section>
        <h2 className="fx-section-title">اعضا</h2>
        <div className="fx-members">{data.members.map((user) => (
          <div key={user.id} className="fx-member">
            <Avatar author={user} size={48} />
            <UserName author={user} />
            <bdi className="fx-handle" dir="ltr">@{user.username}</bdi>
            {user.owner && <small className="fx-chip">مدیر گروه</small>}
            {data.manager && !group.automatic && <GroupActions slug={group.slug} joinMode={group.joinMode} status="MANAGE" owner={user.owner} signedIn manager target={user.username} mode="member" />}
          </div>
        ))}</div>
        {!data.members.length && <p className="fx-muted">هنوز عضوی ندارد.</p>}
        <Pager page={data.page} pages={data.pages} href={(n) => `/forum/g/${group.slug}${n > 1 ? `?page=${n}` : ''}`} />
      </section>
      {data.manager && !group.automatic && <GroupActions slug={group.slug} joinMode={group.joinMode} status="MANAGE" owner={false} signedIn manager mode="add" />}
    </ForumShell>
  )
}
