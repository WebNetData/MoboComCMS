import type { TranslationLocale } from '@/i18n/publication-languages'

const faq = {
  fa: {
    title: 'پرسش‌های رایج',
    entries: [
      ['اشتراک ویژه چطور فعال می‌شود؟', 'بلافاصله بعد از پرداخت موفق، عضویت شما فعال می‌شود و نشان VIP در حساب کاربری‌تان نمایش داده می‌شود.'],
      ['اگر قبل از پایان اشتراک تمدید کنم چه می‌شود؟', 'هیچ روزی از دست نمی‌رود؛ روزهای جدید به انتهای اشتراک فعلی اضافه می‌شود.'],
      ['آیا می‌توانم VIP را هدیه بگیرم؟', 'بله، برخی پلن‌های VPN و محصولات فروشگاه چند روز VIP هدیه دارند که بعد از خرید خودکار اضافه می‌شود.'],
      ['روش پرداخت چیست؟', 'ابتدا از موجودی کیف پول استفاده می‌شود و باقی مبلغ با درگاه‌های فعال سایت پرداخت می‌شود.'],
    ],
  },
  en: {
    title: 'FAQ',
    entries: [
      ['How is VIP activated?', 'Right after a successful payment your membership is active and the VIP badge shows on your account.'],
      ['What if I renew early?', 'You never lose days — new days are added after your current period.'],
      ['Can I get VIP as a gift?', 'Yes. Some VPN plans and store products include bonus VIP days, added automatically after purchase.'],
      ['How do I pay?', 'Your wallet balance is used first; any remainder goes through the site’s active payment gateways.'],
    ],
  },
} as const

export function vipLandingFaq(locale: 'fa' | 'en') {
  return faq[locale]
}

export function vipFaqCoverage(codes: readonly TranslationLocale[]) {
  const count = (locale: 'fa' | 'en') => [faq[locale].title, ...faq[locale].entries.flat()].filter(text => text.trim()).length
  const total = count('fa')
  return { total, live: Object.fromEntries(codes.map(code => [code, code === 'en' ? count(code) : 0])) }
}
