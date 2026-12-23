import type { Metadata } from 'next'
import { requireModule } from '@/extensions/server/modules'
import { withSectionSeo } from '@/modules/site/server/section-seo'
import { cloudCanonicalUrl } from '@/modules/site/server/cloud-urls'
import CloudPublicMarkup from '@/components/hosting/CloudPublicMarkup'
import HostingLanding from '@/components/hosting/HostingLanding'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  return withSectionSeo('hosting', { title: 'سرور مجازی، ابری و اختصاصی', description: 'سرور مجازی و اختصاصی و سرور ابری با پرداخت ساعتی؛ روشن و خاموش، ری‌استارت، نصب دوباره و کنسول از پنل خودتان.', alternates: { canonical: await cloudCanonicalUrl('/servers') } })
}

export default async function Page({ searchParams }: { searchParams: Promise<{ plan?: string | string[] }> }) {
  await requireModule('hosting')
  const { plan } = await searchParams
  return <><CloudPublicMarkup path="/servers" name="سرور مجازی، ابری و اختصاصی" /><HostingLanding group="servers" plan={typeof plan === 'string' ? plan : undefined} /></>
}
