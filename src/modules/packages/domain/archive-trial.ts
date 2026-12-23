import { fileFor, type PackageManifest } from './format'
import { renderPlaceholders, sanitizePackageCss, sanitizePackageHtml } from './sanitize'

export type ArchiveTrialLocale = 'fa' | 'en'
export type ArchiveTrial = {
  locale: ArchiveTrialLocale
  targets: { kind: 'page' | 'slot'; id: string; label: string; path: string }[]
  html: Record<string, string>
  css: string
}

const maxBytes = 256 * 1024
const maxTemplateLength = 32_000

/** An offline sample of the archive's page and slot contributions. */
export function archiveTrial(manifest: PackageManifest, read: (path: string) => string, locale: ArchiveTrialLocale): ArchiveTrial | 'too-large' | null {
  if (manifest.runtime !== 'declarative') return null
  const targets: ArchiveTrial['targets'] = (manifest.pages ?? []).map(page => ({
    kind: 'page', id: page.slug, label: page.title[locale], path: fileFor(page.file, locale),
  }))
  for (const [slot, file] of Object.entries(manifest.slots ?? {})) {
    if (file) targets.push({ kind: 'slot', id: slot, label: slot, path: fileFor(file, locale) })
  }
  if (!targets.length) return null

  const styles = (manifest.styles ?? []).map(read)
  if (styles.reduce((total, source) => total + Buffer.byteLength(source) + 1, 0) > maxBytes) return 'too-large'
  const css = styles.map(source => sanitizePackageCss(source, '/')).join('\n')
  let bytes = Buffer.byteLength(css)
  const settings = Object.fromEntries((manifest.settings ?? []).map(field => [field.key, field.default?.slice(0, 160) ?? '']))
  const html: Record<string, string> = {}
  for (const path of new Set(targets.map(target => target.path))) {
    const source = read(path)
    if (source.length > maxTemplateLength) return 'too-large'
    const markup = renderPlaceholders(source, { brand: 'MoboCom', locale, settings })
    if (Buffer.byteLength(markup) > maxBytes - bytes) return 'too-large'
    html[path] = sanitizePackageHtml(markup, '/', { disableLinks: true })
    bytes += Buffer.byteLength(html[path])
    if (bytes > maxBytes) return 'too-large'
  }
  return { locale, targets, html, css }
}
