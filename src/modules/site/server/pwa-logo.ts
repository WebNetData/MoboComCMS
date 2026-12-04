import { open, realpath } from 'node:fs/promises'
import path from 'node:path'
import { publicImageBytes } from '@/modules/media/server/library'

// Keep the same size allowance as the branding image uploader.
const MAX_LOGO_BYTES = 15 * 1024 * 1024

/** Existing installations can point the site logo at a static public image. */
async function staticLogo(pathname: string) {
  const parts = pathname.slice(1).split('/').map(decodeURIComponent)
  if (parts.some((part) => !part || part.startsWith('.') || /[\u0000-\u001f\\/]/.test(part)) ||
      !/\.(?:png|jpe?g|webp|svg|gif|avif|ico)$/i.test(parts.at(-1) || '')) throw new Error('Public image required')
  const root = await realpath(path.join(process.cwd(), 'public'))
  const file = await realpath(path.join(root, ...parts))
  if (!file.startsWith(root + path.sep)) throw new Error('Public image required')
  const handle = await open(file, 'r')
  try {
    const stat = await handle.stat()
    if (!stat.isFile() || stat.size > MAX_LOGO_BYTES) throw new Error('Public logo unavailable')
    const bytes = Buffer.alloc(stat.size)
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)
    return bytes.subarray(0, bytesRead)
  } finally { await handle.close() }
}

export async function readPwaLogo(raw: string, base: string): Promise<Uint8Array> {
  if (!/^(?:\/(?!\/)|https?:\/\/)/i.test(raw)) throw new Error('Public image required')
  const url = new URL(raw, base)
  if (url.username || url.password) throw new Error('Public image required')
  const options = { maxBytes: MAX_LOGO_BYTES, timeoutMs: 8000 }
  if (url.origin !== new URL(base).origin || /^\/(?:api\/media\/(?:covers|transfers)|files)\//i.test(url.pathname)) {
    return publicImageBytes(url.href, base, options)
  }
  return staticLogo(url.pathname)
}
