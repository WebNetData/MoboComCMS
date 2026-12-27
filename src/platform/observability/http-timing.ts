import { subscribe } from 'node:diagnostics_channel'
import type { IncomingMessage, ServerResponse } from 'node:http'

// Keep only fixed route groups. URLs, query strings, account IDs and request bodies
// never enter the sample buffer. Older builds can be compared from an admin snapshot.
const groups = new Set(['account', 'admin', 'analytics', 'auth', 'blog', 'cart', 'checkout', 'cinema', 'community',
  'dashboard', 'engage', 'extensions', 'forms', 'forum', 'games', 'journal', 'library', 'login', 'media',
  'music', 'pay', 'products', 'search', 'software', 'store', 'support', 'v1', 'v2'])
type Sample = { ms: number; failed: boolean }
type Bucket = { samples: Sample[]; cursor: number }
const state = globalThis as typeof globalThis & { mobocomHttpTimings?: Map<string, Bucket>; mobocomTimingStarted?: boolean }
const buckets = state.mobocomHttpTimings ??= new Map<string, Bucket>()
const LIMIT = 128

export function timingGroup(url: string) {
  const parts = url.split(/[?#]/, 1)[0].split('/', 4)
  if (parts[0] !== '' || parts[1] === '_next') return null
  const api = parts[1] === 'api'
  const section = parts[api ? 2 : 1] || ''
  return (api ? '/api/' : '/') + (groups.has(section) ? section : section || api ? '…' : '')
}

export function recordHttpTiming(group: string, ms: number, status: number) {
  const batch = buckets.get(group) ?? { samples: [], cursor: 0 }
  batch.samples[batch.cursor] = { ms: Math.round(ms), failed: status >= 500 }
  batch.cursor = (batch.cursor + 1) % LIMIT
  buckets.set(group, batch)
}

export function httpTimingSnapshot() {
  return [...buckets].map(([group, { samples }]) => {
    const times = samples.map(s => s.ms).sort((a, b) => a - b)
    return { group, count: times.length, p95: times[Math.ceil(times.length * 0.95) - 1], failures: samples.filter(s => s.failed).length }
  }).sort((a, b) => b.p95 - a.p95)
}

type Event = { request: IncomingMessage; response: ServerResponse }

export function startHttpTiming() {
  if (state.mobocomTimingStarted) return
  state.mobocomTimingStarted = true
  const running = new WeakMap<IncomingMessage, { group: string; start: number }>()
  subscribe('http.server.request.start', message => {
    const { request } = message as Event
    const group = timingGroup(request.url || '')
    if (!group || request.headers['next-router-prefetch'] || request.headers.purpose === 'prefetch') return
    if (!group.startsWith('/api/') && !request.headers.accept?.includes('text/html')) return
    running.set(request, { group, start: performance.now() })
  })
  subscribe('http.server.response.finish', message => {
    const { request, response } = message as Event
    const sample = running.get(request)
    if (!sample) return
    running.delete(request)
    recordHttpTiming(sample.group, performance.now() - sample.start, response.statusCode)
  })
}
