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

// The same strings travel through drafts, transfer, history and public rendering.
const SIDES = ['top', 'bottom', 'left', 'right'] as const
export type PointSide = typeof SIDES[number]
export type PointDetail = PointSide | 'auto'
export type PointMarker = { icon?: string; label?: string; detail?: PointDetail; activation?: 'hover' }

export function pointDetail(value: string | undefined): PointDetail | undefined {
  return value === 'auto' ? value : SIDES.find(side => side === value)
}

const shortLabel = (value: string | undefined) => typeof value === 'string'
  ? Array.from(value.trim()).slice(0, 24).join('')
  : ''

export function normalizePoint(row: Record<string, string>, icons: readonly string[]) {
  const { marker, icon, label, labelEn, detail, activation, ...rest } = row
  if (marker === 'icon') {
    rest.marker = 'icon'
    rest.icon = icons.includes(icon) ? icon : 'pin'
  } else {
    if (marker === 'label') rest.marker = 'label'
    if (icons.includes(icon)) rest.icon = icon
  }
  const fa = shortLabel(label), en = shortLabel(labelEn)
  if (fa) rest.label = fa
  if (en) rest.labelEn = en
  const side = pointDetail(detail)
  if (side) rest.detail = side
  if (activation === 'hover') rest.activation = activation
  return rest
}

export function markerFor(row: Record<string, string>, icons: readonly string[], fa: boolean): PointMarker {
  const point = normalizePoint(row, icons)
  const label = fa ? point.label || point.labelEn : point.labelEn || point.label
  return {
    icon: point.marker === 'icon' ? point.icon : undefined,
    label: point.marker === 'label' ? label : undefined,
    detail: pointDetail(point.detail),
    ...(point.activation === 'hover' && { activation: 'hover' as const }),
  }
}

export function markerPosition(position: Position, label?: string) {
  if (!label) return pinPosition(position)
  const width = Math.min(128, Math.max(56, Array.from(label).length * 9 + 28))
  const half = `min(50%, ${width / 2}px)`
  return {
    ...pinPosition(position),
    width: `min(100%, ${width}px)`,
    left: `clamp(${half}, ${position.x}%, 100% - ${half})`,
  }
}

type Size = { width: number; height: number }
export type PointAnchor = { side: PointSide; left: number; top: number; tip: number }

/** All measurements use untransformed CSS pixels inside the same picture. */
export function detailAnchor(preference: PointDetail, image: Size, pin: Bounds, card: Size): PointAnchor | undefined {
  const margin = 10, gap = 14
  if (image.width < 520 || !card.width || !card.height ||
    image.width < card.width + margin * 2 || image.height < card.height + margin * 2) return
  const x = pin.left + pin.width / 2, y = pin.top + pin.height / 2
  const space = {
    left: pin.left - card.width,
    right: image.width - pin.left - pin.width - card.width,
    top: pin.top - card.height,
    bottom: image.height - pin.top - pin.height - card.height,
  }
  const best = SIDES.filter(side => space[side] >= margin + gap).sort((a, b) => space[b] - space[a])
  const side = preference !== 'auto' && best.includes(preference) ? preference : best[0]
  if (!side) return
  const fit = (start: number, max: number) => Math.min(max - margin, Math.max(margin, start))
  const left = side === 'left' ? pin.left - gap - card.width : side === 'right' ? pin.left + pin.width + gap
    : fit(x - card.width / 2, image.width - card.width)
  const top = side === 'top' ? pin.top - gap - card.height : side === 'bottom' ? pin.top + pin.height + gap
    : fit(y - card.height / 2, image.height - card.height)
  const vertical = side === 'top' || side === 'bottom'
  const tip = Math.max(16, Math.min((vertical ? card.width : card.height) - 16, vertical ? x - left : y - top))
  return { side, left, top, tip }
}
