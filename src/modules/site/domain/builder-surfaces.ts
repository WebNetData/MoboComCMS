import type { BuilderDoc } from './builder'

/** Closed presentation contexts. Owners still supply authorized content/actions. */
export const BUILDER_SURFACES = ['dashboard', 'account', 'content-page', 'movie', 'series', 'track', 'album', 'game', 'software'] as const
export type BuilderSurface = typeof BUILDER_SURFACES[number]
export function surfacePreset(surface: BuilderSurface) {
  if (surface === 'dashboard') return 'surface-dashboard'
  if (surface === 'account') return 'surface-account'
  if (surface === 'content-page') return 'surface-content-page'
  return 'surface-entry'
}

/** Place the actual page once. Device-hidden or duplicate placeholders must not hide or repeat account forms.
 * The owner falls back to its normal body when no usable placement remains. Stored designs stay intact. */
export function ownerSurfaceDoc(doc: BuilderDoc, account = false): BuilderDoc {
  let placed = false
  return { ...doc, sections: doc.sections.map(section => ({
    ...section, columns: section.columns.map(column => ({
      ...column, widgets: column.widgets.filter(widget => {
        if (widget.type !== 'surface-content') return true
        if (placed || doc.mode !== 'builder' || section.style.hideOn !== 'none' || widget.style.hideOn !== 'none') return false
        // Keep account actions outside any custom or fading wrapper. Do not edit the saved layout.
        if (account && [section.adv, column.adv, widget.adv].some(adv =>
          adv && (adv.customCss || adv.scrollFx || adv.motionPath || adv.opacity === 0))) return false
        placed = true
        return true
      }),
    })),
  })) }
}

/** Require at least one usable owner block on each device, including split desktop/mobile designs. */
export function hasDashboardContent(doc: BuilderDoc) {
  return doc.mode === 'builder' && ['mobile', 'desktop'].every(device =>
    doc.sections.some(s => s.style.hideOn !== device && s.columns.some(c =>
      c.widgets.some(w => w.style.hideOn !== device && (w.type === 'dashboard-part'
        || (w.type === 'surface-content' && s.style.hideOn === 'none' && w.style.hideOn === 'none'))))))
}

/** The whole dashboard already contains all individual parts. */
export function dashboardSurfaceDoc(doc: BuilderDoc): BuilderDoc {
  const design = ownerSurfaceDoc(doc)
  const all = design.sections.some(s => s.columns.some(c => c.widgets.some(w => w.type === 'surface-content')))
  if (!all) return design
  return { ...design, sections: design.sections.map(section => ({
    ...section, columns: section.columns.map(column => ({
      ...column, widgets: column.widgets.filter(widget => widget.type !== 'dashboard-part'),
    })),
  })) }
}
export const SURFACE_LABELS: Record<BuilderSurface, string> = { account: 'صفحات حساب کاربری', dashboard: 'پیشخوان کاربر', 'content-page': 'صفحه‌های سفارشی', movie: 'فیلم', series: 'سریال', track: 'تک‌آهنگ', album: 'آلبوم', game: 'بازی', software: 'نرم‌افزار' }
export const isBuilderSurface = (value: unknown): value is BuilderSurface => (BUILDER_SURFACES as readonly unknown[]).includes(value)

export const DASHBOARD_PARTS = ['profile', 'shortcuts', 'metrics', 'activity', 'community', 'orders', 'inbox', 'games', 'favorites', 'prompts', 'services'] as const
export type DashboardPart = typeof DASHBOARD_PARTS[number]
export const DASHBOARD_LABELS: Record<DashboardPart, string> = { profile: 'پروفایل و خوشامد', shortcuts: 'دسترسی سریع', metrics: 'آمار و کیف پول', activity: 'فعالیت‌ها', community: 'جامعه و دنبال‌شده‌ها', orders: 'سفارش‌های اخیر', inbox: 'اعلان‌ها و پشتیبانی', games: 'کتابخانهٔ بازی', favorites: 'علاقه‌مندی‌ها', prompts: 'پرامپت‌ها', services: 'سرویس‌های فعال' }

export const DYNAMIC_FIELDS = ['title', 'excerpt', 'cover', 'url', 'author', 'date', 'price', 'kind', 'category'] as const
export type DynamicField = typeof DYNAMIC_FIELDS[number]
export type BuilderValues = Partial<Record<DynamicField, string>>
export const DYNAMIC_LABELS: Record<DynamicField, string> = { title: 'عنوان همین محتوا', excerpt: 'توضیح کوتاه', cover: 'تصویر شاخص', url: 'نشانی محتوا', author: 'نویسنده یا سازنده', date: 'تاریخ', price: 'قیمت عمومی', kind: 'نوع محتوا', category: 'دستهٔ کارت' }

export function surfaceCondition(target: string) { return target === 'all' || /^entry:[1-9]\d{0,8}$/.test(target) }
export function currentSurfaceScore(target: string, entryId?: number) { return target === 'all' ? 1 : /^entry:[1-9]\d{0,8}$/.test(target) && Number(target.slice(6)) === entryId ? 6 : 0 }
