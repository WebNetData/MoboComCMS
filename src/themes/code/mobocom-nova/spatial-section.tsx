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
  return <div className="nova-space" data-nova-space={section}>
    <header className="nova-space-stage">
      <SpatialLight />
      <div className="nova-space-copy">
        <Link className="nova-space-location" href={space.path}>
          <Icon name={space.icon} size={19} /><span>{label}</span>
        </Link>
        <Heading className="nova-space-title">{heading || space.headline[language]}</Heading>
        {description && <p className="nova-space-description">{description}</p>}
        {feature && <div className="nova-space-feature">{feature}</div>}
        <nav className="nova-space-dock" aria-label={fa ? 'مسیرهای اصلی ' + label : label + ' destinations'}>
          {action && <Link href={action.href}>{action.label}<Icon name="arrow" size={14} /></Link>}
          {space.links.map(link => <Link key={link[2]} href={link[2]}>{link[language]}<Icon name="arrow" size={14} /></Link>)}
        </nav>
      </div>
      <div className="nova-space-art">
        <div className="nova-space-plane" aria-hidden="true"><div className="nova-space-plane-inner" /><div className="nova-space-signal"><i /><i /><i /></div></div>
        {art && <div className="nova-space-artwork">
          <span className="nova-space-art-fallback" aria-hidden="true"><Icon name={space.icon} size={72} /></span>
          {art}
        </div>}
        {!art && !stats?.length && <span className="nova-space-emblem" aria-hidden="true"><Icon name={space.icon} size={82} /></span>}
        {stats?.length ? <dl className="nova-space-stats">{stats.map(stat => <div key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd></div>)}</dl> : null}
        {artTitle && artwork?.href && <Link href={artwork.href} className="nova-space-art-link"><span dir="auto">{artTitle}</span><Icon name="arrow" size={16} /></Link>}
      </div>
    </header>
    <div className="nova-space-content">{contentIntro}{children}</div>
  </div>
}
