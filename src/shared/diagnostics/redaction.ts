const MAX_SOURCE = 8192
const HTTP_METHOD = /^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|CONNECT|TRACE)\s+/
const PRIVATE_ROUTE = /^\/(?:dl|s|receipt(?:\/store)?|shared-cart|quote|api\/(?:sub|happ\/sub|cart\/share|store\/quotations|newsletter\/[oc]))(?=\/)/
const ROUTE_PARAMETER = /^(?:\[[a-z][a-z\d_-]*\]|\[\.{3}[a-z][a-z\d_-]*\]|\[\[\.{3}[a-z][a-z\d_-]*\]\])$/i
const SAFE_SEGMENT = /^[a-z\d._~-]{1,31}$/i
const PATH_MARKER = /^:(?:id|value)$/

/** Strip the authority and request-specific data from a diagnostic route. */
export function redactDiagnosticPath(value: string) {
  const source = value.slice(0, MAX_SOURCE).trim()
  const method = HTTP_METHOD.exec(source)?.[0] ?? ''
  let path = source.slice(method.length)
  if (/^(?:[a-z][a-z\d+.-]*:)?\/\//i.test(path)) {
    try { path = new URL(path, 'https://diagnostic.invalid').pathname }
    catch { return '' }
  }
  path = path.split(/[?#]/, 1)[0]
  if (!path.startsWith('/')) return ''
  const privateRoute = PRIVATE_ROUTE.exec(path)?.[0]
  if (privateRoute && !ROUTE_PARAMETER.test(path.slice(privateRoute.length + 1).split('/', 1)[0])) {
    path = privateRoute + '/:value'
  }
  return (method && method.trim() + ' ') + path.split('/').map(segment => {
    if (!segment || ROUTE_PARAMETER.test(segment) || PATH_MARKER.test(segment)) return segment
    if (/^\d+$/.test(segment)) return ':id'
    if (SAFE_SEGMENT.test(segment) && segment !== '.' && segment !== '..') return segment
    return ':value'
  }).join('/').slice(0, 200 - (method ? method.trim().length + 1 : 0))
}

/** Retain diagnostic text while masking common embedded credentials and contact data. */
export function redactDiagnosticText(value: string, limit = 500) {
  return value.slice(0, MAX_SOURCE)
    .replace(/\b[a-z][a-z\d+.-]*:\/\/[^\s"'\x60<>]+|(?<![\w/])\/\/[^\s/"'\x60<>][^\s"'\x60<>]*/gi, '<url>')
    .replace(/(^|[\s("'\x60:=])(\/[^\s"'\x60<>]+)/g, (_, before: string, path: string) => before + redactDiagnosticPath(path))
    .replace(/\b((?:proxy[-_ ]?)?authorization|(?:set[-_ ]?)?cookie)["']?\s*[:=]\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\r\n]*)/gi, '$1=<redacted>')
    .replace(/\b(bearer|basic)\s+(?:<redacted>|[a-z\d+/_~.-]+={0,2})/gi, '$1=<redacted>')
    .replace(/\b((?:x[-_ ]?)?api[-_ ]?key|private[-_ ]?key|(?:access|refresh|session|id)[-_ ]?token|client[-_ ]?secret|token|key|secret|password|passwd|session|credential|otp)["']?\s*[:=]\s*(?:<redacted>|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,;}\]<>]+)/gi, '$1=<redacted>')
    .replace(/\b(token|key|secret|password|session)\s+(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,;}\]<>]+)/gi, '$1=<redacted>')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '<email>')
    .replace(/(?<![0-9۰-۹٠-٩])(?:(?:\+?|00)(?:98|۹۸|٩٨)|[0۰٠])?[9۹٩][0-9۰-۹٠-٩]{9}(?![0-9۰-۹٠-٩])/g, '<phone>')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '<ip>')
    .replace(/(?<![\da-f:])(?:[\da-f]{1,4}:){0,7}[\da-f]{0,4}::(?:[\da-f]{1,4}(?::[\da-f]{1,4}){0,6})?(?![\da-f:])|(?<![\da-f:])(?:[\da-f]{1,4}:){7}[\da-f]{1,4}(?![\da-f:])/gi, '<ip>')
    .replace(/\b[a-z\d_-]{32,}\b/gi, '<secret>')
    .slice(0, limit)
}
