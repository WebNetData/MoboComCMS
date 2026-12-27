import CatalogEditor from '@/components/admin/CatalogEditor'
import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
import { siteEditions } from '@/modules/content/server/translations/editions'
import TranslationBatch from '@/components/admin/TranslationBatch'
import EditionCoverage from '@/components/admin/EditionCoverage'
import ModuleEditionCoverage, { type ModuleCoverageGroup } from '@/components/admin/ModuleEditionCoverage'
import { ITEM_LABEL, ITEM_MODULE } from '@/modules/content/domain/items'
import { publicItemTypes } from '@/modules/content/server/registry'
import { formsAvailable } from '@/modules/forms/server/availability'
import { MEGA_SECTIONS, SECTION_LABEL } from '@/modules/navigation/domain/megamenu'
import { editionCopy } from '@/i18n/edition-copy'
import { extensionAdminMenuCoverage, extensionCardCoverage, extensionDictionaryCoverage } from '@/i18n/extension-card-coverage'
import type { CoverageScope } from '@/components/admin/edition-coverage-reader'
import { customerOrderDictionaryCoverage, dictionaryCoverage, digitalGiftScheduleDictionaryCoverage, guestCartDictionaryCoverage, inboxInterfaceDictionaryCoverage, orderLineDeliveryDictionaryCoverage, paymentResultDictionaryCoverage, productBuyboxDictionaryCoverage, productDownloadDictionaryCoverage, receivedDigitalGiftDictionaryCoverage, sharedCartDictionaryCoverage, virtualPurchasesDictionaryCoverage } from '@/i18n/dictionary-coverage'
import { checkoutDictionaryCoverage } from '@/modules/checkout/server/checkout-copy'
import { extensionCatalog } from '@/extensions/generated/catalog'
import { getPublicExtensionRuntime } from '@/extensions/server/state'
import { getPublicSiteConfig, getStrictSiteConfig } from '@/modules/site/config/store'
import { footerCopyCoverage } from '@/modules/site/config/footer-copy'
import { vipFaqCoverage } from '@/modules/membership/domain/landing-faq'
import { returnPanelOwnedCoverage } from '@/modules/store/domain/return-panel-copy'
import { reorderCopyCoverage } from '@/modules/store/domain/reorder-copy'
import { consolidationCopyCoverage } from '@/modules/shipping/domain/consolidation-copy'
import { deliveryChangeCopyCoverage } from '@/modules/store/domain/delivery-change-copy'
import { physicalGiftCoverage } from '@/modules/store/domain/physical-gift-copy'
import { inputAmendmentCoverage } from '@/modules/store/domain/input-amendment-copy'
import { authoredSectionNameCoverage } from '@/modules/site/domain/section-names'
import { storedSectionNames } from '@/modules/site/server/section-names'
import { reviewDimensionCoverage } from '@/modules/reviews/domain/dimensions'
import { searchDialogCoverage } from '@/modules/search/domain/dialog-copy'
import { expertServiceCoverage } from '@/modules/store/domain/expert-service-copy'

const interfaceOwners: Record<string, string> = {
  'interface-dictionary': 'core', 'edition-landing-copy': 'publication-languages', 'form-validation': 'forms',
  'guest-cart-copy': 'store', 'shared-cart-copy': 'store', 'payment-result-copy': 'store', 'checkout-copy': 'store',
  'product-buybox-copy': 'store', 'product-download-copy': 'store', 'customer-order-copy': 'store',
  'order-line-delivery-copy': 'store', 'digital-gift-schedule-copy': 'store', 'virtual-purchases-copy': 'store',
  'received-digital-gift-copy': 'store', 'return-panel-copy': 'store', 'reorder-copy': 'store',
  'consolidation-copy': 'store', 'delivery-change-copy': 'store', 'physical-gift-copy': 'store',
  'order-input-amendment-copy': 'store', 'inbox-interface-copy': 'core', 'review-dimension-copy': 'reviews',
  'search-dialog-copy': 'search', 'membership-landing-faq': 'membership',
}

const publicOwners: Record<string, string> = {
  pages: 'core', navigation: 'core', footer: 'core', 'footer-copy': 'core', announcement: 'announcement',
}

type Runtime = Awaited<ReturnType<typeof getPublicExtensionRuntime>>

