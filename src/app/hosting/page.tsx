import '@/app/dashboard-tidy.css'
import '@/app/store-admin.css'
import '@/app/server-panel.css'
import type { Metadata } from 'next'
import { requireModule } from '@/extensions/server/modules'
import { withSectionSeo } from '@/modules/site/server/section-seo'
import { cloudCanonicalUrl } from '@/modules/site/server/cloud-urls'
import CloudPublicMarkup from '@/components/hosting/CloudPublicMarkup'
import HostingLanding from '@/components/hosting/HostingLanding'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  return withSectionSeo('hosting', { title: 'هاست و میزبانی وب', description: 'هاست اشتراکی، نمایندگی و هاست ابری با کنترل‌پنل حرفه‌ای، پرداخت ماهانه تا سالانه یا ساعتی و مدیریت کامل از داشبورد.', alternates: { canonical: await cloudCanonicalUrl('/hosting') } })
}

export default async function Page({ searchParams }: { searchParams: Promise<{ plan?: string | string[] }> }) {
  await requireModule('hosting')
  const { plan } = await searchParams
  return <><CloudPublicMarkup path="/hosting" name="هاست و میزبانی وب" /><HostingLanding group="hosting" plan={typeof plan === 'string' ? plan : undefined} /></>
}
