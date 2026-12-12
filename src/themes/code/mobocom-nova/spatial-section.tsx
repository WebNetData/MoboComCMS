import { Link, ThemeIcon as Icon } from '@/themes/sdk/client'
import { themeImage, themeImageSet } from '@/themes/sdk/server'
import Image from './image'
import type { ThemeSectionProps } from '@/themes/types'

const spaces = {
  store: { icon: 'bag', name: ['فروشگاه', 'Store'], links: [['کالای فیزیکی', 'Physical goods', '/products?kind=PHYSICAL'], ['محصولات دیجیتال', 'Digital goods', '/products?kind=VIRTUAL'], ['فروشگاه فایل', 'Files', '/products?files=1']] },
  journal: { icon: 'book', name: ['مجله', 'Magazine'], links: [['تازه‌ترین مطالب', 'Latest stories', '/blog?page=1']] },
  music: { icon: 'music', name: ['موزیک', 'Music'], links: [['همهٔ آهنگ‌ها', 'Browse tracks', '/music/browse'], ['آلبوم‌ها', 'Albums', '/music/albums'], ['پلی‌لیست‌ها', 'Playlists', '/music/playlists']] },
  cinema: { icon: 'film', name: ['فیلم و سریال', 'Film & series'], links: [['فیلم‌ها', 'Movies', '/cinema/browse?kind=MOVIE'], ['سریال‌ها', 'Series', '/cinema/browse?kind=SERIES'], ['تقویم پخش', 'Release calendar', '/cinema/calendar']] },
  games: { icon: 'gamepad', name: ['بازی', 'Games'], links: [['همهٔ بازی‌ها', 'Browse games', '/games/browse'], ['برترین‌ها', 'Top games', '/games/top'], ['تقویم انتشار', 'Release calendar', '/games/calendar']] },
  software: { icon: 'layers', name: ['نرم‌افزار', 'Software'], links: [['همهٔ نرم‌افزارها', 'Browse software', '/software/browse'], ['نسخه‌های تازه', 'Latest releases', '/software/releases'], ['سازندگان', 'Publishers', '/studios']] },
  forum: { icon: 'chat', name: ['تالار گفتمان', 'Community'], links: [['تازه‌ترین موضوع‌ها', 'Latest discussions', '/forum/latest'], ['فعالیت‌ها', 'Activity', '/forum/activity']] },
  prompts: { icon: 'sparkles', name: ['پرامپت مستر', 'Prompt Master'], links: [['میز کار', 'Open studio', '/prompts#prompt-studio'], ['کتابخانهٔ الگوها', 'Template library', '/prompts/library'], ['تاریخچهٔ من', 'My history', '/prompts/history']] },
} as const

export default function SectionLayout(props: ThemeSectionProps) {
  const { section, fa, artwork, children, heading, description, replacesHeading, action, stats, feature, contentIntro } = props
  const space = spaces[section]
  const lang = fa ? 0 : 1
  const label = space.name[lang]
  const Heading = replacesHeading ? 'h1' : 'h2'
  const routes: { href: string; label: string }[] = space.links.map(item => ({
    href: item[2], label: action?.href === item[2] ? action.label : item[lang],
  }))
  if (action && !routes.some(route => route.href === action.href)) routes.unshift(action)
  const nav = <nav className="nv-routes" aria-label={fa ? 'مسیرهای ' + label : label + ' destinations'}>
    {routes.map(route => <Link key={route.href} href={route.href} className={action?.href === route.href ? 'nv-primary' : undefined}>
      {route.label}<Icon name={action?.href === route.href ? 'plus' : 'arrow'} size={16} className="nv-forward" />
    </Link>)}
  </nav>
  const title = <div className="nv-title">
    <Heading>{heading || label}</Heading>
    {description && <p>{description}</p>}
  </div>
  const art = artwork?.src && <img src={themeImage(artwork.src, 720)} srcSet={themeImageSet(artwork.src, 720)}
    sizes="(max-width: 700px) 90vw, 460px" alt="" width={720} height={500} fetchPriority="high" />
  const mark = <span className="nv-stamp"><Icon name={space.icon} size={25} />{label}</span>
  const spotlight = artwork?.href && artwork.title && <Link className="nv-pick" href={artwork.href}>
    <Image src={artwork.src ? themeImage(artwork.src, 240) : undefined} icon={space.icon} eager /><span dir="auto">{artwork.title}</span><Icon name="arrow" className="nv-forward" size={18} />
  </Link>
  function opening() {
    switch (section) {
      case 'music': return <>
        <div className="nv-disc" aria-hidden="true"><div>{art || <Icon name="music" size={64} />}</div></div>
        <div className="nv-track">{mark}{title}{feature}</div>{nav}
      </>
      case 'store': return <>
        <div>{title}{nav}</div>
        <div className="nv-bags" aria-hidden="true"><i /><i /><i><Icon name="bag" size={48} /></i></div>
      </>
      case 'journal': return <>
        <div className="nv-edition">{title}{nav}</div>
        {spotlight}
      </>
      case 'cinema': return <>
        <div className="nv-marquee">{title}{nav}</div>
        {spotlight}
      </>
      case 'games': return <>
        <div className="nv-arcade"><Icon name="gamepad" size={40} />{title}</div>
        {nav}{spotlight}
      </>
      case 'software': return <>
        <div className="nv-stack" aria-hidden="true"><i /><i /><i><Icon name="code" size={38} /></i></div>
        {title}{nav}
      </>
      case 'prompts': return <>
        <div>{title}{nav}</div>
        <div className="nv-print" aria-hidden="true">{art}<Icon name="sparkles" size={42} /></div>
      </>
      case 'forum': return <>
        {title}{nav}
        {!!stats?.length && <dl className="nv-stats">{stats.map(stat =>
          <div key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd></div>)}</dl>}
      </>
    }
  }
  return <div className="nv-district" data-nova-space={section}>
    <header className="nv-opening">{opening()}</header>
    <div className="nv-content">{contentIntro}{children}</div>
  </div>
}
