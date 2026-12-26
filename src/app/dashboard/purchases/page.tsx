import { isModuleEnabled } from '@/extensions/server/modules'
import { getServerLocale } from '@/i18n/server'
import VirtualPurchases from '@/components/store/VirtualPurchases'
import MyPurchases from '@/components/paywall/MyPurchases'
import ReceivedDigitalGifts from '@/components/store/ReceivedDigitalGifts'
import { activePaymentResultLocale, paymentResultLanguages } from '@/modules/billing/server/payment-result-languages'
import { checkoutCopy } from '@/modules/checkout/server/checkout-copy'

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ locale?: string | string[] }> }) {
  const [storeOn, paywallOn, siteLocale, params] = await Promise.all([
    isModuleEnabled('store'), isModuleEnabled('paywall'), getServerLocale(), searchParams,
  ])
  const locale = await activePaymentResultLocale(params.locale) ?? siteLocale
  const [languages, termsCopy] = storeOn ? await Promise.all([paymentResultLanguages(), checkoutCopy(locale)]) : [[], undefined] as const
  return <>
    {storeOn && <><ReceivedDigitalGifts locale={locale} /><VirtualPurchases locale={locale} languages={[...languages]} termsCopy={termsCopy} /></>}
    {paywallOn && <MyPurchases />}
  </>
}
