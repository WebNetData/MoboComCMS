import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import { getSoftwareRelease, softwareReleaseIndexable } from '@/modules/media/server/queries'
import { softwarePortalChrome } from '@/modules/media/server/software-portal'
import { getViewer } from '@/modules/membership/server/membership'
import { paywallView } from '@/modules/paywall/server/paywall'
import LinkBox from '@/components/media/LinkBox'
import { VipGate } from '@/components/media/MediaCards'
import BuyContent from '@/components/paywall/BuyContent'
import { toPublicPath } from '@/platform/routing/aliases'
import JsonLd from '@/components/site/JsonLd'
import { siteBase } from '@/modules/site/server/seo'
import { ReleaseView } from './ReleaseView'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ slug: string; id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, id } = await params
  const release = await getSoftwareRelease(slug, Number(id))
  if (!release) return { robots: { index: false } }
  const title = `دانلود ${release.software.title} نسخهٔ ${release.version}`
  if (!softwareReleaseIndexable(release.software)) return { title, robots: { index: false, follow: false } }
  return { title, description: release.software.summary.slice(0, 180) || undefined,
    alternates: { canonical: toPublicPath(`/software/${release.software.slug}/releases/${release.id}`) } }
}

export default async function SoftwareReleasePage({ params }: Props) {
  await requireModule('software')
  const { slug, id } = await params
  const [release, chrome, viewer] = await Promise.all([getSoftwareRelease(slug, Number(id)), softwarePortalChrome(), getViewer()])
  if (!release) notFound()
  const paywall = await paywallView(viewer, [{ ownerType: 'software', ownerId: release.software.id }])
  const locked = paywall ? !paywall.open : release.software.access === 'MEMBERS' && !viewer.opens
  const schema = softwareReleaseIndexable(release.software) ? {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication',
    name: release.software.title, softwareVersion: release.version,
    datePublished: release.releasedAt.toISOString(), inLanguage: 'fa',
    url: new URL(toPublicPath(`/software/${release.software.slug}/releases/${release.id}`), await siteBase()).href,
  } : null
  return <ReleaseView release={release} chrome={chrome} structuredData={schema && <JsonLd data={schema} />}>
    {paywall && locked && <BuyContent view={paywall} loggedIn={!!viewer.userId} next={`/software/${slug}/releases/${release.id}#download`} noun="نرم‌افزار" />}
    {!paywall && locked && <VipGate fa loggedIn={!!viewer.userId} next={`/software/${slug}/releases/${release.id}`} title="دانلود این نرم‌افزار مخصوص اعضای VIP است" />}
    <LinkBox links={release.links} fa member={viewer.opens} loggedIn={!!viewer.userId} parentLocked={release.software.access === 'MEMBERS'} paywall={paywall} />
  </ReleaseView>
}
