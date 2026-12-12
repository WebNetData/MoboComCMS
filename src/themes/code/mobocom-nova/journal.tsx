import { Link, ThemeIcon } from '@/themes/sdk/client'
import { themeImage, themeImageSet } from '@/themes/sdk/server'
import type { ThemeJournalProps } from '@/themes/types'

type Story = ThemeJournalProps['stories'][number]
type Edition = NonNullable<ThemeJournalProps['home']>
type Rail = ThemeJournalProps['order'][number]

function select(articles: (Story | undefined)[], max: number) {
  const unique = new Map<number, Story>()
  for (const article of articles) {
    if (article) unique.set(article.id, article)
    if (unique.size === max) break
  }
  return [...unique.values()]
}

function StoryLink({ story, fa, lead = false }: { story: Story; fa: boolean; lead?: boolean }) {
  const width = lead ? 1280 : 640
  const minutes = story.minutes.toLocaleString(fa ? 'fa-IR' : 'en-US')
  return <Link className={lead ? 'nj-story nj-lead' : 'nj-story'} href={`/blog/${story.slug}`}>
    <div className="nj-art">
      <img src={themeImage(story.cover, width)} srcSet={themeImageSet(story.cover, width)}
        sizes={lead ? '(max-width: 860px) 92vw, 60vw' : '(max-width: 600px) 90vw, 360px'}
        alt="" fetchPriority={lead ? 'high' : undefined} loading={lead ? 'eager' : 'lazy'} decoding="async" />
    </div>
    <div className="nj-copy">
      {story.category && <span className="nj-topic">{story.category.name}</span>}
      <h3 dir="auto">{story.title}</h3>
      {story.excerpt && <p>{story.excerpt}</p>}
      <div className="nj-facts">
        {lead && story.author && <bdi>{story.author}</bdi>}
        <span>{story.date}</span>
        <span>{minutes} {fa ? 'دقیقه مطالعه' : 'min read'}</span>
      </div>
    </div>
  </Link>
}

function Stories({ stories, fa, list = false }: { stories: Story[]; fa: boolean; list?: boolean }) {
  return <div className={list ? 'nj-list' : 'nj-grid'}>
    {stories.map(story => <StoryLink key={story.id} story={story} fa={fa} />)}
  </div>
}

function Collection({ title, fa, stories, href }: { title: string; fa: boolean; stories: Story[]; href?: string }) {
  if (!stories.length) return null
  return <section className="nj-collection">
    <h2>{href ? <Link href={href}>{title} <ThemeIcon name="arrow" size={18} /></Link> : title}</h2>
    <Stories stories={stories} fa={fa} />
  </section>
}

function RailView({ rail, data, fa }: { rail: Rail; data: Edition; fa: boolean }) {
  switch (rail) {
    case 'hero': {
      if (!data.hero) return null
      const others = data.heroList.filter(s => s.id !== data.hero?.id)
      return <section className="nj-front">
        <h2 className="nj-line">{fa ? 'در کانون توجه' : 'In focus'}</h2>
        <div className="nj-spread">
          <StoryLink story={data.hero} fa={fa} lead />
          {!!others.length && <Stories stories={others} fa={fa} list />}
        </div>
      </section>
    }
    case 'trending':
      return <Collection title={fa ? 'داغ‌ترین‌ها' : 'Trending'} fa={fa} stories={data.trending} />
    case 'latest': {
      const feed = select([data.latestLead, ...data.latestStrip, ...data.latestRound], 12)
      return feed.length > 0 && <section className="nj-feed">
        <h2>{fa ? 'تازه‌های مجله' : 'Just published'}</h2>
        <Stories stories={feed} fa={fa} list />
      </section>
    }
    case 'categories':
      return !!data.categories.length && <section>
        <h2>{fa ? 'موضوعات' : 'Topics'}</h2>
        <nav className="nj-topics" aria-label={fa ? 'موضوعات مجله' : 'Journal topics'}>
          {data.categories.map(topic => <Link key={topic.id} href={topic.href}>{topic.name}
            <span>{topic.count.toLocaleString(fa ? 'fa-IR' : 'en-US')}</span></Link>)}
        </nav>
      </section>
    case 'news':
      return <Collection title={fa ? 'خبرها' : 'News'} fa={fa} stories={select([...data.news, ...data.newsRows], 9)} />
    case 'weekly':
      return <section className="nj-rank">
        <h2>{fa ? 'مرور مطالب' : 'Explore stories'}</h2>
        {data.weekly.map((group, i) => <details name="nova-journal-sort" key={group.key} open={i === 0}>
          <summary>{group.label}</summary>
          <ol>{group.stories.map(s => <li key={s.id}><Link href={`/blog/${s.slug}`}>{s.title}</Link></li>)}</ol>
        </details>)}
      </section>
    case 'archive':
      return <Collection title={fa ? 'از آرشیو' : 'From the archive'} fa={fa} stories={data.archive} href="/blog?page=1" />
    case 'blocks':
      return data.blocks.map(({ category, stories }) => <Collection key={category.id} title={category.name} href={category.href} fa={fa} stories={stories} />)
    case 'panel':
      return data.panel && <Collection title={data.panel.category.name} href={data.panel.category.href} fa={fa} stories={data.panel.stories} />
    case 'social':
      return <Collection title={fa ? 'انتخاب سردبیر' : 'Editors’ picks'} fa={fa} stories={data.social} />
  }
}

export default function Journal({ section, fa, home, title, total, stories, topics, search, empty, pagination, order }: ThemeJournalProps) {
  return <div className="nj-page nv-width" id="journal-results" data-edition={home ? 'home' : 'archive'}>
    <header className="nj-mast">
      <div>
        {!home && <Link className="nj-back" href="/blog">{section}</Link>}
        <h1>{title}</h1>
        <span>{total.toLocaleString(fa ? 'fa-IR' : 'en-US')} {fa ? 'مطلب' : 'stories'}</span>
      </div>
      {home && <Link className="nj-browse" href="/blog?page=1">{fa ? 'آرشیو مجله' : 'Archive'}<ThemeIcon name="arrow" size={18} /></Link>}
      {search}
    </header>
    {!home && <nav className="nj-topics" aria-label={fa ? 'موضوعات مجله' : 'Journal topics'}>
      {topics.map(topic => <Link key={topic.href} href={topic.href} aria-current={topic.active ? 'page' : undefined}>{topic.label}</Link>)}
    </nav>}
    {!stories.length ? <div className="nj-empty"><p>{empty}</p><Link href="/blog">{section}</Link></div>
      : home ? order.map(rail => <RailView key={rail} rail={rail} data={home} fa={fa} />)
      : <section className="nj-results"><h2>{fa ? 'فهرست مطالب' : 'Stories'}</h2><Stories stories={stories} fa={fa} /></section>}
    {home ? <Link className="nj-archive" href="/blog?page=1">
      {fa ? 'مشاهدهٔ همهٔ نوشته‌ها' : 'Browse every story'}<ThemeIcon name="arrow" size={20} />
    </Link> : pagination}
  </div>
}
