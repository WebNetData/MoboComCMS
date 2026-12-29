import { KIT_BUTTONS, KIT_FONTS, KIT_RADII, KIT_SCALES } from '@/modules/site/domain/builder-kit'

export const FONT_NAMES: Record<typeof KIT_FONTS[number], [string, string]> = { theme: ['Like the site', 'مثل قالب سایت'], vazir: ['Vazirmatn', 'وزیرمتن'], inter: ['Inter with Vazirmatn', 'اینتر با وزیرمتن'], system: ['System font', 'فونت سیستم'] }
export const SCALE_NAMES: Record<typeof KIT_SCALES[number], [string, string]> = { theme: ['Like the site', 'مثل قالب سایت'], compact: ['Compact', 'جمع‌وجور'], normal: ['Normal', 'معمولی'], large: ['Large and bold', 'درشت و پرقدرت'] }
export const RADIUS_NAMES: Record<typeof KIT_RADII[number], [string, string]> = { theme: ['Like the site', 'مثل قالب سایت'], sharp: ['Sharp', 'تیز'], soft: ['Soft', 'نرم'], round: ['Round', 'گرد'], pill: ['Very round', 'خیلی گرد'] }
export const BUTTON_NAMES: Record<typeof KIT_BUTTONS[number], [string, string]> = { solid: ['Like the site', 'مثل قالب سایت'], gradient: ['Gradient', 'گرادیان'], glow: ['Glowing', 'درخشان'], outline: ['Outline', 'دورخط'], glass: ['Glass', 'شیشه‌ای'] }
