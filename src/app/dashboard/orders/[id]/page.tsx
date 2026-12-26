import '../../../account-orders.css'
import type { Metadata } from 'next'
import { MyOrderView } from '@/modules/store/server/pages/my-orders'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'جزئیات سفارش', robots: { index: false } }
export default async function MyOrderPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ locale?: string | string[] }>
}) {
  const [{ id }, { locale }] = await Promise.all([params, searchParams])
  return <MyOrderView id={id} localeParam={locale} />
}
