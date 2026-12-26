import type { TranslationLocale } from '@/i18n/publication-languages'
import { inboxInterfaceEastCopy } from './inbox-interface-copy-east'
import { inboxInterfaceRtlCopy } from './inbox-interface-copy-rtl'
import { inboxInterfaceWestCopy } from './inbox-interface-copy-west'

export type InboxInterfaceCopy = {
  heading: string
  description: string
  preferences: string
  list: string
  language: string
  view: string
  all: string
  unread: string
  category: string
  allCategories: string
  markCategory: string
  markAll: string
  failed: string
  retry: string
  loading: string
  noUnread: string
  empty: string
  markOne: string
  more: string
  purchases: string
  support: string
  content: string
}

const copy: Record<'fa' | TranslationLocale, InboxInterfaceCopy> = {
  fa: {
    heading: 'اعلان‌ها',
    description: 'تازه‌ترین خبرها و فعالیت‌های حساب شما',
    preferences: 'تنظیمات اعلان‌ها',
    list: 'فهرست اعلان‌ها',
    language: 'زبان متن اعلان',
    view: 'نمایش اعلان‌ها',
    all: 'همه',
    unread: 'خوانده‌نشده',
    category: 'دستهٔ اعلان',
    allCategories: 'همهٔ دسته‌ها',
    markCategory: 'خواندن اعلان‌های این دسته',
    markAll: 'خواندن همه',
    failed: 'دریافت یا ثبت اعلان انجام نشد.',
    retry: 'تلاش دوباره',
    loading: 'در حال دریافت اعلان‌ها',
    noUnread: 'خوانده‌نشده‌ای وجود ندارد',
    empty: 'اعلانی وجود ندارد',
    markOne: 'خواندم',
    more: 'نمایش بیشتر',
    purchases: 'خرید و پرداخت',
    support: 'پشتیبانی و خدمات',
    content: 'محتوا و جامعه',
  },
  en: {
    heading: 'Notifications',
    description: 'Recent news and activity for your account',
    preferences: 'Preferences',
    list: 'Notification list',
    language: 'Notification language',
    view: 'Notification view',
    all: 'All',
    unread: 'Unread',
    category: 'Notification category',
    allCategories: 'All categories',
    markCategory: 'Mark category read',
    markAll: 'Mark all read',
    failed: 'Could not load or update notifications.',
    retry: 'Retry',
    loading: 'Loading notifications',
    noUnread: 'No unread notifications',
    empty: 'No notifications',
    markOne: 'Mark read',
    more: 'Load more',
    purchases: 'Purchases and payments',
    support: 'Support and services',
    content: 'Content and community',
  },
  ...inboxInterfaceWestCopy,
  ...inboxInterfaceEastCopy,
  ...inboxInterfaceRtlCopy,
}

export function inboxInterfaceCopy(locale: 'fa' | TranslationLocale): InboxInterfaceCopy {
  return copy[locale]
}
