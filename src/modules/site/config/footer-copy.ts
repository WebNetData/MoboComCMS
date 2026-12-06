import type { LocalText, SiteConfig } from './types'

export const footerCopy = {
  eyebrow: { label: 'عنوان کوتاه معرفی', fa: 'جایی برای کشف‌های تازه', en: 'A place for new discoveries' },
  headline: { label: 'خط اول عنوان معرفی', fa: 'دنیای دیجیتال،', en: 'Your digital world,' },
  headlineDetail: { label: 'خط دوم عنوان معرفی', fa: 'نزدیک‌تر از همیشه.', en: 'closer than ever.' },
  discovery: { label: 'دکمهٔ معرفی بخش‌ها', fa: 'مسیرت را پیدا کن', en: 'Find your next discovery' },
  supportTitle: { label: 'عنوان کارت پشتیبانی', fa: 'گفت‌وگو را شروع کنیم؟', en: 'Let’s talk.' },
  supportBody: { label: 'توضیح کارت پشتیبانی', fa: 'سؤالتان را از پنل کاربری با تیم پشتیبانی در میان بگذارید.', en: 'Send your question to our support team from your dashboard.' },
  supportAction: { label: 'دکمهٔ پشتیبانی', fa: 'ارتباط با پشتیبانی', en: 'Contact support' },
} as const

export type FooterCopySlot = keyof typeof footerCopy
export const footerCopyKey = (slot: FooterCopySlot) => `footer.${slot}` as const

export function getFooterCopy(copy: SiteConfig['copy'], slot: FooterCopySlot): LocalText {
  const { fa, en } = footerCopy[slot]
  const legacy = copy?.[en], scoped = copy?.[footerCopyKey(slot)]
  return {
    ...legacy,
    ...scoped,
    fa: scoped?.fa || legacy?.fa || fa,
    en: scoped?.en || legacy?.en || en,
  }
}
