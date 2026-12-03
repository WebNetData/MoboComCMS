export const SECURE_REQUEST_KINDS = ['CODE', 'TEXT', 'DOCUMENT'] as const
export type SecureRequestKind = typeof SECURE_REQUEST_KINDS[number]
export const SECURE_REQUEST_STATUSES = ['OPEN', 'ANSWERED', 'CONSUMED', 'CANCELLED'] as const
export type SecureRequestStatus = typeof SECURE_REQUEST_STATUSES[number]

export const SECURE_DOCUMENT_MAX_BYTES = 2 * 1024 * 1024
export const SECURE_DOCUMENT_MAX_VERSIONS = 3
export const SECURE_DOCUMENT_REASONS = {
  ILLEGIBLE: 'مدرک خوانا نیست',
  INCOMPLETE: 'بخشی از مدرک ناقص است',
  WRONG_DOCUMENT: 'مدرک موردنیاز ارسال نشده است',
} as const
export type SecureDocumentReason = keyof typeof SECURE_DOCUMENT_REASONS
export type SecureDocumentView = {
  id: number
  version: number
  format: string
  status: string
  correction: SecureDocumentReason | null
}

export type SecureRequestView = {
  lineId?: number
  lineLabel?: string
  id: number
  label: string
  kind: SecureRequestKind
  status: SecureRequestStatus
  expiresAt: string
  documents?: SecureDocumentView[]
}

export const MAX_SECURE_REQUESTS = 3
export const SECURE_REQUEST_TTL: Record<SecureRequestKind, number> = { CODE: 5, TEXT: 30, DOCUMENT: 24 * 60 }
export const MAX_SECURE_REQUEST_LABEL = 100
export const MAX_SECURE_REQUEST_VALUE = 1000

export class SecureRequestInputError extends Error {
  constructor(message: string, readonly status = 400, readonly code = 'SECURE_REQUEST') { super(message) }
}

const clean = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max)

export function parseSecureRequest(input: { requestKey?: unknown; label?: unknown; kind?: unknown; minutes?: unknown }, now = new Date()) {
  const requestKey = typeof input.requestKey === 'string' ? input.requestKey.toLowerCase() : ''
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestKey)) throw new SecureRequestInputError('شناسهٔ درخواست معتبر نیست')
  if (!SECURE_REQUEST_KINDS.includes(input.kind as SecureRequestKind)) throw new SecureRequestInputError('نوع اطلاعات درخواستی معتبر نیست')
  const kind = input.kind as SecureRequestKind
  const label = clean(input.label, MAX_SECURE_REQUEST_LABEL)
  if (!label) throw new SecureRequestInputError('عنوان اطلاعات موردنیاز را بنویسید')
  const max = SECURE_REQUEST_TTL[kind]
  const rawMinutes = input.minutes === undefined ? max : Number(input.minutes)
  if (!Number.isInteger(rawMinutes) || rawMinutes < 1 || rawMinutes > max) throw new SecureRequestInputError(`مهلت این درخواست باید بین ۱ تا ${max.toLocaleString('fa-IR')} دقیقه باشد`)
  return { requestKey, label, kind, minutes: rawMinutes, expiresAt: new Date(now.getTime() + rawMinutes * 60_000) }
}

export function parseSecureAnswer(input: unknown) {
  if (typeof input !== 'string' || input.length > MAX_SECURE_REQUEST_VALUE) throw new SecureRequestInputError('پاسخ بیش از حد طولانی است')
  const value = input.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
  if (!value.trim()) throw new SecureRequestInputError('پاسخ را وارد کنید')
  return value
}

export const secureRequestView = (row: { lineId?: number | null; lineLabel?: string; id: number; label: string; kind: string; status: string; expiresAt: Date }): SecureRequestView => ({
  ...(row.lineId ? { lineId: row.lineId, ...(row.lineLabel ? { lineLabel: row.lineLabel } : {}) } : {}),
  id: row.id,
  label: row.label,
  kind: SECURE_REQUEST_KINDS.includes(row.kind as SecureRequestKind) ? row.kind as SecureRequestKind : 'TEXT',
  status: SECURE_REQUEST_STATUSES.includes(row.status as SecureRequestStatus) ? row.status as SecureRequestStatus : 'CANCELLED',
  expiresAt: row.expiresAt.toISOString(),
})
