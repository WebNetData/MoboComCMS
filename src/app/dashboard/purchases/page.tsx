import { isModuleEnabled } from '@/extensions/server/modules'
import { getServerLocale } from '@/i18n/server'
import VirtualPurchases from '@/components/store/VirtualPurchases'
import MyPurchases from '@/components/paywall/MyPurchases'
import ReceivedDigitalGifts from '@/components/store/ReceivedDigitalGifts'

export default async function PurchasesPage() {
  const [storeOn, paywallOn, locale] = await Promise.all([isModuleEnabled('store'), isModuleEnabled('paywall'), getServerLocale()])
  return <>{storeOn && <><ReceivedDigitalGifts /><VirtualPurchases locale={locale === 'fa' ? 'fa' : 'en'} /></>}{paywallOn && <MyPurchases />}</>
}
