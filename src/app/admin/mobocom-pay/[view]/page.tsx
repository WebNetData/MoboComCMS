import { notFound, redirect } from 'next/navigation'
import { requireModule } from '@/extensions/server/modules'
import Admin from '@/components/pay/Admin'

const views = ['merchants', 'settlements', 'payments', 'bank-events', 'settings', 'receipts', 'operations', 'reconciliation', 'webhooks']

export default async function Page({ params, searchParams }: { params: Promise<{ view: string }>; searchParams: Promise<{ payment?: string | string[] }> }) {
  await requireModule('mobocom-pay')
  const { view } = await params
  if (view === 'reports') redirect('/admin/mobocom-pay?view=reports')
  if (!views.includes(view)) notFound()
  const payment = view === 'payments' ? (await searchParams).payment : undefined
  const initialPayment = typeof payment === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(payment) ? payment : undefined
  return <Admin key={view + (initialPayment ?? '')} initialView={view} initialPayment={initialPayment} />
}
