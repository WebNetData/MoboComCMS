/** Only the fixed shapes below produce SVG markup. Document data never supplies paths. */
export const MASK_PATHS = {
  circle: 'M50 0a50 50 0 1 1 0 100A50 50 0 0 1 50 0Z',
  blob: 'M15 16C32 -1 82 -9 95 25S80 100 54 98 4 79 2 55Q0 31 15 16Z',
  arch: 'M0 100V50a50 50 0 0 1 100 0v50Z',
  hexagon: 'M25 0H75L100 50 75 100H25L0 50Z',
  triangle: 'M50 0 100 100H0Z',
  flower: 'M50 13C73 -14 94 5 86 30 110 37 101 65 84 68 92 96 63 108 50 87 33 109 8 96 16 68 -7 64 -5 36 14 30 4 6 32 -13 50 13Z',
  brush: 'M2 31 17 26 9 22 93 2 83 12 98 11 91 22 100 24 88 36 95 37 85 47 99 45 87 59 96 61 78 69 91 68 42 90 8 98 15 89 1 90 9 77 3 74 18 64 0 67 9 52 2 51 14 40 0 43Z',
  heart: 'M50 99C38 87 0 60 0 31A26 26 0 0 1 50 19 26 26 0 0 1 100 31C100 60 62 87 50 99Z',
  diamond: 'M50 0 100 50 50 100 0 50Z',
} as const

export const MASK_REPEAT = ['no-repeat', 'repeat', 'repeat-x', 'repeat-y', 'round', 'space'] as const
export type MaskGeometry = {
  fit: 'contain' | 'cover' | 'custom'
  size: number; x: number; y: number
  repeat: typeof MASK_REPEAT[number]
}
export type VisualMask = MaskGeometry & {
  shape: keyof typeof MASK_PATHS | 'custom'
  src?: string
  flipX?: boolean; flipY?: boolean; inverse?: boolean
  phone?: MaskGeometry | 'off'
}

export function maskAsset(value: unknown): string {
  if (typeof value !== 'string' || value.length > 1024) return ''
  if (/^\/api\/media\/covers\/[a-f0-9-]{36}\.(?:webp|png)$/i.test(value)) return value
  if (!/^\/(?:images|files)\/[\w%./-]+\.(?:png|webp|svg)$/i.test(value)) return ''
  // SVG is only available as a bundled static image. Never accept a transfer URL or user markup.
  if (/\.svg$/i.test(value) && !value.startsWith('/images/')) return ''
  try {
    const parts = decodeURIComponent(value).slice(1).split('/')
    if (parts.some(part => !part || part === '.' || part === '..' || /[\\%?#\u0000-\u001f]/.test(part))) return ''
  } catch { return '' }
  return value
}

function percent(value: unknown, min = 0, max = 100) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new Error('Invalid mask dimensions')
  return value
}

function geometry(raw: MaskGeometry): MaskGeometry {
  const { fit, size, x, y, repeat } = raw
  if (!['contain', 'cover', 'custom'].includes(fit) || !MASK_REPEAT.includes(repeat)) throw new Error('Invalid mask layout')
  return { fit, size: percent(size, 5, 200), x: percent(x), y: percent(y), repeat }
}

function parseMask(input: unknown): VisualMask {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid mask')
  const raw = input as VisualMask
  const { shape, flipX, flipY, inverse, phone } = raw
  if (typeof shape !== 'string' || (shape !== 'custom' && !Object.hasOwn(MASK_PATHS, shape))) throw new Error('Invalid mask shape')
  if ([flipX, flipY, inverse].some(v => v !== undefined && typeof v !== 'boolean')) throw new Error('Invalid mask option')
  if (shape === 'custom' ? !maskAsset(raw.src) || flipX || flipY : raw.src !== undefined) throw new Error('Invalid mask asset')
  return { shape, ...geometry(raw), ...(shape === 'custom' ? { src: raw.src } : {}),
    ...(flipX ? { flipX } : {}), ...(flipY ? { flipY } : {}), ...(inverse ? { inverse } : {}),
    ...(phone !== undefined ? { phone: phone === 'off' ? phone : geometry(phone) } : {}) }
}

export function maskFields(input: unknown, source: 'storage' | 'submission'): { mask?: VisualMask } {
  if (input === undefined) return {}
  if (source === 'submission') return { mask: parseMask(input) }
  try { return { mask: parseMask(input) } } catch { return {} }
}

function layout(g: MaskGeometry, inverse: boolean) {
  const size = g.fit === 'custom' ? g.size + '% auto' : g.fit
  return {
    size: (inverse ? '100% 100%, ' : '') + size,
    position: (inverse ? 'center, ' : '') + g.x + '% ' + g.y + '%',
    repeat: (inverse ? 'no-repeat, ' : '') + g.repeat,
  }
}

export function maskStyle(input?: VisualMask) {
  const { mask } = maskFields(input, 'storage')
  if (!mask) return undefined
  const { shape, flipX, flipY, inverse = false, phone } = mask
  const transform = 'translate(' + (flipX ? 100 : 0) + ' ' + (flipY ? 100 : 0) + ') scale(' + (flipX ? -1 : 1) + ' ' + (flipY ? -1 : 1) + ')'
  const src = shape === 'custom' ? mask.src : 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><path transform="' + transform + '" d="' + MASK_PATHS[shape] + '"/></svg>')
  const desktop = layout(mask, inverse)
  const mobile = phone && phone !== 'off' ? layout(phone, inverse) : desktop
  return {
    '--br-mask-image': (inverse ? 'linear-gradient(black,black), ' : '') + 'url("' + src + '")',
    '--br-mask-size': desktop.size, '--br-mask-position': desktop.position, '--br-mask-repeat': desktop.repeat,
    '--br-mask-phone-image': phone === 'off' ? 'none' : 'var(--br-mask-image)',
    '--br-mask-phone-size': mobile.size, '--br-mask-phone-position': mobile.position, '--br-mask-phone-repeat': mobile.repeat,
    '--br-mask-composite': inverse ? 'exclude' : 'add',
    '--br-mask-webkit': inverse ? 'xor' : 'source-over',
  }
}
