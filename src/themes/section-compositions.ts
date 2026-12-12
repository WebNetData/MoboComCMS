import type { ComponentType } from 'react'
import type { ThemeSectionProps } from './types'

const compositions: Partial<Record<string, () => Promise<{ default: ComponentType<ThemeSectionProps> }>>> = {
  'mobocom-nova': () => import('./code/mobocom-nova/spatial-section'),
}

export async function resolveSectionComposition(themeId: string) {
  return (await compositions[themeId]?.())?.default
}
