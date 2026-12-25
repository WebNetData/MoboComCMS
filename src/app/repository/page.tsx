import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import Link from '@/components/AppLink'
import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'
import CollectionPageMarkup from '@/components/site/CollectionPageMarkup'
import { getServerTheme } from '@/i18n/server'
import { publicVendorConfig, publicListing } from '@/modules/repository/server/vendor'
import { pageMeta } from '@/modules/site/server/seo'

export const dynamic = 'force-dynamic'
const path = '/repository'
const fallbackName = 'افزونه‌ها و قالب‌ها'
const description = 'افزونه و قالب برای موبوکام؛ رایگان و پولی با لایسنس.'
const catalog = cache(publicVendorConfig)

type Props = { searchParams: Promise<{ kind?: string; q?: string }> }
const filtered = (params: Awaited<Props['searchParams']>) => params.kind !== undefined || params.q !== undefined

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const config = await catalog()
  if (!config) return { robots: { index: false, follow: false } }
  const metadata = await pageMeta({ title: config.name || fallbackName, description, path, locale: 'fa' })
  return filtered(await searchParams) ? { ...metadata, robots: { index: false, follow: true } } : metadata
}

export default async function RepositoryPage({ searchParams }: Props) {
  const config = await catalog()
  if (!config) notFound()
  const params = await searchParams
  const { kind, q } = params
  const items = await publicListing({ kind, q })
  const name = config.name || fallbackName
  return <><SiteHeader theme={await getServerTheme()} /><main className="rp-public" dir="rtl">
    {!filtered(params) && <CollectionPageMarkup path={path} name={name} description={description} />}
    <header><h1>{name}</h1><p className="muted">هر مورد با یک کلیک از پنل مدیریت سایت شما نصب می‌شود؛ نسخه‌ها امضاشده‌اند.</p></header>
    <form className="sa-filters" role="search"><select className="input" name="kind" defaultValue={kind || ''} aria-label="نوع"><option value="">همه</option><option value="PLUGIN">افزونه‌ها</option><option value="THEME">قالب‌ها</option></select><input className="input" type="search" name="q" defaultValue={q || ''} placeholder="جست‌وجو…" aria-label="جست‌وجو" /><button className="btn btn-primary">جست‌وجو</button></form>
    <div className="rp-grid">{items.map((p) => <article key={p.slug} className="rp-card">
      <header><b><Link href={`/repository/${p.slug}`}>{p.name}</Link></b><span className="sa-state">{p.kind === 'THEME' ? 'قالب' : 'افزونه'}</span></header>
      <p className="rp-sum">{p.summary}</p>
      <footer><b>{p.priceLabel}</b><span className="sa-sub" dir="ltr">v{p.version}</span></footer>
    </article>)}{!items.length && <p className="muted">موردی پیدا نشد.</p>}</div>
  </main><SiteFooter /></>
}
