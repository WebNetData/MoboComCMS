export const adminWidgetTitles = {
  workdesk: { fa: 'میز کار روزانه', en: 'Daily workdesk' },
  attention: { fa: 'نیازمند توجه', en: 'Needs attention' },
  summary: { fa: 'شاخص‌های کسب‌وکار', en: 'Business indicators' },
  activity: { fa: 'درآمد و پشتیبانی', en: 'Revenue and support' },
  areas: { fa: 'حوزه‌های مدیریت', en: 'Admin areas' },
  prompts: { fa: 'پرامپت مستر', en: 'Prompt Master' },
  orders: { fa: 'سفارش‌های اخیر', en: 'Recent orders' },
  health: { fa: 'سلامت سرویس‌ها و پردازش‌ها', en: 'Service and processing health' },
  performance: { fa: 'مقایسهٔ عملکرد امروز', en: 'Today’s performance' },
  financeLive: { fa: 'فروش، پرداخت و تسویه', en: 'Sales, payments and settlements' },
} as const

export type AdminWidgetId = keyof typeof adminWidgetTitles
export const defaultAdminWidgetOrder = Object.keys(adminWidgetTitles) as AdminWidgetId[]
export const adminWidgetLayoutKey = (memberId: number) => `admin.widget-layout.${memberId}`
export const widgetRevisionPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export type AdminWidgetLayout = { order: AdminWidgetId[]; revision: string | null }

export function adminWidgetMemberId(user: object | null | undefined): number | null {
  const account = user && 'id' in user ? user.id : null
  const id = Number(account)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

export function adminWidgetOrder(value: unknown, strict = false): AdminWidgetId[] | null {
  if (!Array.isArray(value) || value.length > defaultAdminWidgetOrder.length) return null
  const valid = value.filter((id): id is AdminWidgetId => typeof id === 'string' && Object.hasOwn(adminWidgetTitles, id))
  if (strict && (valid.length !== value.length || new Set(valid).size !== value.length)) return null
  return [...new Set([...valid, ...defaultAdminWidgetOrder])]
}

export function readAdminWidgetLayout(value: string): AdminWidgetLayout | null {
  try {
    const saved = JSON.parse(value)
    const order = adminWidgetOrder(saved?.order)
    return order && typeof saved?.revision === 'string' && widgetRevisionPattern.test(saved.revision)
      ? { order, revision: saved.revision } : null
  } catch {
    return null
  }
}
