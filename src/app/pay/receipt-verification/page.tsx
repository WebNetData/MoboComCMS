import ReceiptVerification from '@/components/pay/checkout/receipt-verification'
import { requireModule } from '@/extensions/server/modules'

export const metadata = { title: 'استعلام رسید موبوکام پی', robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  await requireModule('mobocom-pay')
  const { code } = await searchParams
  return <ReceiptVerification code={typeof code === 'string' ? code.slice(0, 64) : ''} />
}
