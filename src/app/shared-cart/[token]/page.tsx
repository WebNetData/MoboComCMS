import '@/app/shipping.css'
import '@/app/store-pro.css'
import '@/app/store-cards.css'
import type { Metadata } from 'next'
import { requireModule } from '@/extensions/server/modules'
import SharedCart from '@/components/store/SharedCart'
import QueryLanguageMenu from '@/components/site/QueryLanguageMenu'
import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'
import { getServerTheme } from '@/i18n/server'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import { resolvePublicCartLanguage } from '@/modules/store/server/cart-language'
import { sharedCartPageCopy } from '@/modules/store/domain/shared-cart-page-copy'
import { siteEditions } from '@/modules/content/server/translations/editions'

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ locale?: string | string[] }> }

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { language } = await resolvePublicCartLanguage((await searchParams).locale)
  return { title: sharedCartPageCopy(language).title, robots: { index: false, follow: false }, referrer: 'no-referrer' }
}
export const dynamic = 'force-dynamic'
export default async function SharedCartPage({ params, searchParams }: Props) {
  await requireModule('store')
  const [{ token }, theme, { language, copy }, { codes }] = await Promise.all([
    params, getServerTheme(), searchParams.then(({ locale }) => resolvePublicCartLanguage(locale)), siteEditions(),
  ])
  return <><SiteHeader theme={theme} />
    <main lang={languageTag(language)} dir={directionOfLanguage(language)}>
      <div className="container"><QueryLanguageMenu current={language} languages={codes} /></div>
      <SharedCart key={language} token={token} language={language} copy={sharedCartPageCopy(language)}
        quantityLabel={copy?.quantityFor ?? 'تعداد'} />
    </main>
    <SiteFooter />
  </>
}
