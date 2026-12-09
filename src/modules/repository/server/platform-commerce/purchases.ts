import type { Prisma } from '@prisma/client';
import { db } from '@/platform/database/prisma';
import { RepoError } from '@/modules/repository/domain/repository';
import {
  parsePurchaseCheck,
  parsePurchaseFilters,
  type PlatformPurchaseCheck,
  type PlatformPurchaseList,
} from '@/modules/repository/domain/platform-purchases';
import {
  assertVendorLicenseAuthority,
  type VendorLicenseContext,
} from '../vendor/license-command';

import { purchaseSelect, projectPlatformPurchase } from './purchase-view';

function transactionOptions() {
  return {
    isolationLevel: 'Serializable',
    maxWait: 5_000,
    timeout: 10_000,
  } as const;
}

function assertContext(context: VendorLicenseContext): void {
  if (!context?.req || !context.actor) throw new RepoError('دسترسی مجاز نیست', 403);
}

export async function listPlatformPurchases(
  input: unknown,
  context: VendorLicenseContext,
): Promise<PlatformPurchaseList> {
  assertContext(context);
  return db.$transaction(async (tx) => {
    await assertVendorLicenseAuthority(context, tx);
    let filters: ReturnType<typeof parsePurchaseFilters>;
    try {
      filters = parsePurchaseFilters(input);
    } catch {
      throw new RepoError('فیلترهای درخواست نامعتبر است', 422);
    }

    const where: Prisma.RepoPlatformPurchaseWhereInput = {};
    if (filters.userId !== undefined) where.userId = filters.userId;
    if (filters.licenseId !== undefined) where.licenseId = filters.licenseId;
    if (filters.requestId !== undefined) where.requestId = filters.requestId;
    if (filters.operation !== undefined) where.operation = filters.operation;

    const [rows, total] = await Promise.all([
      tx.repoPlatformPurchase.findMany({
        where,
        select: purchaseSelect,
        orderBy: { id: 'desc' },
        skip: (filters.page - 1) * 25,
        take: 25,
      }),
      tx.repoPlatformPurchase.count({ where }),
    ]);

    return {
      rows: rows.map((row) => projectPlatformPurchase(row)),
      total,
      page: filters.page,
      pageSize: 25,
    };
  }, transactionOptions());
}

export async function checkPlatformPurchase(
  input: unknown,
  context: VendorLicenseContext,
): Promise<PlatformPurchaseCheck> {
  assertContext(context);
  return db.$transaction(async (tx) => {
    await assertVendorLicenseAuthority(context, tx);
    let check: ReturnType<typeof parsePurchaseCheck>;
    try {
      check = parsePurchaseCheck(input);
    } catch {
      throw new RepoError('فیلترهای درخواست نامعتبر است', 422);
    }

    const row = await tx.repoPlatformPurchase.findUnique({
      where: { userId_requestId: { userId: check.userId, requestId: check.requestId } },
      select: purchaseSelect,
    });
    if (row) {
      return {
        outcome: 'RECORDED',
        userId: check.userId,
        requestId: check.requestId,
        receipt: projectPlatformPurchase(row),
      };
    }

    const wallet = await tx.walletTx.findUnique({
      where: { idempotencyKey: `repo:platform:${check.userId}:${check.requestId}` },
      select: { id: true, userId: true, status: true, type: true, currency: true, amountMinor: true, idempotencyKey: true },
    });
    if (!wallet) return { outcome: 'NOT_FOUND', userId: check.userId, requestId: check.requestId };
    if(wallet.userId !== check.userId) throw new RepoError('شناسهٔ تراکنش با حساب درخواست سازگار نیست؛ بررسی دستی لازم است',409);
    return {
      outcome: 'LEDGER_ONLY',
      userId: check.userId,
      requestId: check.requestId,
      wallet: {
        id: wallet.id,
        status: wallet.status,
        type: wallet.type,
        currency: wallet.currency,
        amountMinor: wallet.amountMinor.toString(),
      },
    };
  }, transactionOptions());
}
