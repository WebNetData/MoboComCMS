import type { Metadata } from 'next'
import ServiceDestinations from '@/components/store/ServiceDestinations'
import { serviceOrderingAccess } from '@/modules/account/server/service-ordering'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'مقصدهای ذخیره‌شده', robots: { index: false } }

export default async function ServiceDestinationsPage() {
  const access = await serviceOrderingAccess()
  if (!access.store) return <section dir="rtl"><h1>مقصدهای ذخیره‌شده</h1><p>دسترسی به فروشگاه در حال حاضر بسته است</p></section>
  return <ServiceDestinations />
}
