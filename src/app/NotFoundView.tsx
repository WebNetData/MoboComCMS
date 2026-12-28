import type { BuilderPreview } from '@/modules/site/server/builder-preview'
import Link from '@/components/AppLink'
import SiteHeader from '@/components/SiteHeader'
import SiteFooter from '@/components/SiteFooter'
import { getServerLocale, getServerTheme } from '@/i18n/server'
import Icon from '@/components/site/Icon'
import SiteFeedback from '@/components/site/feedback/SiteFeedback'
import ThemeFrame from '@/components/content/builder/ThemeFrame'
import { isModuleEnabled } from '@/extensions/server/modules'

export default async function NotFoundView({ preview }: { preview?: BuilderPreview }) {
  const fa = (await getServerLocale()) === 'fa'
  const [searchOn, storeOn] = await Promise.all([isModuleEnabled('search'), isModuleEnabled('store')])
  return <>{!preview && <span hidden data-mobocom-missing-page="" />}<SiteHeader theme={await getServerTheme()}/><ThemeFrame preview={preview} type="not-found" locale={fa ? 'fa' : 'en'} context={{ route: 'not-found' }} values={{ title: fa ? 'صفحه پیدا نشد' : 'Page not found' }}><SiteFeedback
    label={fa ? '۴۰۴ · صفحه پیدا نشد' : '404 · Page not found'} icon="globe"
    title={fa ? 'این مسیر به جایی نمی‌رسد.' : 'This route leads off the map.'}
    description={fa ? 'ممکن است آدرس تغییر کرده باشد یا این صفحه دیگر منتشر نباشد. از خانه ادامه دهید یا محتوای موردنظر را جست‌وجو کنید.' : 'This page may have moved or is no longer published. Continue from home or search for what you need.'}
    search={searchOn ? <form action="/search" role="search" aria-label={fa ? 'پیدا کردن صفحه' : 'Find a page'}><label>{fa ? 'مسیر تازه‌ای پیدا کنید' : 'Find another way'}<input type="search" name="q" dir="auto" maxLength={100} placeholder={fa ? 'نام مطلب، محصول، فیلم یا هنرمند…' : 'Article, product, film or artist…'} /></label><button type="submit" className="btn btn-primary">{fa ? 'جست‌وجو' : 'Search'}</button></form> : undefined}
  ><Link className="btn btn-primary" href="/"><Icon name="home" size={18}/>{fa ? 'بازگشت به خانه' : 'Back to home'}</Link>{searchOn && <Link className="btn btn-ghost" href="/search"><Icon name="search" size={18}/>{fa ? 'کشف در موبوکام' : 'Explore MoboCom'}</Link>}{storeOn && <Link className="btn btn-ghost" href="/products">{fa ? 'بازگشت به فروشگاه' : 'Visit the store'}</Link>}<Link className="btn btn-ghost" href="/dashboard/orders">{fa ? 'پیگیری سفارش‌ها' : 'Track orders'}</Link></SiteFeedback></ThemeFrame><SiteFooter/></>
}
