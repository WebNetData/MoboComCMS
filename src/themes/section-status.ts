import type { ThemeSectionTarget } from '@/modules/site/config/types'

export const sectionThemeLabels: Record<ThemeSectionTarget, string> = {
  businesses: 'کسب‌وکارها',
  account: 'داشبورد حساب',
  cloud: 'پنل ابر',
  'pay-merchant': 'پنل پذیرندگان پی',
  admin: 'پنل مدیریت',
  journal: 'مجله',
  music: 'موزیک',
  cinema: 'فیلم و سریال',
  games: 'بازی',
  software: 'نرم‌افزار',
  forum: 'تالار گفت‌وگو',
  store: 'فروشگاه',
  community: 'جامعهٔ کاربری',
  support: 'پشتیبانی',
  crm: 'مدیریت مشتریان',
  retail: 'فروش حضوری',
  repair: 'خدمات و تعمیرات',
}

export type SectionThemeStatus = { target: ThemeSectionTarget } & (
  | { state: 'inherited' }
  | { state: 'available'; id: string; name: string; version: string }
  | { state: 'fallback' | 'unavailable'; id: string }
)

/** Null indicates that the saved appearance configuration itself could not be read. */
export type SectionThemeHealth = SectionThemeStatus[] | null

export const sectionThemeProbeProperty = '--mobocom-section-theme-applied'

export type ThemeRuntimeScope = ThemeSectionTarget | 'package-layer'
export type ThemeRuntimeEvent = { scope: ThemeRuntimeScope; at: string }
