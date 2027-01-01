import type { Metadata } from 'next'
import Link from '@/components/AppLink'
import { notFound } from 'next/navigation'
import { entityArchivePath, entityArchiveSeo, entityTopicRef, entityTopics } from '@/modules/forum/server/related'
import { getForumViewer } from '@/modules/forum/server/forum'
import { itemKey } from '@/modules/content/domain/items'
import ForumShell from '@/components/forum/ForumShell'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import { toPublicPath } from '@/platform/routing/aliases'
import { browseDesign, profileSamples } from '@/modules/site/server/builder-surfaces'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'

export type Props = { params: Promise<{ type: string; id: string }>; searchParams: Promise<{ kind?: string; page?: string }> }
const archiveRef = (type: string, id: string) => /^\d+$/.test(id) ? entityTopicRef(type, Number(id)) : null

function ArchivePagination({ base, kind, page, pages }: { base: string; kind: string; page: number; pages: number }) {
  if (pages <= 1) return null
  const href = (target: number) => `${base}?kind=${kind}&page=${target}`
  return <nav className="er-pages" aria-label="صفحه‌بندی">
    {page > 1 && <Link href={href(page - 1)}>صفحهٔ قبل</Link>}
    <span>صفحهٔ {page.toLocaleString('fa-IR')} از {pages.toLocaleString('fa-IR')}</span>
    {page < pages && <Link href={href(page + 1)}>صفحهٔ بعد</Link>}
  </nav>
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ type, id }, query] = await Promise.all([params, searchParams])
  const item = archiveRef(type, id)
  const seo = item && await entityArchiveSeo(item)
  const privateRobots = { index: false, follow: false }
  if (!item || !seo) return { robots: privateRobots }
  return { title: `پرسش و گفت‌وگو دربارهٔ ${seo.title}`, description: `پرسش‌ها و گفت‌وگوهای کاربران دربارهٔ ${seo.title}`,
    alternates: { canonical: toPublicPath(entityArchivePath(item)) },
    robots: seo.indexable && !Object.keys(query).length ? undefined : privateRobots }
}

export default async function EntityTopicsPage({ params, searchParams, preview }: Props & { preview?: BuilderPreview }) {
  const [{ type, id }, query] = await Promise.all([params, searchParams])
  const item = archiveRef(type, id)
  if (!item) notFound()
  const kind = query.kind === 'discussion' ? 'DISCUSSION' : query.kind === 'question' ? 'QUESTION' : undefined
  const data = await entityTopics(item, kind, Number(query.page), 20)
  if (!data) notFound()
  const viewer = await getForumViewer()
  const base = entityArchivePath(item)
  const surface = item.type === 'game' ? 'browse-forum-game' : item.type === 'software' ? 'browse-forum-software' : 'browse-forum-studio'
  const eligible = data.item.access === 'PUBLIC' && (item.type !== 'studio'
    || (await profileSamples('studio', { ids: [item.id], limit: 1 })).length > 0)
  if (preview && !eligible) notFound()
  const design = eligible ? browseDesign(surface, data.item.title, preview, base, item.id) : undefined
  const kindSlug = data.kind === 'QUESTION' ? 'question' : 'discussion'
  const markup = !Object.keys(query).length && data.indexable
  return <ForumShell viewer={viewer} design={design}>
    {markup && <CollectionPageMarkup path={base} name={`پرسش و گفت‌وگو دربارهٔ ${data.item.title}`} chain={[{ path: data.item.url, name: data.item.title }, { path: base, name: 'جامعه' }]} />}
    <div className="er-archive" inert={preview ? true : undefined}>
      <nav className="er-breadcrumbs" aria-label="مسیر صفحه"><Link href={data.item.url}>{data.item.title}</Link><span>›</span><span>جامعه</span></nav>
      <header className="er-archive-head"><div><p>جامعهٔ موبوکام</p><h1>پرسش و گفت‌وگو دربارهٔ {data.item.title}</h1></div><Link className="er-new" href={`/forum/new?item=${encodeURIComponent(itemKey(item))}&kind=${kindSlug}`}>{data.kind === 'QUESTION' ? 'پرسش تازه' : 'شروع گفت‌وگو'} ←</Link></header>
      <nav className="er-tabs" aria-label="نوع موضوع"><Link href={`${base}?kind=question`} className={data.kind === 'QUESTION' ? 'is-active' : ''}>پرسش و پاسخ</Link><Link href={`${base}?kind=discussion`} className={data.kind === 'DISCUSSION' ? 'is-active' : ''}>گفت‌وگوها</Link></nav>
      {data.topics.length ? <ol className="er-archive-list">{data.topics.map((topic) => <li key={topic.id}><Link href={`/forum/t/${topic.id}`}><strong>{topic.title}</strong><small>{topic.solvedPostId ? '✓ پاسخ پذیرفته‌شده · ' : ''}{topic.replyCount.toLocaleString('fa-IR')} پاسخ · {topic.lastPostAt.toLocaleDateString('fa-IR')}</small></Link></li>)}</ol> : <div className="er-empty">هنوز موضوعی ثبت نشده است. شما می‌توانید اولین مورد را بسازید.</div>}
      <ArchivePagination base={base} kind={kindSlug} page={data.page} pages={data.pages} />
    </div>
  </ForumShell>
}
