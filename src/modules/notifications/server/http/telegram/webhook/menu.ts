import { openSupportTickets, pendingDeliveries, unreadAlerts } from '@/modules/account/server/activity-counts'
import { miniAppButton, type InlineKeyboard } from '@/modules/notifications/server/telegram'
import type { BotLocale } from '@/modules/notifications/server/telegram-locale'

const screens = {
  orders: ['📦 سفارش‌ها', '📦 Orders'],
  notifications: ['🔔 اعلان‌ها', '🔔 Alerts'],
  support: ['💬 پشتیبانی', '💬 Support'],
  library: ['🔖 کتابخانه', '🔖 Library'],
  wallet: ['👛 کیف پول', '👛 Wallet'],
  explore: ['🔎 کاوش', '🔎 Explore'],
} as const

/** One settings lookup. Only locally declared destinations may extend the configured app URL. */
export async function botMenu(locale: BotLocale, view: 'home' | 'activity' = 'home'): Promise<InlineKeyboard> {
  const fa = locale === 'fa'
  const home = await miniAppButton(fa ? '✦  ورود به موبوکام' : '✦  Open MoboCom')
  const root = home[0]
  const base = root.web_app?.url ?? root.url
  if (!base) return [home]
  const open = (path: keyof typeof screens) => {
    const url = base + '/' + path
    return { text: screens[path][fa ? 0 : 1], ...(root.web_app ? { web_app: { url } } : { url }) }
  }
  const activity = { text: view === 'home' ? (fa ? '📊 وضعیت حساب' : '📊 My activity') : (fa ? '↻ تازه‌سازی' : '↻ Refresh'), callback_data: 'desk:activity' }
  if (view === 'activity') return [
    [open('orders'), open('notifications')], [open('support'), open('wallet')],
    [activity, { text: fa ? 'بازگشت به منو' : 'Back to menu', callback_data: 'desk:home' }],
  ]
  return [home, [open('orders'), open('wallet')], [open('explore'), open('library')], [open('support'), activity],
    [{ text: fa ? '🌐 تغییر زبان' : '🌐 Language', callback_data: 'desk:language' }]]
}

export async function activityText(userId: number, locale: BotLocale) {
  const fa = locale === 'fa'
  const [orders, alerts, tickets] = await Promise.all([pendingDeliveries(userId), unreadAlerts(userId), openSupportTickets(userId)])
  const format = (count: number) => '<b>' + count.toLocaleString(fa ? 'fa-IR' : 'en-US') + '</b>'
  return [
    fa ? '<b>وضعیت حساب من</b>' : '<b>My activity</b>', '',
    '📦  ' + (fa ? 'سفارش در حال انجام' : 'Orders in progress') + '  ·  ' + format(orders),
    '🔔  ' + (fa ? 'اعلان خوانده‌نشده' : 'Unread alerts') + '  ·  ' + format(alerts),
    '💬  ' + (fa ? 'تیکت باز' : 'Open tickets') + '  ·  ' + format(tickets),
  ].join('\n')
}
