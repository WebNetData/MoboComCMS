import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import { browseDesign } from '@/modules/site/server/builder-surfaces'
import SectionName from '@/components/site/SectionName'
import type { Metadata } from 'next'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import { listingMeta } from '@/modules/seo/domain/seo'
import Link from '@/components/AppLink'
import { requireModule } from '@/extensions/server/modules'
import { softwareFeed } from '@/modules/media/server/queries'
import { softwarePortalChrome } from '@/modules/media/server/software-portal'
import { ownerIdsForTermSlug, primaryTerms } from '@/modules/taxonomy/server/taxonomy'
import { activeLists, listLabels } from '@/modules/vocabulary/server/vocabulary'
import MediaShell from '@/components/media/MediaShell'
import { EmptyState } from '@/components/media/MediaCards'
import { Pager, SoftwareLayout, SoftwarePost, SoftwareSidebar, SoftwareStatsStrip } from '@/components/software/SoftwarePortal'
import { toPublicPath } from '@/platform/routing/aliases'

export type BrowseProps = Props
type Params = Record<string, string | undefined>
type Props = { searchParams: Promise<Params> }

/** `licenseNames`: the owner's names of the licence codes. */
function heading(params: Params, licenseNames: Record<string, string>) {
  if (params.q) return `نتایج جست‌وجوی «${params.q}»`
  if (params.developer) return `نرم‌افزارهای ساختهٔ ${params.developer}`
  if (params.publisher) return `نرم‌افزارهای منتشرشدهٔ ${params.publisher}`
  const parts = [params.category, params.platform].filter(Boolean)
  if (parts.length) return `دانلود نرم‌افزار ${parts.join(' برای ')}`
  if (params.license) return `نرم‌افزارهای ${licenseNames[params.license] || params.license}`
  return params.sort === 'popular' ? 'پردانلودترین نرم‌افزارها' : 'آخرین نرم‌افزارها و به‌روزرسانی‌ها'
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams
  const seo = listingMeta('/software/browse', params, ['platform', 'category', 'page'])
  return { title: heading(params, (await listLabels('software')).LICENSE ?? {}), robots: seo.index ? undefined : { index: false, follow: true }, alternates: { canonical: toPublicPath(seo.canonical) } }
}

/** Full list with search, sort and licence filters (also the target of the section search). */
export default async function SoftwareBrowsePage({ searchParams, preview }: BrowseProps & { preview?: BuilderPreview }) {
  await requireModule('software')
  const params = await searchParams
  const ids = params.term ? await ownerIdsForTermSlug('software', params.term) : null
  const [feed, chrome, licenses] = await Promise.all([
    softwareFeed({ platform: params.platform, category: params.category, license: params.license, developer: params.developer, publisher: params.publisher, developerStudioId: Number(params.developerStudioId) || undefined, publisherStudioId: Number(params.publisherStudioId) || undefined, sort: params.sort, q: params.q, page: Number(params.page) || 1, ...(ids ? { ids } : {}) }),
    softwarePortalChrome(),
    activeLists('software').then((lists) => lists.LICENSE || []),
  ])
  const licenseNames = (await listLabels('software')).LICENSE ?? {}
  const terms = await primaryTerms('software', feed.items.map((item) => item.id))
  const query = (patch: Params) => {
    const next = new URLSearchParams(Object.entries({ ...params, ...patch }).filter((entry): entry is [string, string] => !!entry[1]))
    return `/software/browse${next.size ? `?${next}` : ''}`
  }
  const sorts = [['', 'جدیدترین'], ['popular', 'پردانلود'], ['views', 'پربازدید'], ['name', 'الفبایی']]
  const filtered = Boolean(params.q || params.platform || params.category || params.term || params.license || params.developer ||
    params.publisher || params.developerStudioId || params.publisherStudioId)
  const pager = <Pager page={feed.page} pages={feed.pages} fa href={(n) => query({ page: n > 1 ? String(n) : undefined })} />
  return (
    <MediaShell design={browseDesign('browse-software', heading(params, licenseNames), preview)} section="software" search={{ action: '/software/browse', placeholder: 'جست‌وجوی نرم‌افزار…', value: params.q }}>
      <CollectionPageMarkup path={listingMeta('/software/browse', params, ['platform', 'category', 'page']).canonical} name={heading(params, licenseNames)} />
      <SoftwareStatsStrip stats={chrome.stats} />
      <SoftwareLayout sidebar={<SoftwareSidebar data={chrome.sidebar} fa active={{ platform: params.platform, category: params.category }} terms={chrome.terms} suggestions={chrome.suggestions} promo={chrome.promo} />}>
        <nav className="tc-crumbs sp-crumbs" aria-label="مسیر صفحه"><Link href="/software"><SectionName id="software">نرم‌افزار</SectionName></Link><span aria-hidden="true"> › </span><span aria-current="page">{heading(params, licenseNames)}</span></nav>
        <header className="sp-list-head"><h1>{heading(params, licenseNames)}</h1><span>{feed.total.toLocaleString('fa-IR')} نرم‌افزار</span></header>
        <div className="sp-filters">
          <nav className="md-chips" aria-label="مرتب‌سازی">{sorts.map(([value, label]) => <Link key={value} href={query({ sort: value || undefined, page: undefined })} className={(params.sort || '') === value ? 'is-active' : ''} aria-current={(params.sort || '') === value ? 'page' : undefined}>{label}</Link>)}</nav>
          <nav className="md-chips" aria-label="مجوز"><Link href={query({ license: undefined, page: undefined })} className={!params.license ? 'is-active' : ''} aria-current={!params.license ? 'page' : undefined}>همه مجوزها</Link>{licenses.map(({ code: l, name }) => <Link key={l} href={query({ license: l, page: undefined })} className={params.license === l ? 'is-active' : ''} aria-current={params.license === l ? 'page' : undefined}>{name}</Link>)}</nav>
        </div>
        {pager}
        {feed.items.length ? feed.items.map((item) => <SoftwarePost key={item.id} item={item} fa term={terms.get(item.id)} />) : <EmptyState
          fa icon={filtered ? 'search' : 'devices'} title={filtered ? 'نرم‌افزاری پیدا نشد' : 'هنوز نرم‌افزاری منتشر نشده است'}
          text={filtered ? 'نام نرم‌افزار را بررسی کنید یا فیلترها را بردارید.' : undefined}
          action={filtered ? { href: '/software/browse', label: 'نمایش همهٔ نرم‌افزارها' } : undefined}
        />}
        {pager}
      </SoftwareLayout>
    </MediaShell>
  )
}
