import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'
import NewsletterForm from '@/components/newsletter/NewsletterForm'
import { getServerTheme } from '@/i18n/server'
import WebPageMarkup from '@/components/site/WebPageMarkup'
import { pageMeta } from '@/modules/site/server/seo'

const path = '/newsletter'
const title = 'خبرنامه'

export function generateMetadata() {
  return pageMeta({ title, path, locale: 'fa' })
}

export default async function NewsletterPage() {
  const theme = await getServerTheme()
  return <>
    <WebPageMarkup path={path} name={title} />
    <SiteHeader theme={theme} />
    <main className="container nl-page" dir="rtl"><NewsletterForm /></main>
    <SiteFooter />
  </>
}
