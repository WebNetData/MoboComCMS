import { notFound } from 'next/navigation'
import MerchantEntry from '@/components/pay/merchant-entry'
const views = ['payments','settlements','terminals','reports','api','operations','webhooks','support']
export default async function Page({ params, searchParams }: { params: Promise<{ view: string }>; searchParams: Promise<{ payment?: string | string[] }> }) {
  const { view } = await params
  if (!views.includes(view)) notFound()
  const { payment } = await searchParams
  const query = view === 'payments' && typeof payment === 'string' && /^[A-Za-z0-9_-]{32}$/.test(payment) ? payment : undefined
  return <MerchantEntry view={view} initialPayment={query} />
}
