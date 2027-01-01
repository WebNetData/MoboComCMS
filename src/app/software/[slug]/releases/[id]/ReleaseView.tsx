import type { ReactNode } from 'react'
import SectionName from '@/components/site/SectionName'
import Link from '@/components/AppLink'
import { notFound } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import { softwarePortalChrome } from '@/modules/media/server/software-portal'
import MediaShell from '@/components/media/MediaShell'
import Gallery from '@/components/media/Gallery'
import CopyText from '@/components/software/CopyText'
import { SoftwareLayout, SoftwareSidebar, SoftwareStatsStrip } from '@/components/software/SoftwarePortal'
import { withTextDirections } from '@/modules/editor/domain/rich-text'
import { publicSoftwareReleasePreview, softwareReleaseIndexable } from '@/modules/media/server/queries'
import { browseDesign } from '@/modules/site/server/builder-surfaces'
import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import { getServerLocale } from '@/i18n/server'

type Release = NonNullable<Awaited<ReturnType<typeof publicSoftwareReleasePreview>>>
type Props = {
  release: Release
  chrome: Awaited<ReturnType<typeof softwarePortalChrome>>
} & (
  | { preview: BuilderPreview; children?: never; structuredData?: never }
  | { preview?: never; children: ReactNode; structuredData: ReactNode }
)

const date = (value: Date) => value.toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' })

export async function SoftwareReleasePreview({ id, preview }: { id: number; preview: BuilderPreview }) {
  await requireModule('software')
  const [release, chrome] = await Promise.all([publicSoftwareReleasePreview(id), softwarePortalChrome()])
  if (!release) notFound()
  return <ReleaseView release={release} chrome={chrome} preview={preview} />
}

export async function ReleaseView({ release, chrome, preview, children, structuredData }: Props) {
  const { slug, title } = release.software
  const design = softwareReleaseIndexable(release.software)
    ? browseDesign('browse-software-release', title + ' · ' + release.version, preview,
      `/software/${encodeURIComponent(slug)}/releases/${release.id}`, release.id)
    : undefined
  return <MediaShell section="software" design={design}>
    {structuredData}
    <SoftwareStatsStrip stats={chrome.stats} />
    <SoftwareLayout sidebar={<SoftwareSidebar data={chrome.sidebar} fa terms={chrome.terms} suggestions={chrome.suggestions} promo={chrome.promo} />}>
      <nav className="tc-crumbs sp-crumbs" aria-label="مسیر صفحه"><Link href="/software"><SectionName id="software">نرم‌افزار</SectionName></Link><span aria-hidden="true"> › </span><Link href="/software/releases">نسخه‌ها</Link><span aria-hidden="true"> › </span><Link href={`/software/${slug}`}>{release.software.title}</Link><span aria-hidden="true"> › </span><span aria-current="page"><bdi dir="ltr">{release.version}</bdi></span></nav>
      <article className="sp-card sp-release-detail">
        <header className="sp-release-detail-head"><span className="sp-release-archive-icon">{release.software.icon ? <img src={release.software.icon} alt="" /> : release.software.title.slice(0, 1)}</span><div><p>{release.channel === 'BETA' ? 'نسخهٔ آزمایشی' : release.channel === 'NIGHTLY' ? 'نسخهٔ شبانه' : 'نسخهٔ پایدار'}</p><h1>{release.software.title} <bdi dir="ltr">{release.version}</bdi></h1><time dateTime={release.releasedAt.toISOString()}>{date(release.releasedAt)}</time></div></header>
        <div className="sp-release-detail-meta">{release.software.developer && <span>سازنده: {release.software.developerStudioId ? <Link href={`/studios/${release.software.developerStudioId}`}>{release.software.developer}</Link> : release.software.developer}</span>}{release.size && <span>حجم: <bdi dir="ltr">{release.size}</bdi></span>}</div>
        {release.targets.length > 0 && <section><h2>سازگاری</h2><div className="sp-release-targets">{release.targets.map((target) => <span key={target.id}><bdi dir="ltr">{target.platform}{target.architecture ? ` · ${target.architecture}` : ''}{target.minVersion ? ` · ${target.minVersion}+` : ''}</bdi>{target.notes && <> · {target.notes}</>}</span>)}</div></section>}
        {release.requirements && <section><h2>نیازمندی‌ها</h2><p className="sw-requirements">{release.requirements}</p></section>}
        {release.changelog && <section><h2>تغییرات این نسخه</h2><div className="md-prose" dangerouslySetInnerHTML={{ __html: withTextDirections(release.changelog) }} /></section>}
        {release.screenshots.length > 0 && <section><h2>تصاویر نسخه</h2><Gallery images={release.screenshots} fa /></section>}
        {release.checksum && <p className="sp-release-hash">SHA-256: <CopyText value={release.checksum} label="SHA-256" /></p>}
        <section id="download"><h2>فایل‌های دانلود</h2>
          {preview ? <p className="muted" data-release-preview="">
            {await getServerLocale() === 'fa' ? 'خرید و دانلود در پیش‌نمایش غیرفعال است.' : 'Purchases and downloads are disabled in preview.'}
          </p> : children}
        </section>
        <nav className="sp-release-detail-links" aria-label="پیوندهای نسخهٔ نرم‌افزار"><Link href={`/software/${slug}`}>صفحهٔ نرم‌افزار ←</Link><Link href={`/software/releases?software=${encodeURIComponent(slug)}`}>نسخه‌های دیگر ←</Link></nav>
      </article>
    </SoftwareLayout>
  </MediaShell>
}
