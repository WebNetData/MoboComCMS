import { DESIGN_FORMAT, MAX_DESIGN_BYTES, type DesignImageSource } from './builder-design-file'

export const DESIGN_BUNDLE_FORMAT = 'mobocom.builder.bundle'
export const MAX_BUNDLE_IMAGES = 24
export const MAX_BUNDLE_BYTES = 12 * 1024 * 1024
export const MAX_BUNDLE_FILE_BYTES = 18 * 1024 * 1024

export type BundleImage = { url: string; data: string; mime: 'image/png' | 'image/jpeg' | 'image/webp'; bytes: number }

function imageType(binary: string): BundleImage['mime'] | null {
  if (binary.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
  if (binary.startsWith('\xff\xd8\xff')) return 'image/jpeg'
  if (binary.startsWith('RIFF') && binary.slice(8, 12) === 'WEBP') return 'image/webp'
  return null
}

/** Unwrap locally. Only the original bounded design goes to the review endpoint.
 * A signature is a format hint. The upload owner performs the strict decode. */
export function unpackDesign(text: string): { raw: string; images: BundleImage[] } | null {
  const size = new TextEncoder().encode(text).length
  if (!size || size > MAX_BUNDLE_FILE_BYTES) return null
  try {
    const file = JSON.parse(text)
    if (file?.format === DESIGN_FORMAT) return size <= MAX_DESIGN_BYTES ? { raw: text, images: [] } : null
    if (file?.format !== DESIGN_BUNDLE_FORMAT || file.version !== 1 || Object.keys(file).length !== 4
      || file.design?.format !== DESIGN_FORMAT || !Array.isArray(file.images) || file.images.length > MAX_BUNDLE_IMAGES) return null
    const raw = JSON.stringify(file.design)
    if (new TextEncoder().encode(raw).length > MAX_DESIGN_BYTES) return null
    const images: BundleImage[] = []
    const seen = new Set<string>()
    let total = 0
    for (const item of file.images) {
      if (typeof item?.url !== 'string' || !item.url || seen.has(item.url) || Object.keys(item).length !== 2
        || typeof item.data !== 'string' || item.data.length > 4 * Math.ceil(MAX_BUNDLE_BYTES / 3)) return null
      const binary = atob(item.data)
      total += binary.length
      const mime = imageType(binary)
      if (!mime || total > MAX_BUNDLE_BYTES || btoa(binary) !== item.data) return null
      images.push({ url: item.url, data: item.data, mime, bytes: binary.length })
      seen.add(item.url)
    }
    return { raw, images }
  } catch { return null }
}

/** Reconstruct indices using the destination's validated fields. Never trust an index in a file. */
export function matchBundleImages(images: BundleImage[], sources: DesignImageSource[] = []) {
  const indexes = new Map(sources.map(({ url }, index) => [url, index]))
  const matched = new Map<number, BundleImage>()
  for (const image of images) {
    const source = indexes.get(image.url)
    if (source === undefined || matched.has(source)) return null
    matched.set(source, image)
  }
  return matched
}
