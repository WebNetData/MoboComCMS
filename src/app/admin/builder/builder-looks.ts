import { validateAdvancedStyle, type AdvancedStyle } from '@/modules/site/domain/builder-style'

const LOOK_KEYS = {
  surface: ['surface'],
  motion: ['motion', 'motionPath', 'timing', 'hover', 'pointer', 'parallax', 'scrollFx', 'loop'],
} as const satisfies Record<string, readonly (keyof AdvancedStyle)[]>

export type LookGroup = keyof typeof LOOK_KEYS
type LookValues = Pick<AdvancedStyle, (typeof LOOK_KEYS)[LookGroup][number]>
type Copy = { en: string; fa: string }
type Look = { id: string; name: Copy; hint: Copy; values: LookValues }

export const BUILDER_LOOKS: Record<LookGroup, readonly Look[]> = {
  surface: [
    { id: 'glass', name: { en: 'Frosted glass', fa: 'شیشهٔ مات' }, hint: { en: 'Soft, translucent surface', fa: 'سطح ملایم و نیمه‌شفاف' }, values: { surface: 'glass' } },
    { id: 'aurora', name: { en: 'Aurora', fa: 'شفق' }, hint: { en: 'Diffuse light in theme colours', fa: 'نور پخش‌شده با رنگ‌های قالب' }, values: { surface: 'aurora' } },
    { id: 'grid', name: { en: 'Fine grid', fa: 'شبکهٔ ظریف' }, hint: { en: 'Quiet lines behind content', fa: 'خطوط کم‌رنگ پشت محتوا' }, values: { surface: 'grid' } },
    { id: 'dots', name: { en: 'Dot pattern', fa: 'الگوی نقطه‌ای' }, hint: { en: 'Subtle texture behind content', fa: 'بافت ملایم پشت محتوا' }, values: { surface: 'dots' } },
  ],
  motion: [
    { id: 'reveal', name: { en: 'Soft reveal', fa: 'ورود آرام' }, hint: { en: 'Appears as it enters the screen', fa: 'با ورود به صفحه ظاهر می‌شود' }, values: { motion: 'up' } },
    { id: 'lift', name: { en: 'Hover lift', fa: 'بالاآمدن با ماوس' }, hint: { en: 'Lifts gently under the pointer', fa: 'با عبور نشانگر کمی بالا می‌آید' }, values: { hover: 'lift' } },
    { id: 'depth', name: { en: 'Scroll depth', fa: 'عمق در اسکرول' }, hint: { en: 'Moves subtly while scrolling', fa: 'هنگام پیمایش کمی جابه‌جا می‌شود' }, values: { parallax: 24 } },
    { id: 'tilt', name: { en: 'Pointer tilt', fa: 'چرخش با ماوس' }, hint: { en: 'Tilts towards the pointer', fa: 'به سمت نشانگر متمایل می‌شود' }, values: { pointer: 'tilt' } },
  ],
}

export function currentLook(value: AdvancedStyle | undefined, group: LookGroup): string | null {
  const keys = LOOK_KEYS[group]
  if (keys.every(key => value?.[key] === undefined)) return null
  return BUILDER_LOOKS[group].find(look => keys.every(key => value?.[key] === look.values[key]))?.id ?? 'custom'
}

/** A recipe replaces only its own group of controls. The renderer reads the same AdvancedStyle as before. */
export function applyBuilderLook(value: AdvancedStyle | undefined, group: LookGroup, id: string | null) {
  const recipe = BUILDER_LOOKS[group].find(look => look.id === id)
  if (id !== null && !recipe) return value
  const next = { ...value }
  for (const key of LOOK_KEYS[group]) delete next[key]
  return validateAdvancedStyle({ ...next, ...recipe?.values })
}
