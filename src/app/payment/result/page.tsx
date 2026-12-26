import type { Metadata } from 'next'
import PaymentResultPage from '@/modules/billing/server/pages/payment/result/page'
type Props = { searchParams: Promise<{ invoice?: string; order?: string; failed?: string; reason?: string; locale?: string | string[] }> }
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const locale = await activePaymentResultLocale((await searchParams).locale)
  return { title: paymentResultCopy(locale ?? 'fa').metaTitle, robots: { index: false, follow: false } }
}
export const dynamic = 'force-dynamic'
export default function PaymentResultRoute({ searchParams }: Props) { return <PaymentResultPage searchParams={searchParams} /> }
import { paymentResultCopy } from '@/modules/billing/domain/payment-result-copy'
import { activePaymentResultLocale } from '@/modules/billing/server/payment-result-languages'
