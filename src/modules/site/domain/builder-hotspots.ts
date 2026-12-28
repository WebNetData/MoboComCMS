export const HOTSPOT_LIMIT = 24
export type Position = { x: number; y: number }
type Bounds = { left: number; top: number; width: number; height: number }

const clamp = (n: number) => Math.min(100, Math.max(0, n))
const round = (n: number) => Math.round(clamp(n) * 100) / 100

/** Stored values are strings and legacy positions may contain Persian or Arabic digits. */
export function percentage(text?: string) {
  if (typeof text !== 'string' || !text.trim()) return 50
  const value = Number(text.replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace('٫', '.'))
  return Number.isFinite(value) ? clamp(value) : 50
}

/** Preserve the public renderer's 44px target and physical top/left coordinates in RTL. */
export function pinPosition({ x, y }: Position) {
  return { left: `clamp(22px, ${x}%, 100% - 22px)`, top: `clamp(22px, ${y}%, 100% - 22px)` }
}

export function imagePosition(rect: Bounds, clientX: number, clientY: number): Position | undefined {
  if (!(rect.width > 0 && rect.height > 0)) return
  const x = (clientX - rect.left) / rect.width * 100
  const y = (clientY - rect.top) / rect.height * 100
  if (Number.isFinite(x) && Number.isFinite(y)) return { x: round(x), y: round(y) }
}

export function nudge({ x, y }: Position, key: string, fast = false): Position | undefined {
  const step = fast ? 5 : 1
  switch (key) {
    case 'ArrowLeft': return { x: round(x - step), y }
    case 'ArrowRight': return { x: round(x + step), y }
    case 'ArrowUp': return { x, y: round(y - step) }
    case 'ArrowDown': return { x, y: round(y + step) }
  }
}
