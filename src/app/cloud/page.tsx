import { sectionDisplayName } from '@/modules/site/server/section-names'
import type { Metadata } from 'next'
import { requireModule } from '@/extensions/server/modules'
import { withSectionSeo } from '@/modules/site/server/section-seo'
import { cloudCanonicalUrl } from '@/modules/site/server/cloud-urls'
import CloudPublicMarkup from '@/components/hosting/CloudPublicMarkup'
import CloudLanding from '@/components/hosting/CloudLanding'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const name = await sectionDisplayName('hosting', true, { fa: 'موبوکام کلاد', en: 'MoboCom Cloud' })
  return withSectionSeo('hosting', { title: `${name} — هاست، سرور، ابر و دامنه`, description: 'هاست و میزبانی وب، سرور مجازی و اختصاصی، سرور ابری با پرداخت ساعتی و ثبت دامنه؛ با یک حساب، یک کیف پول و یک داشبورد.', alternates: { canonical: await cloudCanonicalUrl('/cloud') } })
}

export default async function Page() {
  await requireModule('hosting')
  const name = await sectionDisplayName('hosting', true, { fa: 'موبوکام کلاد', en: 'MoboCom Cloud' })
  return <><CloudPublicMarkup path="/cloud" name={name} /><CloudLanding /></>
}
