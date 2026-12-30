import { MASK_PATHS } from '@/modules/site/domain/builder-mask'

export type MaskPreset = keyof typeof MASK_PATHS

export const MASK_PRESET_NAMES: Record<MaskPreset, [string, string]> = {
  circle: ['Circle', 'دایره'], blob: ['Organic', 'آزاد'], arch: ['Arch', 'طاق'],
  hexagon: ['Hexagon', 'شش‌ضلعی'], triangle: ['Triangle', 'مثلث'], flower: ['Flower', 'گل'],
  brush: ['Brush', 'قلم‌مو'], heart: ['Heart', 'قلب'], diamond: ['Diamond', 'لوزی'],
}

export const MASK_PRESETS = Object.keys(MASK_PATHS) as MaskPreset[]
