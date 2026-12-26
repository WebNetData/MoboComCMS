import type { TranslationLocale } from '@/i18n/publication-languages'
import { productBuyboxDetailEastCopy } from './product-buybox-detail-copy-east'
import { productBuyboxDetailRtlCopy } from './product-buybox-detail-copy-rtl'
import { productBuyboxDetailWestCopy } from './product-buybox-detail-copy-west'

export type ProductBuyboxDetailCopy = {
  qty: string
  unitPrice: string
  productPrice: string
  select: string
  selectOption: string
  variant: string
  unavailableForSelection: string
  changesOtherOptions: string
  officialSeller: string
  instantDelivery: string
  manualDigitalDelivery: string
  canPreorder: string
  available: string
  cannotOrder: string
  stockLow: string
  preorderLow: string
}

const detailCopy: Record<'fa' | TranslationLocale, ProductBuyboxDetailCopy> = {
  fa: {
    qty: 'تعداد',
    unitPrice: 'قیمت واحد',
    productPrice: 'قیمت محصول',
    select: 'انتخاب کنید',
    selectOption: 'یکی از گزینه‌ها را انتخاب کنید',
    variant: 'نوع کالا',
    unavailableForSelection: 'ناموجود برای انتخاب فعلی',
    changesOtherOptions: 'گزینه‌های دیگر تغییر می‌کنند',
    officialSeller: 'فروشندهٔ رسمی',
    instantDelivery: 'تحویل آنی پس از پرداخت در حساب کاربری',
    manualDigitalDelivery: 'تحویل دیجیتال در حساب کاربری پس از تأیید سفارش',
    canPreorder: 'قابل پیش‌سفارش',
    available: 'موجود و قابل سفارش',
    cannotOrder: 'فعلاً قابل سفارش نیست',
    stockLow: 'تنها {count} عدد در انبار باقی مانده',
    preorderLow: 'ظرفیت پیش‌سفارش {count} عدد',
  },
  en: {
    qty: 'Quantity',
    unitPrice: 'Unit price',
    productPrice: 'Product price',
    select: 'Select',
    selectOption: 'Select one of the options',
    variant: 'Product variant',
    unavailableForSelection: 'Unavailable for the current selection',
    changesOtherOptions: 'Other options will change',
    officialSeller: 'Official seller',
    instantDelivery: 'Instant delivery to your account after payment',
    manualDigitalDelivery: 'Digital delivery to your account after order confirmation',
    canPreorder: 'Available for preorder',
    available: 'In stock and available to order',
    cannotOrder: 'Cannot be ordered at the moment',
    stockLow: 'Only {count} left in stock',
    preorderLow: 'Remaining preorder capacity: {count}',
  },
  ...productBuyboxDetailWestCopy,
  ...productBuyboxDetailEastCopy,
  ...productBuyboxDetailRtlCopy,
}

export function productBuyboxDetailCopy(locale: 'fa' | TranslationLocale = 'fa'): ProductBuyboxDetailCopy {
  return detailCopy[locale]
}
