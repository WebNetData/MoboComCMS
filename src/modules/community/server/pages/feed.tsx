import SectionFrame from '@/modules/site/server/pages/section/SectionFrame'
import Link from '@/components/AppLink'
import MediaShell from '@/components/media/MediaShell'
import MediaThemeScope from '@/components/media/MediaThemeScope'
import DesignSurface from '@/components/content/builder/DesignSurface'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import { profileCards, suggestions, peopleDirectory } from '@/modules/identity/server/profile'
import { communitySettings, getPostPage, homeFeed, publicPostPreview, trendingTags } from '@/modules/community/server/community'
import { normalizeTag } from '@/modules/community/domain/community'
import { Avatar, CmIcon } from '@/components/community/CommunityIcons'
import { Feed, PeopleList, PostCard } from '@/components/community/Social'

const fa = (n: number) => n.toLocaleString('fa-IR')

async function Sidebar({ viewerId }: { viewerId: number | null }) {
  const [people, tags] = await Promise.all([suggestions(viewerId, 5), trendingTags()])
  return <aside className="cm-aside">
    {tags.length > 0 && <section className="cm-card"><h2>داغ‌ترین برچسب‌ها</h2><ul className="cm-trends">{tags.map((row) => <li key={row.tag}><Link href={`/feed?tag=${encodeURIComponent(row.tag)}`}><b>#{row.tag}</b><small className="num">{fa(row.count)} پست</small></Link></li>)}</ul></section>}
    {people.length > 0 && <section className="cm-card"><h2>پیشنهاد برای دنبال کردن</h2><PeopleList people={people} signedIn={!!viewerId} variant="list" /><Link href="/people" className="cm-link">همهٔ کاربران ←</Link></section>}
  </aside>
}

/** /feed — the social home: following / everyone / hashtag, composer and infinite scroll. */
export async function FeedPage({ viewerId, mode, tag: tagParam, unfiltered }: { unfiltered?: boolean; viewerId: number | null; mode?: string; tag?: string }) {
  const tag = normalizeTag(tagParam)
  const [data, settings, me] = await Promise.all([
    homeFeed(viewerId, { mode: mode || (viewerId ? 'following' : 'all'), tag }),
    communitySettings(),
    viewerId ? profileCards([viewerId]).then((c) => c.get(viewerId) || null) : null,
  ])
  const query = tag ? `tag=${encodeURIComponent(tag)}` : `mode=${data.mode}`
  return <MediaShell section="community">
    <SectionFrame slug="feed" enabled={!!unfiltered}>
    <div className="container cm-layout is-feed">
      <nav className="cm-side-nav" aria-label="تازه‌ها">
        {me && <Link href={`/u/${me.username}`} className="cm-me"><Avatar person={me} size={48} /><span><b>{me.name}</b><small dir="ltr">@{me.username}</small></span></Link>}
        <Link href="/feed?mode=following" className={data.mode === 'following' ? 'is-active' : ''}><CmIcon name="users" size={18} />دنبال‌شده‌ها</Link>
        <Link href="/feed?mode=all" className={data.mode === 'all' ? 'is-active' : ''}><CmIcon name="globe" size={18} />همهٔ پست‌ها</Link>
        <Link href="/people"><CmIcon name="plus" size={18} />پیدا کردن دوستان</Link>
        {me && <Link href={`/u/${me.username}?tab=posts`}><CmIcon name="comment" size={18} />پست‌های من</Link>}
        {me && <Link href="/dashboard"><CmIcon name="grid" size={18} />پیشخوان من</Link>}
      </nav>
      <div className="cm-main">
        <header className="cm-feed-head">
          <h1>{tag ? <>#{tag}</> : data.mode === 'following' ? 'تازه‌های دنبال‌شده‌ها' : 'همهٔ پست‌ها'}</h1>
          {!tag && <div className="cm-seg" role="tablist" aria-label="نوع فید">{viewerId && <Link role="tab" aria-selected={data.mode === 'following'} href="/feed?mode=following" className={data.mode === 'following' ? 'is-active' : ''}>دنبال‌شده‌ها</Link>}<Link role="tab" aria-selected={data.mode === 'all'} href="/feed?mode=all" className={data.mode === 'all' ? 'is-active' : ''}>همه</Link></div>}
        </header>
        {!viewerId && <div className="cm-join"><b>به جامعهٔ موبوکام بپیوندید</b><p>پست بگذارید، دوستانتان را دنبال کنید و از بازی، فیلم و نرم‌افزارهای محبوبشان باخبر شوید.</p><div className="cm-row"><Link href="/register" className="btn btn-primary">ثبت‌نام</Link><Link href="/login?next=/feed" className="btn btn-ghost">ورود</Link></div></div>}
        <Feed initial={data.posts} next={data.next} source={`/api/community/feed?${query}`} signedIn={!!viewerId} me={me}
          composer={me && settings.postsEnabled && !tag ? { allowFollowers: settings.followersOnlyAllowed, allowImages: settings.imagesEnabled, maxLength: settings.maxPostLength } : null}
          empty={<div className="cm-empty"><CmIcon name="sparkle" size={30} /><b>{data.mode === 'following' ? 'هنوز پستی از دنبال‌شده‌ها نیست' : 'هنوز پستی نیست'}</b>{data.mode === 'following' && <p>چند نفر را <Link href="/people">دنبال کنید</Link> یا <Link href="/feed?mode=all">همهٔ پست‌ها</Link> را ببینید.</p>}</div>} />
      </div>
      <Sidebar viewerId={viewerId} />
    </div>
    </SectionFrame>
  </MediaShell>
}

export async function PostPage({ id, viewerId }: { id: number; viewerId: number | null }) {
  const result = await getPostPage(id, viewerId).catch(() => null)
  if (!result) return null
  const { post, publicDesign } = result
  const design = publicDesign ? postDesign(post, await getServerLocale()) : undefined
  return <MediaShell section="community" design={design}>
    <div className="container cm-layout">
      <div className="cm-main">
        <Link href="/feed" className="cm-link cm-back">→ بازگشت به تازه‌ها</Link>
        <PostCard post={post} signedIn={!!viewerId} meId={viewerId} expanded />
      </div>
      <Sidebar viewerId={viewerId} />
    </div>
  </MediaShell>
}

type PreviewPost = NonNullable<Awaited<ReturnType<typeof publicPostPreview>>>

function postDesign(post: Pick<PreviewPost, 'id' | 'author'>, locale: 'fa' | 'en', preview?: BuilderPreview) {
  const author = post.author.name
  return {
    surface: 'community-post' as const,
    entryId: post.id,
    preview,
    values: { author, title: locale === 'fa' ? `پست ${author}` : `Post by ${author}`, url: `/feed/p/${post.id}` },
  }
}

/** The editor shows read-only guest content without mounting the interactive feed. */
export async function CommunityPostPreview({ id, preview }: { id: number; preview: BuilderPreview }) {
  const post = await publicPostPreview(id)
  if (!post) return null
  const [locale, theme] = await Promise.all([getServerLocale(), getServerTheme()])
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale === 'fa' ? 'fa-IR' : 'en', { timeZone: 'Asia/Tehran' })
  return <div className="md-page md-community">
    <MediaThemeScope section="community" appearance={theme}>
      <DesignSurface design={postDesign(post, locale, preview)} locale={locale}>
        <div className="container cm-layout" inert>
          <div className="cm-main">
            <Link href="/feed" prefetch={false} className="cm-link cm-back">→ بازگشت به تازه‌ها</Link>
            <article className="cm-post" aria-labelledby={`post-${post.id}-by`}>
              <header className="cm-post-head">
                <Avatar person={post.author} size={44} />
                <div className="cm-post-who" id={`post-${post.id}-by`}>
                  <b className="cm-name-link">{post.author.name}</b>
                  <time className="cm-post-meta" dateTime={post.createdAt}>{date(post.createdAt)}</time>
                </div>
              </header>
              {post.html && <div className="cm-body" dir="auto" dangerouslySetInnerHTML={{ __html: post.html }} />}
              {post.images.length > 0 && <div className={`cm-images is-${Math.min(post.images.length, 4)}`}>
                {post.images.map((src, index) => <img key={`${index}-${src}`} src={src} alt="" loading="lazy" />)}
              </div>}
              {post.all.length > 0 && <div className="cm-comments">
                {post.all.map(comment => <div className="cm-comment" key={comment.id}>
                  <Avatar person={comment.author} size={30} />
                  <div className="cm-comment-bubble">
                    <b>{comment.author.name}</b>
                    <div className="cm-body is-small" dir="auto" dangerouslySetInnerHTML={{ __html: comment.html }} />
                    <time className="cm-comment-meta" dateTime={comment.createdAt}>{date(comment.createdAt)}</time>
                  </div>
                </div>)}
              </div>}
            </article>
          </div>
        </div>
      </DesignSurface>
    </MediaThemeScope>
  </div>
}

export async function PeoplePage({ viewerId, q, sort, page, unfiltered }: { unfiltered?: boolean; viewerId: number | null; q?: string; sort?: string; page?: number }) {
  const data = await peopleDirectory({ q, sort, page }, viewerId)
  const href = (patch: Record<string, string | undefined>) => { const params = new URLSearchParams(Object.entries({ q, sort, ...patch }).filter(([, v]) => v) as [string, string][]); return params.toString() ? `/people?${params}` : '/people' }
  return <MediaShell section="community">
    <SectionFrame slug="people" enabled={!!unfiltered}>
    <div className="container cm-people-page">
      <header className="cm-feed-head">
        <div><h1>کاربران موبوکام</h1><p className="cm-muted">{fa(data.total)} عضو · دنبال کنید تا پست‌ها و فعالیت‌هایشان را در تازه‌ها ببینید.</p></div>
        <form className="cm-search" role="search" action="/people"><CmIcon name="users" size={17} /><input name="q" defaultValue={q} placeholder="جست‌وجوی نام یا نام کاربری" aria-label="جست‌وجوی کاربران" />{sort && <input type="hidden" name="sort" value={sort} />}<button className="btn btn-primary btn-sm">جست‌وجو</button></form>
      </header>
      <div className="cm-seg" role="tablist" aria-label="مرتب‌سازی">{([[undefined, 'محبوب‌ترین'], ['posts', 'فعال‌ترین'], ['new', 'تازه‌واردها']] as [string | undefined, string][]).map(([key, label]) => <Link key={label} role="tab" aria-selected={sort === key} href={href({ sort: key, page: undefined })} className={sort === key ? 'is-active' : ''}>{label}</Link>)}</div>
      <PeopleList people={data.people} signedIn={!!viewerId} />
      {data.pages > 1 && <nav className="cm-pager" aria-label="صفحه‌بندی">{data.page > 1 && <Link href={href({ page: String(data.page - 1) })}>قبلی</Link>}<span className="num">{fa(data.page)} از {fa(data.pages)}</span>{data.page < data.pages && <Link href={href({ page: String(data.page + 1) })}>بعدی</Link>}</nav>}
    </div>
    </SectionFrame>
  </MediaShell>
}
