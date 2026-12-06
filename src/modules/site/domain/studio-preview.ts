export const STUDIO_PREVIEW_HEADER = 'x-mobocom-studio-preview'

/** Recognize the normal frame navigation without granting any preview permissions. */
export function isStudioPreviewRequest(method: string, search: URLSearchParams, headers: Headers, host: string) {
  if (method !== 'GET' || search.get('preview') !== 'studio'
    || headers.get('sec-fetch-dest') !== 'iframe' || headers.get('sec-fetch-site') !== 'same-origin') return false
  const referrer = headers.get('referer')
  if (!referrer) return false
  try {
    const parent = new URL(referrer)
    return (parent.protocol === 'https:' || parent.protocol === 'http:')
      && parent.host.toLowerCase() === host.toLowerCase() && parent.pathname === '/admin/studio'
  } catch { return false }
}
