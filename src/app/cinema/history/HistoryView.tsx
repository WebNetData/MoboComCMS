import Link from '@/components/AppLink'
import DesignSurface from '@/components/content/builder/DesignSurface'
import MediaThemeScope from '@/components/media/MediaThemeScope'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import type { watchHistory } from '@/modules/cinema/server/progress'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import { sized, srcSet } from '@/shared/media/image'
import HistoryActions from './HistoryActions'

type History = Awaited<ReturnType<typeof watchHistory>>

export function CinemaHistoryContent({ fa, history }: { fa: boolean; history?: History }) {
  const numberLocale = fa ? 'fa-IR' : 'en-US'
  return <div className="container md-body cn-history" inert={!history || undefined}>
    <header className="cn-history-head">
      <div>
        <span className="md-eyebrow">{fa ? 'کتابخانهٔ خصوصی' : 'Private library'}</span>
        <h1>{fa ? 'تاریخچهٔ تماشا' : 'Watch history'}</h1>
        <p>{fa ? 'فیلم‌ها و قسمت‌هایی که تماشا کرده‌اید یا ناتمام گذاشته‌اید.' : 'Films and episodes you watched or left unfinished.'}</p>
      </div>
      {!!history?.total && <HistoryActions fa={fa} />}
    </header>
    {history?.items.length ? <div className="cn-history-grid">
      {history.items.map((item) => <Link key={item.key} href={item.href} className="cn-continue-card">
        <span className="cn-continue-poster">
          {item.poster ? <img src={sized(item.poster, 160)} srcSet={srcSet(item.poster, 160)} alt="" loading="lazy" />
            : <span aria-hidden="true">▶</span>}
        </span>
        <b>{fa ? item.title : item.titleEn || item.title}</b>
        <small>{item.subtitle || (item.completed ? (fa ? 'تماشا شده' : 'Watched') : (fa ? 'ناتمام' : 'In progress'))}</small>
        <span className="cn-continue-progress" role="meter" aria-valuenow={item.percent} aria-valuemin={0} aria-valuemax={100} aria-label={fa ? 'پیشرفت تماشا' : 'Watch progress'}>
          <span style={{ width: `${item.percent}%` }} />
        </span>
      </Link>)}
    </div> : <p className="md-empty">
      {history ? <>
        {fa ? 'هنوز موردی برای نمایش ندارید.' : 'No watch history yet.'}{' '}
        <Link href="/cinema">{fa ? 'مرور فیلم‌ها' : 'Browse cinema'}</Link>
      </> : fa ? 'پیش‌نمایش حساب بدون سابقهٔ تماشا' : 'Sample account with no watch history'}
    </p>}
    {history && history.pages > 1 && <nav className="cn-history-pages" aria-label={fa ? 'صفحه‌بندی تاریخچه' : 'History pages'}>
      {history.page > 1 && <Link href={`/cinema/history?page=${history.page - 1}`}>{fa ? 'قبلی' : 'Previous'}</Link>}
      <span>{history.page.toLocaleString(numberLocale)} / {history.pages.toLocaleString(numberLocale)}</span>
      {history.page < history.pages && <Link href={`/cinema/history?page=${history.page + 1}`}>{fa ? 'بعدی' : 'Next'}</Link>}
    </nav>}
  </div>
}

export async function CinemaHistoryPreview({ preview }: { preview: BuilderPreview }) {
  const [locale, appearance] = await Promise.all([getServerLocale(), getServerTheme()])
  return <MediaThemeScope section="cinema" appearance={appearance}>
    <DesignSurface design={{ surface: 'cinema-history', entryId: 0, preview }} locale={locale}>
      <CinemaHistoryContent fa={locale === 'fa'} />
    </DesignSurface>
  </MediaThemeScope>
}
