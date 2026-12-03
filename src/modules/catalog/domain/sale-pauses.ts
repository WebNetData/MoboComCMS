export type SalePause = { variantId: number | null; notice: string; until: string | null }

export class SalePauseError extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}

export const MAX_SALE_PAUSES = 201

const validId = (id: unknown): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= 2_147_483_647
const cleanNotice = (notice: string) => notice.replace(/[<>\u0000-\u001f\u007f]/g, ' ').trim()
const canonicalDate = (value: string) => {
  const parsed = new Date(value)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value
}

export function readSalePauses(value: string): SalePause[] {
  let rows: unknown
  try { rows = JSON.parse(value) } catch { rows = null }
  if (!Array.isArray(rows) || rows.length > MAX_SALE_PAUSES) throw new SalePauseError('وضعیت فروش این محصول در دسترس نیست', 503)
  const seen = new Set<number | null>()
  for (const row of rows) {
    if (!row || (row.variantId !== null && !validId(row.variantId)) || seen.has(row.variantId)
      || typeof row.notice !== 'string' || row.notice.length > 240 || !row.notice || cleanNotice(row.notice) !== row.notice
      || (row.until !== null && (typeof row.until !== 'string' || !canonicalDate(row.until)))) {
      throw new SalePauseError('وضعیت فروش این محصول در دسترس نیست', 503)
    }
    seen.add(row.variantId)
  }
  return rows.map(({ variantId, notice, until }) => ({ variantId, notice, until }))
}

export function activeSalePause(rules: readonly SalePause[], variantId: number | null, now: number): SalePause | undefined {
  const active = (row: SalePause) => row.until === null || Date.parse(row.until) > now
  return rules.find(row => row.variantId === null && active(row))
    || rules.find(row => row.variantId === variantId && active(row))
}

export function parseSalePauseChange(input: Record<string, unknown>, now: number) {
  const { action, variantId, expected } = input
  if ((action !== 'pause' && action !== 'resume') || (variantId !== null && !validId(variantId))
    || typeof expected !== 'string' || !/^[0-9a-f]{64}$/.test(expected)) {
    throw new SalePauseError('درخواست یا نسخهٔ تنظیم فروش معتبر نیست')
  }
  if (action === 'resume') return { variantId, expected, pause: null }
  const notice = typeof input.notice === 'string' ? cleanNotice(input.notice) : ''
  if (!notice || notice.length > 240) throw new SalePauseError('پیام مشتری باید بین ۱ تا ۲۴۰ نویسه باشد')
  const until = input.until ?? null
  if (until !== null && (typeof until !== 'string' || !canonicalDate(until) || Date.parse(until) <= now || Date.parse(until) > now + 180 * 86400_000)) {
    throw new SalePauseError('زمان پایان باید تا ۱۸۰ روز آینده باشد')
  }
  return { variantId, expected, pause: { variantId, notice, until } satisfies SalePause }
}
