import { isDeepStrictEqual } from 'node:util'
import { cleanRichText, mapEditorialImages } from '@/shared/content/sanitize'
import { safeSrc, tabBlocks, validateBuilderDoc, type BuilderDoc, type BuilderWidget, type JsonItem } from '@/modules/site/domain/builder'
import { withTabBlocks } from '@/modules/site/domain/builder-tab-blocks'
import { hasImageSequence } from '@/modules/site/domain/builder-artwork'
import { layerImage } from '@/modules/site/domain/builder-backgrounds'
import { maskAsset, type VisualMask } from '@/modules/site/domain/builder-mask'
import {
  MAX_DESIGN_BYTES, MAX_DESIGN_IMAGE_MAPPINGS, type DesignFragment, type DesignImageMapping, type DesignImageSource,
} from '@/modules/site/domain/builder-design-file'

type LibraryLookup = (ids: string[]) => Promise<Map<string, { url: string; revision: number }>>

// A component's slots come from the installed package, and rich text uses
// the editorial owner. An identical URL in an ordinary link stays untouched.
function visit(doc: BuilderDoc, components: DesignFragment['components'], image: (url: string, mask: boolean) => string) {
  function change(value: string) {
    return value ? image(value, false) : value
  }
  function artwork(mask?: VisualMask) {
    if (mask?.shape === 'custom' && mask.src) mask.src = image(mask.src, true)
  }
  function visitBlock({ type, props, style }: BuilderWidget) {
    artwork(style.mask)
    if (type === 'image' || type === 'hero' || type === 'hotspots') props.src = change(props.src)
    if (type === 'text') {
      for (const key of ['html', 'htmlEn']) {
        const html = mapEditorialImages(props[key], change)
        if (html !== props[key] && cleanRichText(html) !== html) throw new Error('Invalid editorial image')
        props[key] = html
      }
    }
  }
  for (const { columns, style } of doc.sections) {
    style.bgImage = change(style.bgImage)
    for (const layer of style.layers ?? []) {
      artwork(layer.mask)
      if (layer.kind === 'image') {
        layer.src = change(layer.src)
        if (layer.phone?.src) layer.phone.src = change(layer.phone.src)
      } else if (layer.kind === 'video') layer.poster = change(layer.poster)
      else if (layer.kind === 'slideshow') for (const slide of layer.slides) slide.src = change(slide.src)
    }
    for (const column of columns) for (const widget of column.widgets) {
      const { type, props } = widget
      visitBlock(widget)
      if (type === 'tabs') {
        // Include dormant rows. Neither a missing title nor a collapsed
        // panel should leave a stale address after a site transfer.
        const rows: JsonItem[] = JSON.parse(props.items)
        props.items = JSON.stringify(rows.map(row => {
          const blocks = tabBlocks(row)
          if (!blocks.length) return row
          for (const block of blocks) visitBlock(block.widget)
          return withTabBlocks(row, blocks)
        }))
      }
      if (type === 'component') {
        const fields = components?.find(item => item.id === props.componentId)?.imageFields
        if (!fields?.length) continue
        const values: JsonItem = JSON.parse(props.values || '{}')
        let changed = false
        for (const key of fields) {
          if (!Object.hasOwn(values, key) || !values[key]) continue
          const next = change(values[key])
          if (next !== values[key]) {
            values[key] = next
            changed = true
          }
        }
        if (changed) props.values = JSON.stringify(values)
      }
      if (type === 'dynamic-value' && props.field === 'cover') props.fallback = change(props.fallback)
      if (type === 'video-box') props.cover = change(props.cover)
      if (type === 'before-after') {
        props.before = change(props.before)
        props.after = change(props.after)
      }
      const key = hasImageSequence(type) || type === 'logos' ? 'src'
        : type === 'testimonials' ? 'avatar' : type === 'team' ? 'photo' : undefined
      if (!key) continue
      const items: JsonItem[] = JSON.parse(props.items)
      for (const item of items) if (item[key]) item[key] = change(item[key])
      props.items = JSON.stringify(items)
    }
  }
}

export function validImageReference(id: unknown, revision: unknown) {
  return typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)
    && typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0
}

function validChoices(input: unknown, count: number): input is DesignImageMapping[] {
  if (!Array.isArray(input) || !input.length || input.length > Math.min(count, MAX_DESIGN_IMAGE_MAPPINGS)) return false
  const seen = new Set<number>()
  for (const row of input) {
    if (!Number.isInteger(row?.source) || row.source < 0 || row.source >= count || seen.has(row.source) ||
      !validImageReference(row.assetId, row.revision) || Object.keys(row).length !== 3) return false
    seen.add(row.source)
  }
  return true
}

/** The order comes from validated fields, never from an uploaded index or
 * an object property enumeration. Resolve the original addresses only once. */
export function designImageSources(design: DesignFragment) {
  const sources = new Map<string, DesignImageSource>()
  visit(design.fragment, design.components, (url, mask) => {
    const item = sources.get(url) ?? { url, count: 0, mask: false }
    item.count++
    item.mask ||= mask
    sources.set(url, item)
    return url
  })
  return [...sources.values()]
}

export async function designImages(design: DesignFragment, input: unknown, lookup: LibraryLookup, schema?: unknown) {
  if (input !== undefined && schema !== design.imageSchema) return { changedImageFields: true }
  const images = designImageSources(design)
  if (input === undefined) return images.length ? { ...design, imageSources: images } : design
  if (design.querySources?.length || design.cardSources?.length || !validChoices(input, images.length)) return null
  const library = await lookup(input.map(row => row.assetId))
  const replacements = new Map<string, string>()
  for (const { source, assetId, revision } of input) {
    const asset = library.get(assetId)
    if (!asset || asset.revision !== revision) return { changedImages: true }
    const { url, mask } = images[source]
    if (!asset.url.startsWith('/') || !layerImage(asset.url, safeSrc) || (mask && !maskAsset(asset.url))) {
      return { incompatibleImages: true }
    }
    replacements.set(url, asset.url)
  }
  const fragment = structuredClone(design.fragment)
  // A longer replacement can exceed a row, serialized list, or document
  // limit. Never insert a silently shortened URL or a partially repaired list.
  try {
    visit(fragment, design.components, url => replacements.get(url) ?? url)
    if (Buffer.byteLength(JSON.stringify(fragment.sections)) > MAX_DESIGN_BYTES ||
      !isDeepStrictEqual(validateBuilderDoc(fragment, 'submission'), fragment)) return { incompatibleImages: true }
  } catch {
    return { incompatibleImages: true }
  }
  return { ...design, fragment }
}
