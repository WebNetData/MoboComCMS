import { createContext, useContext, useState } from 'react'
import type { Tracks } from '@/modules/site/domain/builder-layout'

export type TrackPreview = {
  device: keyof Tracks
  switchDevice: (device: keyof Tracks) => void
  resize: (groupId: string | undefined, widths: number[] | null, commit?: boolean) => void
}

export const GridPreviewContext = createContext<TrackPreview | null>(null)

export function useGridDevice() {
  const preview = useContext(GridPreviewContext)
  const [fallback, setFallback] = useState<keyof Tracks>('desktop')
  return { preview, device: preview?.device ?? fallback, setDevice: preview?.switchDevice ?? setFallback }
}
