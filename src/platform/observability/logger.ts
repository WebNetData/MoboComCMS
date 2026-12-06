import { recordError } from '@/platform/observability/metrics'
import { redactDiagnosticPath, redactDiagnosticText } from '@/shared/diagnostics/redaction'

const REDACT = /password|passwd|secret|token|authorization|cookie|credential|api[-_ ]?key|private[-_ ]?key|(?:^|[-_])otp(?:$|[-_])|^session$/i
const ERROR_NAMES = new Set([
  'AbortError', 'AggregateError', 'Error', 'FetchError', 'RangeError', 'ReferenceError',
  'SyntaxError', 'TimeoutError', 'TypeError', 'URIError',
  'PrismaClientInitializationError', 'PrismaClientKnownRequestError',
  'PrismaClientRustPanicError', 'PrismaClientUnknownRequestError', 'PrismaClientValidationError',
])
const ERROR_CODES = /^(?:P[12]\d{3}|EACCES|EADDRINUSE|ECONNREFUSED|ECONNRESET|EHOSTUNREACH|EAI_AGAIN|ENOENT|ENOSPC|ENOMEM|ENETUNREACH|ENOTFOUND|EPERM|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT)$/
const ERROR_HINTS = [
  [/Failed to find Server Action/i, 'Failed to find Server Action'],
  [/ChunkLoadError|Loading chunk/i, 'ChunkLoadError'],
  [/Cannot read propert/i, 'Cannot read property'],
  [/connection pool/i, 'Database connection pool'],
  [/fetch failed/i, 'Fetch failed'],
] as const

function safeError(error: Error) {
  const name = ERROR_NAMES.has(error.name) ? error.name : 'Error'
  const code = (error as Error & { code?: unknown }).code
  const message = typeof error.message === 'string' ? error.message.slice(0, 500) : ''
  const knownCode = typeof code === 'string' && ERROR_CODES.test(code)
    ? code
    : message.match(/\bP[12]\d{3}\b/)?.[0]
  const hint = ERROR_HINTS.find(([pattern]) => pattern.test(message))?.[1]
  return { name, ...(knownCode && { code: knownCode }), ...(hint && { message: hint }) }
}

function safeValue(value: unknown, depth = 0, field = ''): unknown {
  if (depth > 5) return '[max-depth]'
  if (value instanceof Error) return safeError(value)
  if (typeof value === 'bigint') return value.toString()
  if (value && typeof value === 'object' && /^error$/i.test(field)) return { name: 'Error' }
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => safeValue(item, depth + 1))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).slice(0, 50).map(([key, item]) =>
      [key, REDACT.test(key) ? '[redacted]' : safeValue(item, depth + 1, key)]))
  }
  if (typeof value === 'string') {
    if (/^(?:path|routePath|pathname)$/i.test(field)) return redactDiagnosticPath(value)
    if (field === 'requestId' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value)) return value
    return redactDiagnosticText(value, 2000)
  }
  return value
}

export function requestIdFrom(headers: Headers | { get(name: string): string | null | undefined }) {
  return headers.get('x-request-id')?.trim() || 'unknown'
}

export function logEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  fields: Record<string, unknown> = {},
) {
  const safeFields = safeValue(fields) as Record<string, unknown>
  const category = redactDiagnosticText(event, 120)
  const record = JSON.stringify({
    ...safeFields,
    ts: new Date().toISOString(),
    level,
    event: category,
  })
  if (level === 'error') {
    const error = safeFields.error
    const detail = error && typeof error === 'object'
      ? Object.values(error).filter((value) => typeof value === 'string').join(' ')
      : error
    const message = detail ?? safeFields.message
    recordError(category, typeof message === 'string' ? message : '', typeof safeFields.path === 'string' ? safeFields.path : '')
    console.error(record)
  } else if (level === 'warn') console.warn(record)
  else console.info(record)
}
