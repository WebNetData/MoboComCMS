export type Box = { t: number; r: number; b: number; l: number }

export const STYLE_RANGE_MIN = 241
export const STYLE_RANGE_MAX = 2559
export const STYLE_RANGE_LIMIT = 4
export const STYLE_RANGE_ALIGNS = ['start', 'center', 'end'] as const

export const STYLE_RANGE_NUMBER_LIMITS = {
  fontSize: [8, 200],
  width: [10, 100],
  minHeight: [1, 1600],
  order: [-12, 12],
  gap: [0, 160],
} as const

export const STYLE_RANGE_BOX_LIMITS = {
  padding: [0, 400],
  margin: [-300, 400],
} as const

type NumberField = keyof typeof STYLE_RANGE_NUMBER_LIMITS
type BoxField = keyof typeof STYLE_RANGE_BOX_LIMITS
type StyleRangeBounds = { min: number; max: number }
export type WidthVisibility = { mode: 'hide' | 'only'; ranges: StyleRangeBounds[] }
export type KitInterval = StyleRangeBounds & { name: string }
export const KIT_INTERVAL_LIMIT = 8

/** A layer's local viewport override. Absent fields follow the underlying band. */
export type StyleRange = StyleRangeBounds & Partial<Record<NumberField, number>> &
  Partial<Record<BoxField, Box>> & { align?: typeof STYLE_RANGE_ALIGNS[number] }

function boundedInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

/** Presets supply numbers to the editor. A layer never depends on a mutable preset by name. */
export function validateKitIntervals(input: unknown): KitInterval[] | undefined {
  if (!Array.isArray(input) || !input.length || input.length > KIT_INTERVAL_LIMIT) return
  const names = new Set<string>()
  const result: KitInterval[] = []
  for (const row of input) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== 3 ||
        !['name', 'min', 'max'].every(key => Object.hasOwn(row, key))) return
    const { name, min, max } = row
    if (typeof name !== 'string' || name.length > 32 || name !== name.trim() ||
        !/[\p{L}\p{N}]/u.test(name) || /[<>{}\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(name) ||
        /\p{Cf}/u.test(name.replaceAll('\u200c', ''))) return
    const key = name.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ')
    if (names.has(key) || !boundedInteger(min, STYLE_RANGE_MIN, STYLE_RANGE_MAX) ||
        !boundedInteger(max, min, STYLE_RANGE_MAX)) return
    names.add(key)
    result.push({ name, min, max })
  }
  return result
}

function readBox(value: unknown, min: number, max: number): Box | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  const { t, r, b, l } = value as Record<string, unknown>
  if (boundedInteger(t, min, max) && boundedInteger(r, min, max) &&
      boundedInteger(b, min, max) && boundedInteger(l, min, max)) return { t, r, b, l }
}

export function validateStyleRange(input: unknown): StyleRange | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const raw = input as Record<string, unknown>
  const { min, max } = raw
  if (!boundedInteger(min, STYLE_RANGE_MIN, STYLE_RANGE_MAX) ||
      !boundedInteger(max, min, STYLE_RANGE_MAX)) return

  const range: StyleRange = { min, max }
  for (const key of Object.keys(STYLE_RANGE_NUMBER_LIMITS) as NumberField[]) {
    const value = raw[key]
    if (value === undefined) continue
    const [lower, upper] = STYLE_RANGE_NUMBER_LIMITS[key]
    if (!boundedInteger(value, lower, upper)) return
    range[key] = value
  }
  for (const key of Object.keys(STYLE_RANGE_BOX_LIMITS) as BoxField[]) {
    if (raw[key] === undefined) continue
    const [lower, upper] = STYLE_RANGE_BOX_LIMITS[key]
    const box = readBox(raw[key], lower, upper)
    if (!box) return
    range[key] = box
  }
  if (raw.align !== undefined) {
    const align = STYLE_RANGE_ALIGNS.find(choice => choice === raw.align)
    if (!align) return
    range.align = align
  }
  if (Object.keys(range).length > 2) return range
}

export function styleRangesOverlap(left: StyleRangeBounds, right: StyleRangeBounds): boolean {
  return left.min <= right.max && right.min <= left.max
}

/** Treat visibility as one condition. Dropping an invalid inclusion would hide valid content. */
export function validateWidthVisibility(input: unknown): WidthVisibility | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const { mode, ranges: raw } = input as Record<string, unknown>
  if ((mode !== 'hide' && mode !== 'only') || !Array.isArray(raw) || !raw.length || raw.length > STYLE_RANGE_LIMIT) return
  const ranges: StyleRangeBounds[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return
    const { min, max } = item
    if (!boundedInteger(min, STYLE_RANGE_MIN, STYLE_RANGE_MAX) || !boundedInteger(max, min, STYLE_RANGE_MAX)) return
    if (ranges.some(range => styleRangesOverlap(range, { min, max }))) return
    ranges.push({ min, max })
  }
  return { mode, ranges: ranges.sort((a, b) => a.min - b.min) }
}

/** A rule-specific marker prevents a nested design with reused layer IDs from hiding another layer. */
export function widthVisibilityRule(input?: WidthVisibility) {
  const rule = validateWidthVisibility(input)
  if (!rule) return
  const { mode, ranges } = rule
  const marker = 'br-vis-' + mode + ranges.map(({ min, max }) => '-' + min + '-' + max).join('')
  // Strict comparisons also cover fractional CSS pixels at intermediate browser zoom levels.
  const queries = mode === 'hide'
    ? ranges.map(({ min, max }) => `(min-width: ${min}px) and (max-width: ${max}px)`)
    : [`(width < ${ranges[0].min}px)`,
      ...ranges.slice(1).map(({ min }, i) => `(${ranges[i].max}px < width < ${min}px)`),
      `(width > ${ranges[ranges.length - 1].max}px)`]
  return { marker, media: queries.join(', ') }
}

export function validateStyleRanges(input: unknown): StyleRange[] | undefined {
  if (!Array.isArray(input)) return
  const ranges: StyleRange[] = []
  for (const raw of input.slice(0, STYLE_RANGE_LIMIT)) {
    const range = validateStyleRange(raw)
    if (range && !ranges.some(current => styleRangesOverlap(current, range))) ranges.push(range)
  }
  if (ranges.length) return ranges.sort((left, right) => left.min - right.min)
}
