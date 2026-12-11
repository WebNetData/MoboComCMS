import type { ThemeManifest } from '@/modules/site/config/types'

export const accountCommandTheme = {
  id: 'account-command',
  name: 'پیشخوان آبی موبوکام',
  description: 'داشبورد حساب کاربری با نمای آغازین، کارت‌های شاخص و ناوبری موبایل',
  version: '1.0.0',
  radius: 22,
  colors: { background: '#080D19', surface: '#111A2C', accent: '#64CBFF', text: '#F1F6FF', muted: '#A8B9D2', border: '#324763' },
  lightColors: { background: '#EFF4FB', surface: '#FFFFFF', accent: '#125CC6', text: '#10223C', muted: '#526781', border: '#CAD8EA' },
} satisfies ThemeManifest
