import type { Metadata } from 'next'
import { getViewer } from '@/modules/membership/server/membership'
import { requireModule } from '@/extensions/server/modules'
import { BusinessActivityView } from './BusinessActivityView'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'فعالیت‌های تجربهٔ خرید من | موبوکام', robots: { index: false, follow: false } }
export default async function BusinessActivityPage() {
  await requireModule('businesses')
  const { userId } = await getViewer()
  return <BusinessActivityView userId={userId} />
}
