import type { ComponentType } from 'react'
import type { ThemeSectionProps, ThemeJournalProps } from './types'

const compositions: Partial<Record<string, () => Promise<{ default: ComponentType<ThemeSectionProps> }>>> = {
  'mobocom-nova': () => import('./code/mobocom-nova/spatial-section'),
}

export async function resolveSectionComposition(themeId: string) {
  return (await compositions[themeId]?.())?.default
}

const journals: Partial<Record<string, () => Promise<{ default: ComponentType<ThemeJournalProps> }>>> = {
  'mobocom-nova': () => import('./code/mobocom-nova/journal'),
}

export async function resolveJournalLayout(themeId: string) {
  return (await journals[themeId]?.())?.default
}
