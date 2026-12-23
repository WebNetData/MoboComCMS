import { subscribe } from 'node:diagnostics_channel'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { isTranslationLocale } from '@/i18n/publication-languages'
import { normalizeTrackedPath } from '@/modules/analytics/domain/analytics'
import { PRIVATE_PATHS } from '@/modules/seo/domain/seo'
import { rateLimitHit } from '@/platform/http/rate-limit'
import { logEvent } from '@/platform/observability/logger'
import { recordServerMissingDocument } from './collect'

type HttpEvent = { request: IncomingMessage; response: ServerResponse }
const registry = globalThis as typeof globalThis & { mobocomMissingDocumentObserver?: boolean }

export function startMissingDocumentObserver() {
  if (registry.mobocomMissingDocumentObserver) return
  registry.mobocomMissingDocumentObserver = true
  const paths = new WeakMap<IncomingMessage, string>()

  subscribe('http.server.request.start', message => {
    const { request } = message as HttpEvent
    const headers = request.headers
    if (request.method !== 'GET' || headers.rsc || headers['next-router-prefetch']
      || headers['sec-purpose'] || headers.purpose === 'prefetch') return
    const path = normalizeTrackedPath(request.url)
    if (!path) return
    const endOfLocale = path.indexOf('/', 1)
    const locale = path.slice(1, endOfLocale)
    const scopedPath = endOfLocale > 0 && (locale === 'fa' || isTranslationLocale(locale)) ? path.slice(endOfLocale) : path
    if ((scopedPath !== path && !normalizeTrackedPath(scopedPath)) || PRIVATE_PATHS.some(prefix => {
      const base = prefix.replace(/\/$/, '')
      return scopedPath === base || scopedPath.startsWith(base + '/')
    })) return
    paths.set(request, path)
  })

  subscribe('http.server.response.finish', message => {
    const { request, response } = message as HttpEvent
    const path = paths.get(request)
    paths.delete(request)
    if (!path || response.statusCode !== 404 || !/^text\/html\b/i.test(String(response.getHeader('content-type') || ''))) return
    if (!rateLimitHit('analytics:server-missing-documents', 600).ok) return
    void recordServerMissingDocument(path).catch(error => {
      logEvent('warn', 'analytics.collection_failed', { phase: 'server-missing-document', errorName: error instanceof Error ? error.name : 'unknown' })
    })
  })
}
