import type { Metadata } from 'next'
import CloudBar from '@/components/hosting/CloudBar'
import { ThemeFooter, ThemeHeader } from '@/components/content/builder/ThemeChrome'
import { requireModule } from '@/extensions/server/modules'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import { getPublicNavigationPages } from '@/modules/site/server/navigation'
import { withSectionSeo } from '@/modules/site/server/section-seo'
import { cloudIncidentAreas, cloudIncidentAreaLabels, incidentStatusLabels } from '@/modules/support/domain/incidents'
import { publicCloudIncidents } from '@/modules/support/server/cloud-incidents'
import { cloudCanonicalUrl } from '@/modules/site/server/cloud-urls'
import CloudPublicMarkup from '@/components/hosting/CloudPublicMarkup'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  return withSectionSeo('hosting', {
    title: 'وضعیت سرویس‌های ابر موبوکام',
    description: 'اطلاعیه‌های اختلال، تعمیر و نگهداری و رفع مشکل سرویس‌های ابر موبوکام',
    alternates: { canonical: await cloudCanonicalUrl('/cloud/status') },
  })
}

const time = new Intl.DateTimeFormat('fa-IR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran',
})

export default async function CloudStatusPage() {
  await requireModule('hosting')
  const [locale, theme, navPages, incidents] = await Promise.all([
    getServerLocale(), getServerTheme(), getPublicNavigationPages(), publicCloudIncidents().catch(() => null),
  ])
  const published = incidents?.flatMap(incident => {
    const area = cloudIncidentAreas.find(value => value === incident.cloudArea)
    const statuses = ['INVESTIGATING', 'MAINTENANCE', 'RESOLVED'] as const
    const status = statuses.find(value => value === incident.status)
    return area && status ? [{ ...incident, area, status }] : []
  })
  const active = published?.filter(incident => incident.status !== 'RESOLVED')
  return <>
    <CloudPublicMarkup path="/cloud/status" name="وضعیت سرویس‌های ابر موبوکام" />
    <ThemeHeader context={{ route: 'other' }} theme={theme} locale={locale} navPages={navPages} />
    <CloudBar active="status" />
    <main className="container py-6" dir="rtl" lang="fa">
      <h1 className="h2 mb-3">وضعیت سرویس‌های ابر موبوکام</h1>
      {published === undefined
        ? <p role="status">دریافت اطلاعیه‌ها موقتاً ممکن نیست.</p>
        : <>
          {!active?.length && <p className="muted mb-4">در حال حاضر اطلاعیهٔ فعالی منتشر نشده است.</p>}
          {published.length > 0 && <ul className="space-y-3" aria-label="اطلاعیه‌های فعال و رفع‌شدهٔ هفت روز اخیر">
            {published.map(incident => <li className="card" key={incident.id}>
              <p className="muted">{cloudIncidentAreaLabels[incident.area][0]} · {incidentStatusLabels[incident.status][0]}</p>
              <h2 className="h3 mt-2">{incident.titleFa}</h2>
              <p className="guide-copy mt-2">{incident.messageFa}</p>
              <p className="muted mt-2">آخرین به‌روزرسانی <time dateTime={incident.updatedAt.toISOString()}>{time.format(incident.updatedAt)}</time></p>
            </li>)}
          </ul>}
        </>}
    </main>
    <ThemeFooter context={{ route: 'other' }} locale={locale} navPages={navPages} />
  </>
}
