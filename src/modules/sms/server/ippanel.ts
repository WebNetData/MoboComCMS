// IPPanel Edge API (https://edge.ippanel.com/v1). Authorization header is the
// raw API key from "User panel → Developers → Access keys". Responses are
// { data, meta: { status, message, message_code } }.

const BASE_URL = 'https://edge.ippanel.com/v1'
const TIMEOUT_MS = 15_000

export interface IppanelResult { ok: boolean; id: string; error: string; unknown?: boolean }

type Envelope = { data?: { message_outbox_ids?: number[]; credit?: number; pattern_status?: string; variable?: { name?: unknown }[] } | null; meta?: { status?: boolean; message?: string; message_code?: unknown } }

async function call(apiKey: string, path: string, init: { method: 'GET' | 'POST'; body?: unknown }): Promise<{ ok: boolean; body: Envelope | null; error: string; unknown?: boolean }> {
  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: init.method,
      headers: { Authorization: apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
      redirect: 'error',
    })
  } catch {
    return { ok: false, body: null, error: 'اتصال به IPPanel برقرار نشد', unknown: true }
  }
  const body = await response.json().catch(() => null) as Envelope | null
  const ok = response.ok && body?.meta?.status === true
  // Provider prose/errors can echo credentials, phone numbers and OTP values. Retain only its bounded stable code.
  const code = typeof body?.meta?.message_code === 'string' && /^\d{3}-\d{1,6}$/.test(body.meta.message_code) ? ` · code ${body.meta.message_code}` : ''
  return { ok, body, error: ok ? '' : `IPPanel HTTP ${response.status}${code}`, unknown: response.status >= 500 || (!ok && body?.meta?.status !== false && !(response.status >= 400 && response.status < 500 && body?.meta)) }
}

/** Fixed provider endpoint; returns configuration metadata only, never raw provider prose or account details. */
export async function inspectPattern(apiKey: string, code: string): Promise<{ ok: boolean; code: string; status: string; parameters: string[]; error: string }> {
  if (!/^[\w-]{1,60}$/.test(code)) return { ok: false, code: '', status: 'unknown', parameters: [], error: 'کد پترن معتبر نیست' }
  const res = await call(apiKey, `/api/patterns/${encodeURIComponent(code)}`, { method: 'GET' })
  const data = res.body?.data
  if (!res.ok) return { ok: false, code, status: 'unknown', parameters: [], error: res.error }
  const variables = data?.variable
  if (!Array.isArray(variables) || variables.length > 20 || variables.some(item => !item || typeof item.name !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(item.name))) return { ok: false, code, status: 'unknown', parameters: [], error: 'ساختار متغیرهای پترن IPPanel قابل استفاده نیست' }
  const parameters = variables.map(item => item.name as string)
  if (new Set(parameters).size !== parameters.length) return { ok: false, code, status: 'unknown', parameters: [], error: 'متغیر تکراری در پترن IPPanel' }
  const status = ['active', 'inactive', 'pending', 'rejected'].includes(String(data?.pattern_status)) ? String(data?.pattern_status) : 'unknown'
  return { ok: true, code, status, parameters, error: '' }
}

const outboxId = (body: Envelope | null) => {
  const id = body?.data?.message_outbox_ids?.[0]
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? String(id) : ''
}

/** Plain text ("webservice") message to one or more recipients. */
export async function sendText(apiKey: string, from: string, recipients: string[], message: string): Promise<IppanelResult> {
  const res = await call(apiKey, '/api/send', { method: 'POST', body: { sending_type: 'webservice', from_number: from, message, params: { recipients } } })
  const id = outboxId(res.body)
  return { ok: res.ok && !!id, id, error: res.error || (id ? '' : 'IPPanel acknowledgement missing'), unknown: res.unknown || (res.ok && !id) }
}

/** Approved pattern to a single recipient (delivered fast, not queued for review). */
export async function sendPattern(apiKey: string, from: string, recipient: string, code: string, params: Record<string, string>): Promise<IppanelResult> {
  const res = await call(apiKey, '/api/send', { method: 'POST', body: { sending_type: 'pattern', from_number: from, code, recipients: [recipient], params } })
  const id = outboxId(res.body)
  return { ok: res.ok && !!id, id, error: res.error || (id ? '' : 'IPPanel acknowledgement missing'), unknown: res.unknown || (res.ok && !id) }
}

/** Account credit (Rial), used by the admin "test connection" button. */
export async function credit(apiKey: string): Promise<{ ok: boolean; credit: number; error: string }> {
  const res = await call(apiKey, '/api/payment/credit/mine', { method: 'GET' })
  return { ok: res.ok, credit: Number(res.body?.data?.credit) || 0, error: res.error }
}
