// The fonts a writer may give to a piece of text. One list: the editor offers exactly these, and the server's
// cleaning keeps a font-family only when it is one of them — so a style attribute can never name a remote font
// or smuggle anything else in. The first two are the site's own faces; the rest are in public/fonts/editor.

export interface ContentFont { family: string; fa: string; en: string; fallback: 'sans-serif' | 'serif' | 'monospace' }

export const CONTENT_FONTS: readonly ContentFont[] = [
  { family: 'HappVazirmatn', fa: 'وزیرمتن (پیش‌فرض)', en: 'Vazirmatn (default)', fallback: 'sans-serif' },
  { family: 'HappInter', fa: 'اینتر (لاتین)', en: 'Inter (Latin)', fallback: 'sans-serif' },
  { family: 'MoboEstedad', fa: 'استعداد', en: 'Estedad', fallback: 'sans-serif' },
  { family: 'MoboPlexArabic', fa: 'آی‌بی‌ام پلکس', en: 'IBM Plex Sans Arabic', fallback: 'sans-serif' },
  { family: 'MoboKufi', fa: 'نوتو کوفی', en: 'Noto Kufi Arabic', fallback: 'sans-serif' },
  { family: 'MoboNaskh', fa: 'نوتو نسخ', en: 'Noto Naskh Arabic', fallback: 'serif' },
  { family: 'MoboMarkazi', fa: 'مرکزی', en: 'Markazi Text', fallback: 'serif' },
  { family: 'MoboAmiri', fa: 'امیری', en: 'Amiri', fallback: 'serif' },
  { family: 'MoboLalezar', fa: 'لاله‌زار', en: 'Lalezar', fallback: 'sans-serif' },
]

/**
 * The CSS value of a font: the face, then the site's own face for letters it lacks, then a generic family.
 * The default's value is also the writing area's own font, so the editor's font menu names it instead of
 * showing a raw list.
 */
export const DEFAULT_FONT_STACK = 'HappVazirmatn, HappInter, sans-serif'
export const fontStack = (font: ContentFont) => (font.family === 'HappVazirmatn' ? DEFAULT_FONT_STACK : `${font.family}, HappVazirmatn, ${font.fallback}`)

/** Is this `font-family` value one the editor writes? (quotes and spacing are the browser's to choose) */
export function isContentFontFamily(value: string): boolean {
  const names = value.split(',').map((name) => name.trim().replace(/^['"]|['"]$/g, ''))
  const generic = ['sans-serif', 'serif', 'monospace']
  return names.length > 0 && names.length <= 4 && names.every((name) => generic.includes(name) || CONTENT_FONTS.some((font) => font.family === name)) && CONTENT_FONTS.some((font) => font.family === names[0])
}

export const CONTENT_FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64] as const
export const CONTENT_LINE_HEIGHTS = ['1.4', '1.6', '1.8', '2', '2.2', '2.6'] as const

const HEX_COLOR = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i
const RGB_COLOR = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d{1,4}))?\s*\)$/i
const isContentColor = (value: string) => HEX_COLOR.test(value) || RGB_COLOR.test(value)
const typographyValues = {
  color: isContentColor,
  'background-color': isContentColor,
  'font-family': isContentFontFamily,
  'font-size': (value: string) => CONTENT_FONT_SIZES.some(size => value === `${size}px`),
  'line-height': (value: string) => CONTENT_LINE_HEIGHTS.some(height => value === height),
}
type TypographyProperty = keyof typeof typographyValues
export type ContentTypography = Partial<Record<TypographyProperty, string>>

export function normalizeContentTypography(raw: unknown): ContentTypography | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const entries = Object.entries(raw)
  if (!entries.length || entries.some(([name, value]) => !Object.hasOwn(typographyValues, name) ||
    typeof value !== 'string' || value.length > 120 || !typographyValues[name as TypographyProperty](value))) return null
  return Object.fromEntries(entries)
}

export function parseContentTypography(style: string) {
  const declarations = style.split(';').map(part => part.trim()).filter(Boolean)
  const entries: [string, string][] = []
  for (const declaration of declarations) {
    const at = declaration.indexOf(':')
    if (at <= 0) return null
    entries.push([declaration.slice(0, at).trim().toLowerCase(), declaration.slice(at + 1).trim()])
  }
  const values = Object.fromEntries(entries)
  if (Object.keys(values).length !== entries.length) return null
  const { 'text-align': rawAlignment, ...typography } = values
  const alignment = rawAlignment?.toLowerCase()
  if (alignment !== undefined && !['left', 'center', 'right', 'justify'].includes(alignment)) return null
  const checked = normalizeContentTypography(typography)
  if (!checked && Object.keys(typography).length) return null
  return { alignment, typography: checked }
}

export function contentTypographyStyle(raw: unknown): string {
  const typography = normalizeContentTypography(raw)
  return typography ? Object.keys(typographyValues).flatMap(name => {
    const value = typography[name as TypographyProperty]
    return value ? [`${name}:${value}`] : []
  }).join(';') : ''
}
