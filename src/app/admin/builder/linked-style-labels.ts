import type { SharedField } from '@/modules/site/domain/builder-style'
import type { LinkedStyle } from '@/modules/site/domain/builder-linked-styles'

const starterNames: Record<string, string> = { preset_card: 'Soft card', preset_title: 'Responsive title', preset_panel: 'Fine frame' }

export function linkedStyleDisplayName(style: LinkedStyle, L: (en: string, fa: string) => string) {
  return starterNames[style.id] ? L(starterNames[style.id], style.name) : style.name
}

export const linkedStyleGroupLabels: Record<SharedField, [string, string]> = {
  bg: ['Background', 'پس‌زمینه'],
  color: ['Text color', 'رنگ متن'],
  borderWidth: ['Border', 'حاشیه'],
  radius: ['Corner radius', 'گردی گوشه‌ها'],
  shadow: ['Shadow', 'سایه'],
  padding: ['Padding', 'فاصلهٔ درونی'],
  paddingT: ['Tablet padding', 'فاصلهٔ درونی تبلت'],
  paddingM: ['Phone padding', 'فاصلهٔ درونی موبایل'],
  fontSize: ['Font size', 'اندازهٔ قلم'],
  fontSizeT: ['Tablet font size', 'اندازهٔ قلم تبلت'],
  fontSizeM: ['Phone font size', 'اندازهٔ قلم موبایل'],
  fontWeight: ['Font weight', 'وزن قلم'],
  letterSpacing: ['Letter spacing', 'فاصلهٔ حروف'],
  lineHeight: ['Line height', 'ارتفاع خط'],
}