async function coverageGroups(locale: TranslationLocale, forms: boolean, codes: TranslationLocale[], enabled: Runtime): Promise<ModuleCoverageGroup[]> {
  const modules = new Map<string, Extract<ModuleCoverageGroup, { scopes: CoverageScope[] }>>()
  const [publicTypes, storedSite] = await Promise.all([
    publicItemTypes(),
    getStrictSiteConfig().catch(() => null),
  ])
  modules.set('pages', { id: 'pages', label: 'برگه‌های سایت', scopes: [{ kind: 'pages', locale, query: '' }] })
  for (const type of publicTypes) {
    const id = ITEM_MODULE[type]
    const group = modules.get(id) ?? { id, label: id === 'music' ? 'موسیقی' : id === 'store' ? 'فروشگاه' : ITEM_LABEL[type].many, scopes: [] }
    group.scopes.push(type === 'post' ? { kind: 'posts', locale, query: '' } : { type })
    modules.set(id, group)
  }
  if (forms) {
    modules.set('forms', { id: 'forms', label: 'فرم‌های عمومی', scopes: [{ kind: 'forms' }] })
    modules.set('form-validation', {
      id: 'form-validation', label: 'پیام‌های اعتبارسنجی فرم‌های عمومی', unit: 'text',
      scopes: [{ kind: 'form-validation' }],
    })
  }
  modules.set('navigation', { id: 'navigation', label: 'متن‌های ذخیره‌شدهٔ منوی اصلی', unit: 'text', scopes: [{ kind: 'menu', scope: 'navigation' }] })
  modules.set('footer', { id: 'footer', label: 'متن‌های ذخیره‌شدهٔ فوتر', unit: 'text', scopes: [
    { kind: 'menu', scope: 'footer' }, { kind: 'menu', scope: 'footerExplore' }, { kind: 'menu', scope: 'footerAccount' },
  ] })
  for (const section of MEGA_SECTIONS) {
    const id = `megamenu:${section}`
    const scopes: CoverageScope[] = [{ kind: 'menu', scope: `section:${section}` }, { kind: 'menu', scope: `categories:${section}` }]
    modules.set(id, { id, label: `مگامنوی «${SECTION_LABEL[section]}»`, unit: 'text', scopes })
  }
  for (const group of modules.values()) {
    const types = publicTypes.filter(type => ITEM_MODULE[type] === group.id)
    if (types.length > 1) group.detail = types.map(type => ITEM_LABEL[type].many).join('، ')
  }
  const footer = { id: 'footer-copy', label: 'متن‌های اختصاصی پایین صفحه', unit: 'text' as const }
  const footerGroup: ModuleCoverageGroup = storedSite
    ? { ...footer, snapshot: footerCopyCoverage(storedSite.copy, codes), detail: 'متن‌های ثبت‌شده در جایگاه‌های ویرایشگر پایین صفحه، بدون عبارت‌های پیش‌فرض.' }
    : { ...footer, unmeasured: true, detail: 'تنظیمات ذخیره‌شدهٔ سایت در دسترس نیست.' }
  const groups: ModuleCoverageGroup[] = [...modules.values(), footerGroup, ...await additionalModuleGroups(new Set(modules.keys()), codes, enabled), {
    id: 'interface-dictionary', label: 'متن‌های ثبت‌شدهٔ رابط کاربری', unit: 'text',
    snapshot: dictionaryCoverage(codes),
    detail: 'مبنای شمارش، متن‌هایی است که در فرهنگ رابط فارسی کلید دارند.',
  }, {
    id: 'edition-landing-copy', label: 'متن‌های صفحهٔ آغاز نسخه‌های زبانی', unit: 'text',
    snapshot: { total: editionCopy.en.length, live: Object.fromEntries(codes.map(code => [code, editionCopy[code].filter(text => text.trim()).length])) },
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
  }, {
    id: 'product-download-copy', label: 'رابط دریافت فایل کالا', unit: 'text' as const,
    snapshot: productDownloadDictionaryCoverage(codes),
  }, {
    id: 'customer-order-copy', label: 'جزئیات اصلی سفارش', unit: 'text' as const,
    snapshot: customerOrderDictionaryCoverage(codes),
  }, {
    id: 'order-line-delivery-copy', label: 'رابط تحویل کالاهای دیجیتال سفارش', unit: 'text' as const,
    snapshot: orderLineDeliveryDictionaryCoverage(codes),
  }, {
    id: 'digital-gift-schedule-copy', label: 'رابط زمان‌بندی هدیهٔ دیجیتال', unit: 'text' as const,
    snapshot: digitalGiftScheduleDictionaryCoverage(codes),
  }, {
    id: 'virtual-purchases-copy', label: 'رابط خریدهای مجازی', unit: 'text' as const,
    snapshot: virtualPurchasesDictionaryCoverage(codes),
  }, {
    id: 'received-digital-gift-copy', label: 'رابط دریافت هدیهٔ دیجیتال', unit: 'text' as const,
    snapshot: receivedDigitalGiftDictionaryCoverage(codes),
  }, {
    id: 'return-panel-copy', label: 'رابط لغو و مرجوعی سفارش', unit: 'text' as const,
    snapshot: returnPanelOwnedCoverage(codes),
    detail: 'عبارت‌های این فرم، پیام‌ها و دلایل. متن جایگزین انگلیسی در شمار ترجمهٔ همان زبان نمی‌آید.',
  }, {
    id: 'reorder-copy', label: 'رابط سفارش دوباره', unit: 'text' as const,
    snapshot: reorderCopyCoverage(codes),
  }, {
    id: 'consolidation-copy', label: 'رابط ارسال مشترک سفارش‌ها', unit: 'text' as const,
    snapshot: consolidationCopyCoverage(codes),
  }, {
    id: 'delivery-change-copy', label: 'رابط تغییر نشانی و زمان ارسال', unit: 'text' as const,
    snapshot: deliveryChangeCopyCoverage(codes),
  }, {
    id: 'physical-gift-copy', label: 'بخش هدیه و رسید سفارش', unit: 'text' as const,
    snapshot: physicalGiftCoverage(codes),
  }, {
    id: 'expert-service-copy', label: 'گفت‌وگو، توقف و بررسی سفارش', unit: 'text' as const,
    owner: 'store', surface: 'interface' as const, snapshot: expertServiceCoverage(codes),
  }, {
    id: 'order-input-amendment-copy', label: 'رابط اصلاح مشخصات سفارش', unit: 'text' as const,
    snapshot: inputAmendmentCoverage(codes),
  }] : []), {
    id: 'inbox-interface-copy', label: 'متن‌های رابط صندوق اعلان', unit: 'text',
    snapshot: inboxInterfaceDictionaryCoverage(codes),
  }, {
    id: 'notifications', label: 'اعلان‌های صندوق کاربری', unit: 'notice',
    scopes: [{ kind: 'notifications' }],
    detail: 'اعلان‌های منقضی‌نشده بر اساس ماژول. نسخه‌های مستقل متن سیستمی صندوق شمرده می‌شوند. نام‌ها و متن اصلی کاربران در پیام‌های قالب‌دار حفظ می‌شوند.',
  }]
  return groups.map(group => {
    if (group.owner || group.unmeasured) return group
    const owner = interfaceOwners[group.id]
    if (owner) return { ...group, owner, surface: 'interface' }
    if (group.id.startsWith('megamenu:')) return { ...group, owner: 'mega-menu', surface: 'public' }
    if (publicOwners[group.id] || modules.has(group.id)) return { ...group, owner: publicOwners[group.id] || group.id, surface: 'public' }
    return group
  })
}

