import '@/app/store-marketing.css'
import '@/app/store-admin.css'
import '@/app/server-panel.css'
import '@/app/dashboard-shell.css'
import { notFound } from 'next/navigation'
import { moduleGuard } from '@/extensions/server/modules'
import { AdvertisePage } from '@/components/promo/AdvertiserPortal'
import WebPageMarkup from '@/components/site/WebPageMarkup'
import { pageMeta } from '@/modules/site/server/seo'

export const dynamic = 'force-dynamic'
const path = '/advertise'
const title = 'تبلیغات در سایت'
const description = 'بستهٔ تبلیغاتی بخرید و بنر خود را در جایگاه‌های سایت نمایش دهید.'

export function generateMetadata() {
  return pageMeta({ title, description, path, locale: 'fa' })
}

export default async function Advertise() {
  if (await moduleGuard('ads')) notFound()
  return <><WebPageMarkup path={path} name={title} description={description} /><AdvertisePage /></>
}
