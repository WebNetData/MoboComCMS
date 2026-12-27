export const MEDIA_OPTION_PAGE_SIZE = 20

export type MediaOptionSource = 'music-artists' | 'music-albums' | 'music-tracks'
export type MediaOption = { value: string; label: string; foreignName: string }
export type MediaOptionPage = { rows: MediaOption[]; hasMore: boolean }

export function isMediaOptionSource(type: string): type is MediaOptionSource {
  return type === 'music-artists' || type === 'music-albums' || type === 'music-tracks'
}