async function additionalModuleGroups(covered: Set<string>, codes: readonly TranslationLocale[], enabled: Runtime): Promise<ModuleCoverageGroup[]> {
  const names = await storedSectionNames().catch(() => null)
  const announcement = enabled.announcement?.enabled ? (await getPublicSiteConfig()).announcement : undefined
  const groups = extensionCatalog.flatMap<ModuleCoverageGroup>(module => {
    if (!enabled[module.id]?.enabled || covered.has(module.id) || module.id === 'mega-menu') return []
    if (module.id === 'announcement' && announcement) {
      const hasText = (value: unknown) => typeof value === 'string' && value.trim() !== ''
      const texts = announcement.enabled ? [announcement.text, announcement.link.label].filter(value => hasText(value.fa)) : []
      return [{
        id: module.id, label: module.name, unit: 'text',
        snapshot: { total: texts.length, live: Object.fromEntries(codes.map(code => [code, texts.filter(value => hasText(value[code])).length])) },
        detail: 'متن و برچسب پیوند نوار فعال، بر اساس متن ثبت‌شده برای همان زبان.',
      }]
    }
    return []
  })
  for (const manifest of extensionCatalog) {
    if (!enabled[manifest.id]?.enabled) continue
    groups.push({
      id: `extension-card:${manifest.id}`, label: `کارت مدیریت «${manifest.name}»`, unit: 'text',
      owner: manifest.id, surface: 'admin',
      snapshot: extensionCardCoverage(manifest, codes),
      detail: 'نام، توضیح و برچسب‌های ثبت‌شدهٔ کارت افزونه. پوشش کل قابلیت‌های افزونه جداگانه سنجیده می‌شود.',
    })
    const menu = extensionAdminMenuCoverage(manifest, codes)
    if (menu) groups.push({
      id: `extension-admin-menu:${manifest.id}`, label: `منوی مدیریت «${manifest.name}»`, unit: 'text',
      owner: manifest.id, surface: 'admin', snapshot: menu,
      detail: 'عنوان بخش و برچسب‌های ثبت‌شدهٔ پیوندهای منوی مدیریت.',
    })
  }
  const localeScopes = { public: 'نمای عمومی', admin: 'مدیریت', interface: 'رابط کاربران' }
  for (const owner of [{ id: 'core', name: 'هستهٔ موبوکام' }, ...extensionCatalog.filter(module => enabled[module.id]?.enabled)]) {
    for (const { surface, snapshot } of extensionDictionaryCoverage(owner.id, codes)) {
      groups.push({
        id: `extension-dictionary:${owner.id}:${surface}`, label: `${localeScopes[surface]} «${owner.name}»`, unit: 'text',
        owner: owner.id, surface, snapshot, detail: 'کلیدهای مستقل فرهنگ و جایگاه‌های ثابت متن در کد رابط. متن پویا و محتوای کاربران در این شمارش نیست.',
      })
    }
  }
  if (enabled.reviews?.enabled) groups.push({
    id: 'review-dimension-copy', label: 'برچسب امتیازها و نشان‌های دیدگاه', unit: 'text',
    snapshot: reviewDimensionCoverage(codes),
    detail: 'برچسب فیلدهای امتیازدهی و نشان‌های تجربه در نمای دیدگاه‌های کاربر.',
  })
  if (enabled.search?.enabled) groups.push({
    id: 'search-dialog-copy', label: 'متن‌های پنجرهٔ جست‌وجوی سراسری', unit: 'text',
    snapshot: searchDialogCoverage(codes),
    detail: 'برچسب نتایج پیشنهادی و کنترل‌های پنجرهٔ جست‌وجو.',
  })
  if (names) {
    for (const module of extensionCatalog) {
      const name = names[module.id]
      if (!enabled[module.id]?.enabled || !name?.fa) continue
      groups.push({
        id: `section-name:${module.id}`, label: `نام اختصاصی بخش «${module.name}»`, unit: 'text',
        owner: module.id, surface: 'interface',
        snapshot: authoredSectionNameCoverage(name, codes),
        detail: 'فقط نام‌های ثبت‌شدهٔ مالک در تنظیمات همان بخش شمارش می‌شوند.',
      })
    }
  } else groups.push({ id: 'authored-section-names', label: 'نام‌های اختصاصی بخش‌ها', unmeasured: true })
  if (enabled.membership?.enabled) groups.push({
    id: 'membership-landing-faq', label: 'پرسش‌های رایج صفحهٔ پیش‌فرض عضویت', unit: 'text',
    snapshot: vipFaqCoverage(codes),
    detail: 'عنوان، پرسش‌ها و پاسخ‌های ثابت ماژول عضویت در صفحهٔ پیش‌فرض.',
  })
  return groups
}

