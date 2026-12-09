import { isPlatformRequestId, type PlatformReceipt } from './platform-commerce'
import { parsePurchaseFilters } from './platform-purchases'

export type PlatformHistory = {
  rows: PlatformReceipt[]
  total: number
  page: number
  pageSize: 25
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value)
  return actual.length === keys.length && keys.every(key => actual.includes(key))
}

function parseTimestamp(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) || value.startsWith('0000-')) {
    throw new Error(`Invalid ${field}`)
  }
  const date = new Date(value)
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) throw new Error(`Invalid ${field}`)
  return value
}

function parseReceipt(value: unknown): PlatformReceipt {
  if (!isRecord(value) || !exactKeys(value, ['id', 'requestId', 'operation', 'licenseId', 'months', 'priceMinor', 'currency', 'entitlementUntil', 'createdAt', 'repeated'])) {
    throw new Error('Invalid platform receipt')
  }
  if (typeof value.id !== 'number' || !Number.isInteger(value.id) || value.id < 1 || value.id > 2147483647) throw new Error('Invalid receipt id')
  if (!isPlatformRequestId(value.requestId)) throw new Error('Invalid receipt requestId')
  if (value.operation !== 'BUY' && value.operation !== 'RENEW') throw new Error('Invalid receipt operation')
  if (typeof value.licenseId !== 'number' || !Number.isInteger(value.licenseId) || value.licenseId < 1 || value.licenseId > 2147483647) throw new Error('Invalid receipt licenseId')
  if (value.months !== 1 && value.months !== 12) throw new Error('Invalid receipt months')
  if (typeof value.priceMinor !== 'string' || value.priceMinor.length > 15 || value.priceMinor.trim() !== value.priceMinor || !/^[1-9]\d*$/.test(value.priceMinor) || BigInt(value.priceMinor) > 900719925474099n) throw new Error('Invalid receipt price')
  if (value.currency !== 'IRT' || value.repeated !== false) throw new Error('Invalid receipt fields')
  return {
    id: value.id,
    requestId: value.requestId,
    operation: value.operation,
    licenseId: value.licenseId,
    months: value.months,
    priceMinor: value.priceMinor,
    currency: 'IRT',
    entitlementUntil: parseTimestamp(value.entitlementUntil, 'entitlementUntil'),
    createdAt: parseTimestamp(value.createdAt, 'createdAt'),
    repeated: false,
  }
}

export function parsePlatformHistoryQuery(input: unknown): { page: number } {
  if (input === null || input === undefined) return { page: 1 }
  if (!isRecord(input) || Object.keys(input).some(key => key !== 'page')) throw new Error('Invalid platform history query')
  if (!('page' in input) || input.page === null || input.page === undefined) return { page: 1 }
  if (input.page === '' || Array.isArray(input.page)) throw new Error('Invalid page')
  return { page: parsePurchaseFilters({ page: input.page }).page }
}

export function parsePlatformHistoryResponse(input: unknown, expectedPage?: number): PlatformHistory {
  if (!isRecord(input) || !exactKeys(input, ['rows', 'total', 'page', 'pageSize']) || !Array.isArray(input.rows)) throw new Error('Invalid platform history')
  if (input.rows.length > 25 || typeof input.total !== 'number' || !Number.isSafeInteger(input.total) || input.total < 0 || typeof input.page !== 'number' || !Number.isInteger(input.page) || input.page < 1 || input.page > 10000 || input.pageSize !== 25 || input.rows.length > input.total) throw new Error('Invalid platform history metadata')
  const rows = input.rows.map(parseReceipt)
  if (expectedPage !== undefined && input.page !== expectedPage) throw new Error('Invalid platform history page')
  for (let index = 1; index < rows.length; index++) if (rows[index - 1].id <= rows[index].id) throw new Error('Invalid platform history ordering')
  if (rows.length !== Math.max(0, Math.min(25, input.total - (input.page - 1) * 25))) throw new Error('Invalid platform history page')
  return { rows, total: input.total, page: input.page, pageSize: 25 }
}
