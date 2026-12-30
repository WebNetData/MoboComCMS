import { createContext, useContext, useState } from 'react'
import type { Tracks } from '@/modules/site/domain/builder-layout'

export type TrackPreview = {
  viewportWidth: number
  setViewportWidth: (width: number) => void
  device: keyof Tracks
  band: keyof Tracks
  switchBand: (device: keyof Tracks) => void
  switchDevice: (device: keyof Tracks) => void
  resize: (groupId: string | undefined, widths: number[] | null, commit?: boolean, band?: keyof Tracks) => void
}

export const GridPreviewContext = createContext<TrackPreview | null>(null)

export function useGridDevice(custom = false) {
  const preview = useContext(GridPreviewContext)
  const [fallback, setFallback] = useState<keyof Tracks>('desktop')
  if (custom) return { preview, device: preview?.band ?? fallback, setDevice: preview?.switchBand ?? setFallback }
  return { preview, device: preview?.device ?? fallback, setDevice: preview?.switchDevice ?? setFallback }
}