export default async function AdminTranslations({ searchParams }: { searchParams: Promise<{ kind?: string; locale?: string; view?: string }> }) {
  const [{ kind, locale, view }, { codes }, forms] = await Promise.all([searchParams, siteEditions(), formsAvailable()])
  const language = isTranslationLocale(locale) ? locale : codes[0] ?? 'en'
  const reportLocale = codes.includes(language) ? language : codes[0]
  const enabled = reportLocale ? await getPublicExtensionRuntime() : {}
  const groups = reportLocale ? await coverageGroups(reportLocale, forms, codes, enabled) : []
  const owners = [{ id: 'core', label: 'هستهٔ موبوکام' }, ...extensionCatalog.filter(module => enabled[module.id]?.enabled)
    .map(module => ({ id: module.id, label: module.name })).sort((a, b) => a.label.localeCompare(b.label, 'fa'))]
  return <>
    {reportLocale && <ModuleEditionCoverage key={codes.join(',')} groups={groups} owners={owners} codes={codes} initialLocale={reportLocale} />}
    <CatalogEditor enabled={codes} initialLocale={language}/>
    <TranslationBatch key={[kind, language, view].join('/')} enabled={codes} initialPublished={view === 'published'} initialLocale={language} initialReview={view === 'review'} initialKind={kind === 'posts' ? 'posts' : 'pages'} />
    {forms && !!codes.length && <EditionCoverage scope={{ kind: 'forms' }} />}
  </>
}
