import type { TranslationLocale } from '@/i18n/publication-languages'
import { deliveryChangeEastCopy } from './delivery-change-copy-east'
import { deliveryChangeRtl } from './delivery-change-copy-rtl'
import { deliveryChangeWestCopy } from './delivery-change-copy-west'

const keys = [
  'title', 'intro', 'loading', 'loadChangeError', 'loadAddressesError', 'submitError', 'previewError', 'requestWithdrawn',
  'requestSubmitted', 'detailsUpdated', 'address', 'chooseAddress', 'addressHelp', 'addressBook', 'reason', 'currentFee', 'newFee',
  'difference', 'reviewing', 'confirmAddress', 'calculateFee', 'slot', 'chooseSlot', 'confirmSlot', 'unavailable', 'history',
  'requested', 'approved', 'rejected', 'withdrawn', 'recordedFee', 'estimate', 'invoiceUnchanged', 'withdraw',
  'connectionError', 'withdrawError', 'staleDelivery', 'staleQuote',
] as const
type Language = 'fa' | TranslationLocale
type Copy = Record<(typeof keys)[number], string>
type TextRow<Fields> = { readonly [Index in keyof Fields]: string }

const rows: Record<Language, TextRow<typeof keys>> = {
  ...deliveryChangeWestCopy,
  ...deliveryChangeEastCopy,
  ...deliveryChangeRtl,
  fa: [
    'تغییر نشانی یا زمان ارسال',
    'تا پیش از صدور بارنامه می‌توانید تغییر ایجاد کنید. تغییر نشانی با کرایهٔ متفاوت برای بررسی فروشگاه فرستاده می‌شود. مبلغ فاکتور پرداخت‌شده ثابت می‌ماند.',
    'در حال بارگذاری درخواست تغییر نشانی…', 'اطلاعات درخواست دریافت نشد', 'فهرست نشانی‌ها دریافت نشد', 'ثبت تغییر نشانی انجام نشد',
    'محاسبهٔ کرایه انجام نشد', 'درخواست پس گرفته شد', 'درخواست برای بررسی فروشگاه ثبت شد', 'اطلاعات تحویل به‌روز شد',
    'نشانی ذخیره‌شده', 'انتخاب نشانی', 'ابتدا نشانی خود را در {link} ذخیره کنید.', 'دفتر نشانی‌ها', 'توضیح (اختیاری)',
    'کرایهٔ فعلی', 'کرایهٔ نشانی جدید', 'اختلاف', 'در حال بررسی…', 'تأیید تغییر نشانی', 'محاسبهٔ کرایهٔ نشانی جدید',
    'بازهٔ جدید ارسال', 'انتخاب بازه', 'تأیید بازهٔ جدید', 'برای این سفارش امکان درخواست تغییر نشانی وجود ندارد.',
    'تاریخچه تغییر نشانی', 'در انتظار بررسی', 'تأیید شد', 'رد شد', 'پس گرفته شد', 'هزینهٔ ثبت‌شدهٔ ارسال:', 'برآورد نشانی جدید:',
    'مبلغ فاکتور شما ثابت می‌ماند.', 'پس‌گرفتن درخواست', 'ارتباط برقرار نشد', 'پس‌گرفتن درخواست انجام نشد',
    'زمان تحویل در دسترس نیست یا سفارش تغییر کرده است.',
    'اطلاعات سفارش یا هزینه تغییر کرده است. دوباره برآورد را دریافت کنید.',
  ],
  en: [
    'Change address or shipping time',
    'You can make changes before a shipping label is issued. An address change with a different shipping fee is sent to the store for review. The amount on your paid invoice stays the same.',
    'Loading address change request…', 'Could not load the request details', 'Could not load the address list',
    'Could not submit the address change', 'Could not calculate the shipping fee', 'Request withdrawn',
    'Request sent to the store for review', 'Delivery details updated', 'Saved address', 'Choose an address',
    'First save your address in the {link}.', 'address book', 'Details (optional)', 'Current shipping fee:',
    'Shipping fee for the new address:', 'Difference:', 'Checking…', 'Confirm address change',
    'Calculate shipping fee for the new address', 'New shipping window', 'Choose a time window', 'Confirm new time window',
    'An address change cannot be requested for this order.', 'Address change history', 'Awaiting review', 'Approved', 'Rejected',
    'Withdrawn', 'Recorded shipping fee:', 'Estimate for the new address:', 'The amount on your invoice stays the same.',
    'Withdraw request', 'Could not connect', 'Could not withdraw the request',
    'The delivery time is unavailable or the order has changed.',
    'The order details or shipping fee have changed. Get a new estimate.',
  ],
  ar: [
    'تغيير العنوان أو وقت الشحن',
    'يمكنك إجراء تغييرات قبل إصدار بوليصة الشحن. إذا تغيّرت رسوم الشحن بسبب العنوان الجديد، يراجع المتجر الطلب. يبقى مبلغ الفاتورة المدفوعة كما هو.',
    'جارٍ تحميل طلب تغيير العنوان…', 'تعذّر تحميل تفاصيل الطلب', 'تعذّر تحميل قائمة العناوين', 'تعذّر إرسال طلب تغيير العنوان',
    'تعذّر حساب رسوم الشحن', 'تم سحب الطلب', 'أُرسل الطلب إلى المتجر للمراجعة', 'تم تحديث بيانات التوصيل',
    'العنوان المحفوظ', 'اختر عنوانًا', 'احفظ عنوانك أولًا في {link}.', 'دفتر العناوين', 'التفاصيل (اختياري)',
    'رسوم الشحن الحالية:', 'رسوم الشحن إلى العنوان الجديد:', 'الفرق:', 'جارٍ التحقق…', 'تأكيد تغيير العنوان',
    'حساب رسوم الشحن إلى العنوان الجديد', 'فترة الشحن الجديدة', 'اختر فترة زمنية', 'تأكيد الفترة الجديدة',
    'لا يمكن طلب تغيير العنوان لهذا الطلب.', 'سجل تغييرات العنوان', 'بانتظار المراجعة', 'تمت الموافقة', 'مرفوض', 'مسحوب',
    'رسوم الشحن المسجّلة:', 'الرسوم التقديرية إلى العنوان الجديد:', 'يبقى مبلغ فاتورتك كما هو.', 'سحب الطلب',
    'تعذّر الاتصال', 'تعذّر سحب الطلب', 'وقت التوصيل غير متاح أو تغيّر الطلب.',
    'تغيّرت تفاصيل الطلب أو رسوم الشحن. احسب الرسوم التقديرية من جديد.',
  ],
}

export function deliveryChangeCopy(locale: Language): Copy {
  const row = rows[locale] ?? rows.en
  return Object.fromEntries(keys.map((key, index) => [key, row[index]])) as Copy
}

export function deliveryChangeCopyCoverage(codes: readonly TranslationLocale[]) {
  return { total: keys.length, live: Object.fromEntries(codes.map(code => [code, rows[code]?.filter(Boolean).length ?? 0])) }
}
