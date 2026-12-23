import type { Metadata } from 'next'
import PaymentResultPage from '@/modules/billing/server/pages/payment/result/page'
type Props = { searchParams: Promise<{ invoice?: string; order?: string; failed?: string; reason?: string; locale?: string | string[] }> }
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return { title: (await searchParams).locale === 'en' ? 'Payment result' : 'نتیجهٔ پرداخت', robots: { index: false, follow: false } }
}
export const dynamic = 'force-dynamic'
export default function PaymentResultRoute({ searchParams }: Props) { return <PaymentResultPage searchParams={searchParams} /> }
