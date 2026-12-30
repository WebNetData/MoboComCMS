import { MASK_PATHS, maskFields, maskStyle, type VisualMask } from './builder-mask'

export const PHOTO_FOCUS = ['left top', 'top', 'right top', 'left', 'right', 'left bottom', 'bottom', 'right bottom'] as const
type PhotoFocus = typeof PHOTO_FOCUS[number]
type PhotoShape = keyof typeof MASK_PATHS
export type PhotoOptions = { photoFocus?: PhotoFocus; maskUse?: 'on' | 'off' | PhotoShape }

function isShape(value: unknown): value is PhotoShape {
  return typeof value === 'string' && Object.hasOwn(MASK_PATHS, value)
}

export function photoOptions(item: Record<string, string>): PhotoOptions {
  const options: PhotoOptions = {}
  const focus = PHOTO_FOCUS.find(value => item.photoFocus === value)
  if (focus) options.photoFocus = focus
  if (item.maskUse === 'on' || item.maskUse === 'off' || isShape(item.maskUse)) options.maskUse = item.maskUse
  return options
}

const standalone = { fit: 'contain', size: 65, x: 50, y: 50, repeat: 'no-repeat' } as const

/** A fixed photo shape follows the photo, independent of its position in a filtered list. */
export function cropStyle(photo: PhotoOptions, artwork?: ArtworkMask) {
  const crop = photo.photoFocus ? { objectPosition: photo.photoFocus } : undefined
  if (!isShape(photo.maskUse)) return crop
  const preset = maskStyle({ ...(artwork?.mask ?? standalone), shape: photo.maskUse, src: undefined })
  if (!preset) return crop
  // Inherited custom properties resolve on the parent. Reset both image references here.
  if (artwork) return { ...crop,
    '--br-mask-image': preset['--br-mask-image'],
    '--br-mask-phone-image': preset['--br-mask-phone-image'],
  }
  return { ...crop, ...preset }
}

export const MASK_PATTERNS = ['first', 'odd', 'even', 'mirror-x', 'mirror-y'] as const
export type MaskPattern = typeof MASK_PATTERNS[number]

export function hasImageSequence(type: string) {
  return type === 'gallery' || type === 'filter-gallery' || type === 'slides' || type === 'carousel'
}

export function acceptsPattern(mask: VisualMask, pattern: MaskPattern) {
  return mask.shape !== 'custom' || (pattern !== 'mirror-x' && pattern !== 'mirror-y')
}

export function artworkFields(input: unknown, pattern: unknown, source: 'storage' | 'submission'):
  { mask?: VisualMask; maskPattern?: MaskPattern } {
  const fields = maskFields(input, source)
  if (pattern === undefined) return fields
  const match = MASK_PATTERNS.find(item => item === pattern)
  if (fields.mask && match && acceptsPattern(fields.mask, match)) return { ...fields, maskPattern: match }
  if (source === 'submission') throw new Error('Invalid mask pattern')
  return fields
}

/** Store CSS variables once per group. Only the selected image elements
 * use them, leaving captions, controls and the full-size viewer unchanged. */
export function artworkMask({ mask, maskPattern }: { mask?: VisualMask; maskPattern?: MaskPattern }) {
  if (!mask) return
  const vars = maskStyle(mask)
  if (!vars) return
  if (!maskPattern || !acceptsPattern(mask, maskPattern)) return { mask, vars }
  if (maskPattern === 'mirror-x' || maskPattern === 'mirror-y') {
    const field = maskPattern === 'mirror-x' ? 'flipX' : 'flipY'
    const reflected = maskStyle({ ...mask, [field]: !mask[field] })
    if (reflected) return { mask, maskPattern, vars: { ...vars,
      '--br-mask-reflected': reflected['--br-mask-image'],
      '--br-mask-reflected-phone': mask.phone === 'off' ? 'none' : 'var(--br-mask-reflected)',
    } }
  }
  return { mask, vars, maskPattern }
}

export type ArtworkMask = ReturnType<typeof artworkMask>

/** Position follows the current visible order, including a filtered gallery. */
export function artworkClass(artwork: ArtworkMask, index: number, use?: PhotoOptions['maskUse']) {
  if (isShape(use)) return 'br-masked'
  if (!artwork || use === 'off') return
  if (use === 'on' && artwork.maskPattern !== 'mirror-x' && artwork.maskPattern !== 'mirror-y') return 'br-masked'
  const even = index % 2 === 1
  switch (artwork.maskPattern) {
    case 'first': return index === 0 ? 'br-masked' : undefined
    case 'odd': return even ? undefined : 'br-masked'
    case 'even': return even ? 'br-masked' : undefined
    case 'mirror-x': case 'mirror-y': return even ? 'br-masked br-mask-reflected' : 'br-masked'
    default: return 'br-masked'
  }
}
