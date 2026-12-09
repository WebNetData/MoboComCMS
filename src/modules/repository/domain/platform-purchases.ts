import type { PlatformReceipt } from './platform-commerce';
import { isPlatformRequestId } from './platform-commerce';

export type PlatformPurchaseRow = Omit<PlatformReceipt, 'repeated'> & {
  userId: number;
  expectedUntil: string | null;
  walletTxId: number;
  proof: 'MATCH' | 'MISMATCH';
  currentLicense: {
    status: string;
    entitlementUntil: string | null;
  };
};

export type PlatformPurchaseList = {
  rows: PlatformPurchaseRow[];
  total: number;
  page: number;
  pageSize: 25;
};

export type PlatformPurchaseCheck =
  | {
      outcome: 'RECORDED';
      userId: number;
      requestId: string;
      receipt: PlatformPurchaseRow;
    }
  | {
      outcome: 'LEDGER_ONLY';
      userId: number;
      requestId: string;
      wallet: {
        id: number;
        status: string;
        type: string;
        currency: string;
        amountMinor: string;
      };
    }
  | {
      outcome: 'NOT_FOUND';
      userId: number;
      requestId: string;
    };

const MAX_INT = 2_147_483_647;
const ALLOWED_FILTER_KEYS = new Set(['page', 'userId', 'licenseId', 'requestId', 'operation']);
const ALLOWED_CHECK_KEYS = new Set(['userId', 'requestId']);

type QueryObject = Record<string, unknown>;

function queryObject(input: unknown, allowedKeys: Set<string>): QueryObject {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid query object');
  }

  const object = input as QueryObject;
  for (const key of Object.keys(object)) {
    if (!allowedKeys.has(key)) {
      throw new Error('Unknown query field');
    }
  }
  return object;
}

function optionalValue(value: unknown): unknown {
  return value === null || value === '' ? undefined : value;
}

function canonicalInteger(value: unknown, name: string, maximum: number): number {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value || !/^\d+$/.test(value)) {
    throw new Error(`Invalid ${name}`);
  }
  if (value.length > String(maximum).length || (value.length > 1 && value[0] === '0')) {
    throw new Error(`Invalid ${name}`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new Error(`Invalid ${name}`);
  }
  return parsed;
}

function requestId(value: unknown): string {
  if (typeof value !== 'string' || !isPlatformRequestId(value)) {
    throw new Error('Invalid requestId');
  }
  return value;
}

export function parsePurchaseFilters(input: unknown): {
  page: number;
  userId?: number;
  licenseId?: number;
  requestId?: string;
  operation?: 'BUY' | 'RENEW';
} {
  const query = queryObject(input, ALLOWED_FILTER_KEYS);
  const rawPage = optionalValue(query.page);
  const result: {
    page: number;
    userId?: number;
    licenseId?: number;
    requestId?: string;
    operation?: 'BUY' | 'RENEW';
  } = {
    page: rawPage === undefined ? 1 : canonicalInteger(rawPage, 'page', 10_000),
  };

  const rawUserId = optionalValue(query.userId);
  if (rawUserId !== undefined) result.userId = canonicalInteger(rawUserId, 'userId', MAX_INT);

  const rawLicenseId = optionalValue(query.licenseId);
  if (rawLicenseId !== undefined) result.licenseId = canonicalInteger(rawLicenseId, 'licenseId', MAX_INT);

  const rawRequestId = optionalValue(query.requestId);
  if (rawRequestId !== undefined) result.requestId = requestId(rawRequestId);

  const rawOperation = optionalValue(query.operation);
  if (rawOperation !== undefined) {
    if (rawOperation !== 'BUY' && rawOperation !== 'RENEW') throw new Error('Invalid operation');
    result.operation = rawOperation;
  }

  return result;
}

export function parsePurchaseCheck(input: unknown): { userId: number; requestId: string } {
  const query = queryObject(input, ALLOWED_CHECK_KEYS);
  const rawUserId = optionalValue(query.userId);
  const rawRequestId = optionalValue(query.requestId);
  if (rawUserId === undefined || rawRequestId === undefined) {
    throw new Error('userId and requestId are required');
  }
  return {
    userId: canonicalInteger(rawUserId, 'userId', MAX_INT),
    requestId: requestId(rawRequestId),
  };
}
