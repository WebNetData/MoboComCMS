export type PlatformPricing = {
  enabled: boolean;
  currency: 'IRT';
  monthlyMinor: string;
  yearlyMinor: string;
};

export const DEFAULT_PLATFORM_PRICING: PlatformPricing = {
  enabled: false,
  currency: 'IRT',
  monthlyMinor: '8000000',
  yearlyMinor: '80000000',
};

export const MAX_PLATFORM_PILOT_ACCOUNTS = 50;
export type PlatformPilot = { enabled: boolean; userIds: number[] };

export function parsePlatformPilot(value: unknown): PlatformPilot {
  if (!isRecord(value) || Object.keys(value).length !== 2 || typeof value.enabled !== 'boolean' ||
      !Array.isArray(value.userIds) || value.userIds.length > MAX_PLATFORM_PILOT_ACCOUNTS ||
      (value.enabled && value.userIds.length === 0)) throw new Error('Invalid platform pilot');
  const ids = value.userIds as unknown[];
  if (!ids.every((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= SAFE_INT32_MAX) ||
      new Set(ids).size !== ids.length) throw new Error('Invalid platform pilot accounts');
  return { enabled: value.enabled, userIds: [...ids].sort((a, b) => a - b) };
}

const MAX_SAFE_MINOR = 900719925474099n;
const SAFE_INT32_MAX = 2147483647;
const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const HASH_PATTERN = /^[a-f0-9]{64}$/;
export function isPlatformRequestId(value: unknown): value is string {
  return typeof value === 'string' && value.trim() === value && REQUEST_ID_PATTERN.test(value);
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePositiveMinor(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() !== value || !/^[1-9]\d*$/.test(value)) {
    throw new Error(`Invalid ${field}`);
  }
  let parsed: bigint;
  try {
    parsed = BigInt(value);
  } catch {
    throw new Error(`Invalid ${field}`);
  }
  if (parsed <= 0n || parsed > MAX_SAFE_MINOR) {
    throw new Error(`Invalid ${field}`);
  }
  return value;
}

export function parsePlatformPricing(value: unknown): PlatformPricing {
  if (value === null || value === undefined || (isRecord(value) && Object.keys(value).length === 0)) {
    return { ...DEFAULT_PLATFORM_PRICING };
  }
  if (!isRecord(value)) {
    throw new Error('Invalid platform pricing');
  }
  if (typeof value.enabled !== 'boolean') {
    throw new Error('Invalid platform pricing enabled flag');
  }
  if (value.currency !== 'IRT') {
    throw new Error('Invalid platform pricing currency');
  }
  return {
    enabled: value.enabled,
    currency: 'IRT',
    monthlyMinor: parsePositiveMinor(value.monthlyMinor, 'monthlyMinor'),
    yearlyMinor: parsePositiveMinor(value.yearlyMinor, 'yearlyMinor'),
  };
}

export type PlatformCommand = {
  requestId: string;
  operation: 'BUY' | 'RENEW';
  months: 1 | 12;
  quoteHash: string;
  licenseId?: number;
  expectedUntil?: string;
};

function rejectUnknownKeys(value: Record<string, unknown>, allowed: readonly string[]): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      throw new Error(`Unknown platform command field: ${key}`);
    }
  }
}

function parseExactIsoDate(value: unknown): string {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value) || value.startsWith('0000-')) {
    throw new Error('Invalid expectedUntil');
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) {
    throw new Error('Invalid expectedUntil');
  }
  return value;
}

export function parsePlatformCommand(input: unknown): PlatformCommand {
  if (!isRecord(input)) {
    throw new Error('Invalid platform command');
  }
  if ('userId' in input) {
    throw new Error('userId is not accepted');
  }
  rejectUnknownKeys(input, ['requestId', 'operation', 'months', 'quoteHash', 'licenseId', 'expectedUntil']);
  if (!isPlatformRequestId(input.requestId)) {
    throw new Error('Invalid requestId');
  }
  if (input.operation !== 'BUY' && input.operation !== 'RENEW') {
    throw new Error('Invalid operation');
  }
  if (input.months !== 1 && input.months !== 12) {
    throw new Error('Invalid months');
  }
  if (typeof input.quoteHash !== 'string' || input.quoteHash.trim() !== input.quoteHash || !HASH_PATTERN.test(input.quoteHash)) {
    throw new Error('Invalid quoteHash');
  }

  if (input.operation === 'BUY') {
    if ('licenseId' in input || 'expectedUntil' in input) {
      throw new Error('BUY cannot include renewal fields');
    }
    return {
      requestId: input.requestId,
      operation: 'BUY',
      months: input.months,
      quoteHash: input.quoteHash,
    };
  }

  if (typeof input.licenseId !== 'number' || !Number.isSafeInteger(input.licenseId) || input.licenseId < 1 || input.licenseId > SAFE_INT32_MAX) {
    throw new Error('Invalid licenseId');
  }
  if (!('expectedUntil' in input)) {
    throw new Error('expectedUntil is required');
  }
  return {
    requestId: input.requestId,
    operation: 'RENEW',
    months: input.months,
    quoteHash: input.quoteHash,
    licenseId: input.licenseId,
    expectedUntil: parseExactIsoDate(input.expectedUntil),
  };
}

export type PlatformReceipt = {
  id: number;
  requestId: string;
  operation: 'BUY' | 'RENEW';
  licenseId: number;
  months: 1 | 12;
  priceMinor: string;
  currency: 'IRT';
  entitlementUntil: string;
  createdAt: string;
  repeated?: boolean;
};

export type PlatformOffer = {
  userId: number;
  available: boolean;
  reason?: string;
  pricing: PlatformPricing;
  quoteHash: string;
  balanceMinor: string;
  license: null | {
    id: number;
    status: string;
    months: 1 | 12;
    entitlementUntil: string;
    updatesUntil: string | null;
  };
};

export type PlatformPricingView = {
  pricing: PlatformPricing;
  pilot: PlatformPilot;
  version: string;
  configured: boolean;
  invalid: boolean;
};
