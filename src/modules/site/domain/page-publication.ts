export function readPagePublicationFilter(params: URLSearchParams) {
  const query = params.get('draftQuery')?.trim() ?? ''
  const page = Number(params.get('draftPage') ?? 1)
  if (query.length > 100 || /[\u0000-\u001f]/.test(query) || !Number.isSafeInteger(page) || page < 1 || page > 1000) return null
  return { query, page }
}

/** Render canonical first-party images through the local media route. */
export function publicationPreviewImage(value: string, canonical: string): string | null {
  if (!value || !canonical) return null
  try {
    const base = new URL(canonical)
    const image = new URL(value, base)
    if (!['https:', 'http:'].includes(image.protocol) || image.origin !== base.origin || image.username || image.password || image.search || image.hash) return null
    const path = image.pathname
    return path === '/og.png' || /^\/api\/media\/covers\/[a-z\d][a-z\d_.-]{0,179}\.(png|jpe?g|webp|avif|gif)$/i.test(path) ? path : null
  } catch { return null }
}

export function publicationFindingGroup(key: string) {
  if (key.startsWith('link-')) return 'links'
  if (key.startsWith('image-')) return 'images'
  if (key.startsWith('title-') || key.startsWith('description-')) return 'metadata'
  return 'review'
}
