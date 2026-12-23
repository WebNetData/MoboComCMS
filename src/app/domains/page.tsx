import type { Metadata } from 'next'
import { requireModule } from '@/extensions/server/modules'
import { withSectionSeo } from '@/modules/site/server/section-seo'
import { cloudCanonicalUrl } from '@/modules/site/server/cloud-urls'
import CloudPublicMarkup from '@/components/hosting/CloudPublicMarkup'
import DomainLanding from '@/components/hosting/DomainLanding'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  return withSectionSeo('hosting', { title: 'ثبت و انتقال دامنه', description: 'ثبت دامنه‌های .ir و بین‌المللی، جست‌وجوی هم‌زمان روی همهٔ پسوندها، انتقال دامنه و تمدید خودکار از کیف پول.', alternates: { canonical: await cloudCanonicalUrl('/domains') } })
}

export default async function Page() {
  await requireModule('hosting')
  return <><CloudPublicMarkup path="/domains" name="ثبت و انتقال دامنه" /><DomainLanding /></>
}
