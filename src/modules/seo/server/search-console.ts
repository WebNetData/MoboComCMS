import { createPrivateKey, sign } from 'node:crypto'
import { siteBase } from '@/modules/site/server/seo'
import type { SearchConsoleMetrics, SearchConsoleResult } from '../domain/search-console'

const tokenUrl = 'https://oauth2.googleapis.com/token'
const queryBase = 'https://www.googleapis.com/webmasters/v3/sites/'
const scope = 'https://www.googleapis.com/auth/webmasters.readonly'
const dayMs = 86_400_000
const pacificDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
})

type Failure = Exclude<SearchConsoleResult, { status: 'ready' }>['status']
class SearchConsoleError extends Error {
  constructor(readonly status: Failure) { super(status) }
}

function propertyFor(origin: URL, value: string | undefined) {
  if (origin.protocol !== 'https:' || origin.username || origin.password) throw new SearchConsoleError('invalid-config')
  const prefix = origin.origin + '/'
  const property = value?.trim() || prefix
  if (property === prefix) return { property }
  const domain = /^sc-domain:([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/.exec(property)?.[1]
  if (!domain || (origin.hostname !== domain && !origin.hostname.endsWith('.' + domain))) throw new SearchConsoleError('invalid-config')
  const expression = '^' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return { property, dimensionFilterGroups: [{ groupType: 'and', filters: [{ dimension: 'page', operator: 'includingRegex', expression }] }] }
}

function assertionFor(raw: string, now: Date) {
  try {
    const account = JSON.parse(raw)
    if (account?.type !== 'service_account'
      || typeof account.client_email !== 'string'
      || !/^[a-z0-9._-]+@[a-z0-9.-]+\.gserviceaccount\.com$/i.test(account.client_email)
      || typeof account.private_key !== 'string') throw new Error('Invalid service account')
    const key = createPrivateKey(account.private_key)
    if (key.asymmetricKeyType !== 'rsa') throw new Error('Invalid key type')
    const issued = Math.floor(now.getTime() / 1000)
    const segment = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const claims = { iss: account.client_email, scope, aud: tokenUrl, iat: issued, exp: issued + 300 }
    const payload = segment({ alg: 'RS256', typ: 'JWT' }) + '.' + segment(claims)
    return payload + '.' + sign('RSA-SHA256', Buffer.from(payload), key).toString('base64url')
  } catch {
    throw new SearchConsoleError('invalid-config')
  }
}

async function requestJson(url: string, init: RequestInit, signal: AbortSignal) {
  const response = await fetch(url, { ...init, signal, redirect: 'error', credentials: 'omit', cache: 'no-store' })
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined)
    if (response.status === 429) throw new SearchConsoleError('rate-limited')
    if ([401, 403, 404].includes(response.status) || (url === tokenUrl && response.status === 400)) {
      throw new SearchConsoleError('access-denied')
    }
    throw new SearchConsoleError('unavailable')
  }
  return response.json() as Promise<unknown>
}

function metrics(value: unknown): SearchConsoleMetrics {
  const { clicks, impressions, ctr, position } = (value ?? {}) as Partial<SearchConsoleMetrics>
  if (typeof clicks !== 'number' || !Number.isFinite(clicks) || clicks < 0
    || typeof impressions !== 'number' || !Number.isFinite(impressions) || impressions < clicks
    || typeof ctr !== 'number' || !Number.isFinite(ctr) || ctr < 0 || ctr > 1
    || typeof position !== 'number' || !Number.isFinite(position) || position < 0) throw new SearchConsoleError('unavailable')
  return { clicks, impressions, ctr, position }
}

function rowsFrom(value: unknown, limit: number): unknown[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new SearchConsoleError('unavailable')
  if (!('rows' in value)) return []
  if (!Array.isArray(value.rows) || value.rows.length > limit) throw new SearchConsoleError('unavailable')
  return value.rows
}

function reportingDates(now: Date) {
  const parts = new Map(pacificDate.formatToParts(now).map(({ type, value }) => [type, value]))
  const today = Date.UTC(Number(parts.get('year')), Number(parts.get('month')) - 1, Number(parts.get('day')))
  const iso = (daysAgo: number) => new Date(today - daysAgo * dayMs).toISOString().slice(0, 10)
  return { startDate: iso(28), endDate: iso(1) }
}

/** The configured site's finalized Search Analytics data, without credentials in the result. */
export async function readSearchConsole(now = new Date()): Promise<SearchConsoleResult> {
  const raw = process.env.SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON?.trim()
  if (!raw) return { status: 'not-configured' }
  try {
    const { property, dimensionFilterGroups } = propertyFor(new URL(await siteBase()), process.env.SEARCH_CONSOLE_PROPERTY)
    const assertion = assertionFor(raw, now)
    const signal = AbortSignal.timeout(12_000)
    const token = await requestJson(tokenUrl, {
      method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    }, signal) as { access_token?: unknown; token_type?: unknown } | null
    if (token?.token_type !== 'Bearer' || typeof token.access_token !== 'string'
      || !/^[a-z0-9._~+\/=-]{1,4096}$/i.test(token.access_token)) throw new SearchConsoleError('unavailable')
    const url = queryBase + encodeURIComponent(property) + '/searchAnalytics/query'
    const dates = reportingDates(now)
    const query = (dimensions: string[], rowLimit: number) => requestJson(url, {
      method: 'POST', headers: { authorization: `Bearer ${token.access_token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ...dates, dimensions, rowLimit, type: 'web', dataState: 'final', dimensionFilterGroups }),
    }, signal)
    const [totalsResponse, dailyResponse] = await Promise.all([query([], 1), query(['date'], 28)])
    const [total] = rowsFrom(totalsResponse, 1)
    const seen = new Set<string>()
    const days = rowsFrom(dailyResponse, 28).map(row => {
      const keys = (row as { keys?: unknown } | null)?.keys
      const date = Array.isArray(keys) && keys.length === 1 ? keys[0] : null
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < dates.startDate
        || date > dates.endDate || seen.has(date)) throw new SearchConsoleError('unavailable')
      seen.add(date)
      return { date, ...metrics(row) }
    }).sort((a, b) => a.date.localeCompare(b.date))
    if (total === undefined && days.length) throw new SearchConsoleError('unavailable')
    return { status: 'ready', property, ...dates, totals: total === undefined ? null : metrics(total), days }
  } catch (error) {
    return { status: error instanceof SearchConsoleError ? error.status : 'unavailable' }
  }
}
