import { DomUtils, parseDocument } from 'htmlparser2'
import { editionAuditSampleSize, isHostingPlanReference, validMarkupPath, type ScheduledMarkupSection, type EditionMarkupSample } from './edition-audit'
import { inspectEditionStructuredData, type StructuredDataFinding } from './edition-structured-data'

export type MarkupFinding = {
  code: 'canonical' | 'alternate' | 'unexpected' | 'outside-head' | 'redirect' | 'unavailable' | 'size' | StructuredDataFinding
  language?: string
}
export type MarkupResult = { path: string; findings: MarkupFinding[] }
const maxBytes = 2 * 1024 * 1024

/** Read emitted metadata without attaching the returned document to the browser page. */
export function inspectEditionMarkup(html: string, path: string, alternatePaths: Record<string, string> | null, publicOrigin: string, section?: ScheduledMarkupSection): MarkupFinding[] {
  const { children } = parseDocument(html)
  const findings: MarkupFinding[] = []
  const byLanguage = new Map<string, string[]>()
  const canonical: string[] = []
  const inHead = new Set(DomUtils.getElementsByTagName('head', children, true)
    .flatMap(head => DomUtils.getElementsByTagName('link', head.children, true)))
  let outsideHead = false
  for (const link of DomUtils.getElementsByTagName('link', children, true)) {
    const rel = (link.attribs.rel || '').toLowerCase().split(/\s+/)
    const language = link.attribs.hreflang?.trim().toLowerCase()
    if (rel.includes('canonical')) canonical.push(link.attribs.href || '')
    else if (alternatePaths && rel.includes('alternate') && language) {
      const values = byLanguage.get(language) ?? []
      values.push(link.attribs.href || '')
      byLanguage.set(language, values)
    } else continue
    if (!inHead.has(link)) outsideHead = true
  }
  const matches = (values: string[] | undefined, target: string) => {
    if (values?.length !== 1) return false
    const absolute = new URL(target, publicOrigin)
    // Next's metadata resolver emits the bare origin for a root URL. Both
    // forms identify the same absolute document, including its canonical.
    return values[0] === absolute.href || (absolute.pathname === '/' && !absolute.search && !absolute.hash && values[0] === absolute.origin)
  }
  if (!matches(canonical, path)) findings.push({ code: 'canonical' })
  for (const [language, target] of Object.entries(alternatePaths ?? {})) {
    const key = language.toLowerCase()
    if (!matches(byLanguage.get(key), target)) findings.push({ code: 'alternate', language })
    byLanguage.delete(key)
  }
  if (byLanguage.size) findings.push({ code: 'unexpected' })
  if (outsideHead) findings.push({ code: 'outside-head' })
  if (section) {
    const scripts = DomUtils.getElementsByTagName('script', children, true)
      .filter(script => script.attribs.type?.trim().toLowerCase() === 'application/ld+json')
      .map(script => DomUtils.textContent(script))
    for (const code of inspectEditionStructuredData(scripts, section, path, alternatePaths ?? {}, publicOrigin)) findings.push({ code })
  }
  return findings
}

export async function readSeoHtml(response: Response): Promise<string | null> {
  const stream = response.body?.getReader()
  if (!stream) return null
  const decoder = new TextDecoder()
  const parts: string[] = []
  let bytes = 0
  try {
    for (;;) {
      const { value, done } = await stream.read()
      if (done) return parts.join('') + decoder.decode()
      bytes += value.length
      if (bytes > maxBytes) {
        await stream.cancel()
        return null
      }
      parts.push(decoder.decode(value, { stream: true }))
    }
  } finally { stream.releaseLock() }
}

function publicationPaths(sample: EditionMarkupSample) {
  const alternates = Object.entries(sample.alternatePaths ?? {}).filter(([language, path]) =>
    !(sample.section === 'hosting-plan' && (language === 'fa' || language === 'x-default') && isHostingPlanReference(path)))
  const paths = [...new Set([sample.path, ...alternates.map(([, path]) => path)])]
  if (paths.length > 26 || !paths.every(path => validMarkupPath(path, sample.section))) throw new Error('Invalid public publication routes')
  return paths
}

type MarkupTarget = { path: string; sample: EditionMarkupSample }
type MarkupTransport = (path: string, init: RequestInit) => Promise<Response>
type ScanOptions = {
  onProgress?: (checked: number, total: number) => void
  read?: MarkupTransport
}

async function readMarkupTarget({ path, sample }: MarkupTarget, publicOrigin: string, signal: AbortSignal, read: MarkupTransport): Promise<MarkupResult> {
  try {
    const response = await read(path, {
      credentials: 'omit', mode: 'same-origin', redirect: 'manual', cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    })
    if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) {
      return { path, findings: [{ code: 'redirect' }] }
    }
    if (!response.ok || !response.headers.get('content-type')?.startsWith('text/html')) return { path, findings: [{ code: 'unavailable' }] }
    const html = await readSeoHtml(response)
    return { path, findings: html === null ? [{ code: 'size' }] : inspectEditionMarkup(html, path, sample.alternatePaths, publicOrigin, sample.section) }
  } catch {
    signal.throwIfAborted()
    return { path, findings: [{ code: 'unavailable' }] }
  }
}

async function scanMarkupTargets(targets: MarkupTarget[], publicOrigin: string, signal: AbortSignal, { onProgress, read = fetch }: ScanOptions = {}) {
  const results: MarkupResult[] = []
  onProgress?.(0, targets.length)
  for (let offset = 0; offset < targets.length; offset += 2) {
    signal.throwIfAborted()
    const batch = await Promise.all(targets.slice(offset, offset + 2).map(target => readMarkupTarget(target, publicOrigin, signal, read)))
    signal.throwIfAborted()
    results.push(...batch)
    onProgress?.(results.length, targets.length)
  }
  return results
}

export async function checkEditionMarkup(sample: EditionMarkupSample, publicOrigin: string, signal: AbortSignal): Promise<MarkupResult[]> {
  return scanMarkupTargets(publicationPaths(sample).map(path => ({ path, sample })), publicOrigin, signal)
}

/** Check the reported URL of every entry, including its outgoing hreflang. */
export async function checkEditionMarkupRange(samples: readonly EditionMarkupSample[], publicOrigin: string, signal: AbortSignal, options?: ScanOptions): Promise<MarkupResult[]> {
  if (samples.length > editionAuditSampleSize) throw new Error('Invalid publication sample size')
  signal.throwIfAborted()
  const byPath = new Map<string, MarkupTarget>()
  for (const sample of samples) {
    publicationPaths(sample)
    if (!byPath.has(sample.path)) byPath.set(sample.path, { path: sample.path, sample })
  }
  return scanMarkupTargets([...byPath.values()], publicOrigin, signal, options)
}
