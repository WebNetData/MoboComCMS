import CatalogEditor from '@/components/admin/CatalogEditor'
import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
import { siteEditions } from '@/modules/content/server/translations/editions'
import TranslationBatch from '@/components/admin/TranslationBatch'
import EditionCoverage from '@/components/admin/EditionCoverage'
import ModuleEditionCoverage, { type ModuleCoverageGroup } from '@/components/admin/ModuleEditionCoverage'
import { ITEM_LABEL, ITEM_MODULE } from '@/modules/content/domain/items'
import { publicItemTypes } from '@/modules/content/server/registry'
import { formsAvailable } from '@/modules/forms/server/availability'
import { MEGA_SECTIONS } from '@/modules/navigation/domain/megamenu'
import type { CoverageScope } from '@/components/admin/edition-coverage-reader'
import { dictionaryCoverage, guestCartDictionaryCoverage, inboxInterfaceDictionaryCoverage, paymentResultDictionaryCoverage, productBuyboxDictionaryCoverage, sharedCartDictionaryCoverage } from '@/i18n/dictionary-coverage'
import { checkoutDictionaryCoverage } from '@/modules/checkout/server/checkout-copy'

async function coverageGroups(locale: TranslationLocale, forms: boolean, codes: TranslationLocale[]): Promise<ModuleCoverageGroup[]> {
  const modules = new Map<string, Extract<ModuleCoverageGroup, { scopes: CoverageScope[] }>>()
  modules.set('pages', { id: 'pages', label: 'برگه‌های سایت', scopes: [{ kind: 'pages', locale, query: '' }] })
  for (const type of await publicItemTypes()) {
    const id = ITEM_MODULE[type]
    const group = modules.get(id) ?? { id, label: id === 'music' ? 'موسیقی' : id === 'store' ? 'فروشگاه' : ITEM_LABEL[type].many, scopes: [] }
    group.scopes.push(type === 'post' ? { kind: 'posts', locale, query: '' } : { type })
    modules.set(id, group)
  }
  if (forms) modules.set('forms', { id: 'forms', label: 'فرم‌های عمومی', scopes: [{ kind: 'forms' }] })
  modules.set('navigation', { id: 'navigation', label: 'متن‌های ذخیره‌شدهٔ منوی اصلی', unit: 'text', scopes: [{ kind: 'menu', scope: 'navigation' }] })
  modules.set('footer', { id: 'footer', label: 'متن‌های ذخیره‌شدهٔ فوتر', unit: 'text', scopes: [
    { kind: 'menu', scope: 'footer' }, { kind: 'menu', scope: 'footerExplore' }, { kind: 'menu', scope: 'footerAccount' },
  ] })
  modules.set('megamenu', { id: 'megamenu', label: 'متن‌های ذخیره‌شدهٔ مگامنو', unit: 'text', scopes: MEGA_SECTIONS.flatMap<CoverageScope>(section => [
    { kind: 'menu', scope: `section:${section}` }, { kind: 'menu', scope: `categories:${section}` },
  ]) })
  return [...modules.values(), {
    id: 'interface-dictionary', label: 'متن‌های ثبت‌شدهٔ رابط کاربری', unit: 'text',
    snapshot: dictionaryCoverage(codes),
    detail: 'مبنای شمارش، متن‌هایی است که در فرهنگ رابط فارسی کلید دارند.',
  }, ...(modules.has('store') ? [{
    id: 'guest-cart-copy', label: 'متن‌های رابط سبد فروشگاه', unit: 'text' as const,
    snapshot: guestCartDictionaryCoverage(codes),
    detail: 'متن‌های سبد عمومی و کنترل اشتراک‌گذاری، به تفکیک زبان.',
  }, {
    id: 'shared-cart-copy', label: 'متن‌های صفحهٔ دریافت سبد مشترک', unit: 'text' as const,
    snapshot: sharedCartDictionaryCoverage(codes),
  }, {
    id: 'payment-result-copy', label: 'متن‌های نتیجهٔ عمومی پرداخت', unit: 'text' as const,
    snapshot: paymentResultDictionaryCoverage(codes),
  }, {
    id: 'checkout-copy', label: 'متن‌های ثابت رابط تسویه', unit: 'text' as const,
    snapshot: await checkoutDictionaryCoverage(codes),
  }, {
    id: 'product-buybox-copy', label: 'کنترل‌های اصلی خرید کالا', unit: 'text' as const,
    snapshot: productBuyboxDictionaryCoverage(codes),
  }] : []), {
    id: 'inbox-interface-copy', label: 'متن‌های رابط صندوق اعلان', unit: 'text',
    snapshot: inboxInterfaceDictionaryCoverage(codes),
  }, {
    id: 'notifications', label: 'اعلان‌های صندوق کاربری', unit: 'notice',
    scopes: [{ kind: 'notifications' }],
    detail: 'اعلان‌های منقضی‌نشده بر اساس ماژول. نسخه‌های مستقل متن سیستمی صندوق شمرده می‌شوند. نام‌ها و متن اصلی کاربران در پیام‌های قالب‌دار حفظ می‌شوند.',
  }]
}

export default async function AdminTranslations({ searchParams }: { searchParams: Promise<{ kind?: string; locale?: string; view?: string }> }) {
  const [{ kind, locale, view }, { codes }, forms] = await Promise.all([searchParams, siteEditions(), formsAvailable()])
  const language = isTranslationLocale(locale) ? locale : codes[0] ?? 'en'
  const reportLocale = codes.includes(language) ? language : codes[0]
  const groups = reportLocale ? await coverageGroups(reportLocale, forms, codes) : []
  return <>
    {reportLocale && <ModuleEditionCoverage key={codes.join(',')} groups={groups} codes={codes} initialLocale={reportLocale} />}
    <CatalogEditor enabled={codes} initialLocale={language}/>
    <TranslationBatch key={[kind, language, view].join('/')} enabled={codes} initialPublished={view === 'published'} initialLocale={language} initialReview={view === 'review'} initialKind={kind === 'posts' ? 'posts' : 'pages'} />
    {forms && !!codes.length && <EditionCoverage scope={{ kind: 'forms' }} />}
  </>
}
