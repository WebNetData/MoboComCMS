export type PopupTrigger =
  | { kind: 'page' }
  | { kind: 'scroll'; percent: number }
  | { kind: 'exit' }
  | { kind: 'click'; anchor: string }

export const POPUP_CLICK_ANCHOR_PATTERN = /^#mc-popup-[a-z][a-z0-9-]{0,40}$/

export const DEFAULT_POPUP_TRIGGER: PopupTrigger = { kind: 'page' }

export function readPopupTrigger(value: unknown): PopupTrigger | null {
  if (value === undefined) return DEFAULT_POPUP_TRIGGER
  if (typeof value !== 'object' || !value || Array.isArray(value)) return null
  const row = value as Record<string, unknown>
  if (row.kind === 'page' || row.kind === 'exit') return { kind: row.kind }
  if (row.kind === 'scroll' && typeof row.percent === 'number' && Number.isInteger(row.percent) && row.percent >= 5 && row.percent <= 95) {
    return { kind: 'scroll', percent: row.percent }
  }
  if (row.kind === 'click' && typeof row.anchor === 'string') {
    const anchor = row.anchor.trim()
    if (POPUP_CLICK_ANCHOR_PATTERN.test(anchor)) return { kind: 'click', anchor }
  }
  return null
}

/** Trigger metadata shares the existing popup JSON column while the visual payload has its own validator. */
export function storedPopupTrigger(presentation: string): PopupTrigger | null {
  try {
    const value = JSON.parse(presentation)
    return readPopupTrigger(value?.trigger)
  } catch {
    // Invalid legacy presentation data used the default design and page-open timing.
    return DEFAULT_POPUP_TRIGGER
  }
}
