const staffOrder = '/admin/store/orders/723'
const customerOrder = '/dashboard/orders/723'

// Each fixture matches the actual producer's stored Persian text and route.
// No account credentials, document contents or live destination are needed.
const secureStore = [
  {
    kind: 'STORE_INPUT_READY', dedupeKey: 'store:input-ready:00112233-4455-4677-8899-aabbccddeeff',
    titleFa: 'خریدار آمادهٔ پاسخ است', bodyFa: 'برای دیدن وضعیت فعلی، گفت‌وگوی سفارش را باز کنید.',
    href: staffOrder,
  },
  {
    kind: 'STORE_ACTION_REQUIRED', dedupeKey: 'store-secure:731:request',
    titleFa: 'کارشناس برای ادامهٔ سفارش به پاسخ شما نیاز دارد', bodyFa: 'برای ثبت امن پاسخ، جزئیات سفارش را باز کنید.',
    href: customerOrder,
  },
  {
    kind: 'STORE_CUSTOMER_REPLY', dedupeKey: 'store-secure:732:answer',
    titleFa: 'مشتری به درخواست امن شما پاسخ داد', bodyFa: 'برای دریافت پاسخ امن، سفارش واگذارشده را باز کنید.',
    href: staffOrder,
  },
  {
    kind: 'STORE_CUSTOMER_REPLY', dedupeKey: 'store-secure-document:733:submitted',
    titleFa: 'مدرک درخواستی سفارش آمادهٔ بررسی است', bodyFa: 'بخش درخواست امن سفارش را باز کنید.',
    href: staffOrder,
  },
  {
    kind: 'STORE_ACTION_REQUIRED', dedupeKey: 'store-secure-document:734:correction',
    titleFa: 'کارشناس نسخهٔ اصلاح‌شدهٔ مدرک را درخواست کرد', bodyFa: 'دلیل اصلاح را در بخش درخواست امن سفارش ببینید.',
    href: customerOrder,
  },
]

const repository = [
  {
    kind: 'REPOSITORY_PLATFORM_EXPIRING', dedupeKey: 'repository:platform:735:expiring:2026-12-30T12:00:00.000Z',
    titleFa: 'اشتراک پایهٔ موبوکام رو به پایان است',
    bodyFa: 'وضعیت فعلی و گزینه‌های تمدید را در لایسنس‌های من ببینید.',
    href: '/dashboard/licenses',
  },
  {
    kind: 'REPOSITORY_PLATFORM_EXPIRED', dedupeKey: 'repository:platform:736:expired:2026-12-24T12:00:00.000Z',
    titleFa: 'اشتراک پایهٔ موبوکام منقضی شد',
    bodyFa: 'وضعیت فعلی و گزینه‌های تمدید را در لایسنس‌های من ببینید.',
    href: '/dashboard/licenses',
  },
]

module.exports = { secureStore, repository }
