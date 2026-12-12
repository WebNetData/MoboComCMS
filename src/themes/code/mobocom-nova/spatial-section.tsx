import { Link, ThemeIcon as Icon } from '@/themes/sdk/client'
import { themeImage, themeImageSet } from '@/themes/sdk/server'
import { SpatialLight } from './spatial-light'
import type { ThemeSectionProps } from '@/themes/types'

const spaces = {
  store: { icon: 'bag', name: ['فروشگاه', 'Store'], headline: ['هر خرید، یک کشف تازه', 'Find your next upgrade'], path: '/products', links: [['کالای فیزیکی', 'Physical goods', '/products?kind=PHYSICAL'], ['محصولات دیجیتال', 'Digital goods', '/products?kind=VIRTUAL'], ['فروشگاه فایل', 'Files', '/products?files=1']] },
  journal: { icon: 'book', name: ['مجله', 'Magazine'], headline: ['یک داستان تازه برای خواندن', 'Find your next story'], path: '/blog', links: [['تازه‌ترین مطالب', 'Latest stories', '/blog?page=1']] },
  music: { icon: 'music', name: ['موزیک', 'Music'], headline: ['یک جهان برای شنیدن', 'Find your next sound'], path: '/music', links: [['همهٔ آهنگ‌ها', 'Browse tracks', '/music/browse'], ['آلبوم‌ها', 'Albums', '/music/albums'], ['پلی‌لیست‌ها', 'Playlists', '/music/playlists']] },
  cinema: { icon: 'film', name: ['فیلم و سریال', 'Film & series'], headline: ['صندلی‌ات را انتخاب کن', 'Take your seat'], path: '/cinema', links: [['فیلم‌ها', 'Movies', '/cinema/browse?kind=MOVIE'], ['سریال‌ها', 'Series', '/cinema/browse?kind=SERIES'], ['تقویم پخش', 'Release calendar', '/cinema/calendar']] },
  games: { icon: 'gamepad', name: ['بازی', 'Games'], headline: ['بازی بعدی‌ات را پیدا کن', 'Find your next game'], path: '/games', links: [['همهٔ بازی‌ها', 'Browse games', '/games/browse'], ['برترین‌ها', 'Top games', '/games/top'], ['تقویم انتشار', 'Release calendar', '/games/calendar']] },
  software: { icon: 'layers', name: ['نرم‌افزار', 'Software'], headline: ['ابزار مناسب برای کار بعدی', 'Tools for your next project'], path: '/software', links: [['همهٔ نرم‌افزارها', 'Browse software', '/software/browse'], ['نسخه‌های تازه', 'Latest releases', '/software/releases'], ['سازندگان', 'Publishers', '/studios']] },
  forum: { icon: 'chat', name: ['تالار گفتمان', 'Community'], headline: ['بحث از همین‌جا شروع می‌شود', 'Start a conversation'], path: '/forum', links: [['تازه‌ترین موضوع‌ها', 'Latest discussions', '/forum/latest'], ['فعالیت‌ها', 'Activity', '/forum/activity']] },
  prompts: { icon: 'sparkles', name: ['پرامپت مستر', 'Prompt Master'], headline: ['ایده‌ات را بساز', 'Give your idea shape'], path: '/prompts', links: [['میز کار', 'Open studio', '/prompts#prompt-studio'], ['کتابخانهٔ الگوها', 'Template library', '/prompts/library'], ['تاریخچهٔ من', 'My history', '/prompts/history']] },
} as const

export default function SpatialSectionLayout({ section, fa, artwork, children, heading, description, replacesHeading, action, stats, feature, contentIntro }: ThemeSectionProps) {
  const space = spaces[section]
  const language = fa ? 0 : 1
  const label = space.name[language]
  const artTitle = artwork?.title
  const art = artwork?.src && <img src={themeImage(artwork.src, 720)} srcSet={themeImageSet(artwork.src, 720)}
    sizes="(max-width: 700px) 87vw, 520px" alt="" width={720} height={500} fetchPriority="high" />
  const Heading = replacesHeading ? 'h1' : 'p'
  const destinations: { href: string; label: string }[] = space.links.map(link => ({
    href: link[2], label: action?.href === link[2] ? action.label : link[language],
  }))
  if (action && !destinations.some(link => link.href === action.href)) destinations.unshift(action)
  return <div className="nova-space" data-nova-space={section}>
    <header className="nova-pavilion" data-has-art={!!art}>
      <SpatialLight />
      <div className="nova-pavilion-copy">
        <Link className="nova-pavilion-location" href={space.path}>
          <Icon name={space.icon} size={19} /><span>{label}</span>
        </Link>
        <Heading className="nova-pavilion-title">{heading || space.headline[language]}</Heading>
        {description && <p className="nova-space-description">{description}</p>}
        {feature && <div className="nova-space-feature">{feature}</div>}
      </div>
      <nav className="nova-pavilion-dock" aria-label={fa ? 'مسیرهای اصلی ' + label : label + ' destinations'}>
        {destinations.map(({ href, label }) => <Link key={href} href={href} className={action?.href === href ? 'nova-pavilion-action' : undefined}>
          <span>{label}</span><Icon name="arrow" className="nova-directional" size={16} />
        </Link>)}
      </nav>
      <div className="nova-pavilion-view">
        <div className="nova-pavilion-art">
          <span className="nova-pavilion-emblem" aria-hidden="true"><Icon name={space.icon} size={72} /></span>
          {art}
        </div>
        {artTitle && artwork?.href && <Link href={artwork.href} className="nova-pavilion-caption">
          <span dir="auto">{artTitle}</span><Icon name="arrow" className="nova-directional" size={16} />
        </Link>}
      </div>
      {stats?.length ? <dl className="nova-pavilion-stats">{stats.map(stat => <div key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd></div>)}</dl> : null}
    </header>
    <div className="nova-space-content">{contentIntro}{children}</div>
  </div>
}
