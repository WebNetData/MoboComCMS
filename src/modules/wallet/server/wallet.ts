import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { legacyNumber, minorToNumber, normalizeCurrency, toMinor } from '@/shared/money'
import { walletAmount, walletAmountIn, walletCurrency } from '@/modules/wallet/domain/units'

export type WalletTxType = 'TOPUP' | 'PURCHASE' | 'REFUND' | 'ADMIN_CREDIT' | 'ADMIN_DEBIT' | 'RENEWAL' | 'REFERRAL' | 'GIFT_CARD' | 'LOYALTY' | 'PAY_CREDIT' | 'PAY_RESERVE' | 'PAY_RELEASE'

export interface WalletMoveInput {
  userId: number
  amount: number | string
  currency?: string
  type: WalletTxType
  description?: string
  orderId?: number | null
  invoiceId?: number | null
  adminId?: number | null
  status?: 'DONE' | 'PENDING' | 'FAILED'
  /** Set for retryable commands. A key can move money at most once. */
  idempotencyKey?: string | null
  /** Reuse/settle an existing pending ledger row (for gateway top-ups). */
  txId?: number | null
  /** Verified merchant proceeds and their reservations. Ordinary credits never become withdrawable. */
  funds?: 'WITHDRAWABLE'
  /** Full cancellation of one original purchase reservation; provenance is restored once. */
  reversalOfId?: number
}

export interface WalletMoveResult {
  ok: boolean
  message?: string
  currency?: string
  balance?: number
  balanceMinor?: bigint
  txId?: number
  idempotent?: boolean
}

async function ensureAccount(tx: any, userId: number, currency: string) {
  const existing = await tx.walletAccount.findUnique({ where: { userId_currency: { userId, currency } } })
  if (existing) return existing
  // One-time compatibility bridge for pre-foundation USD users.
  let initial = 0n
  if (currency === 'USD') {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { walletBalance: true } })
    if (!user) return null
    initial = toMinor(user.walletBalance || 0, currency)
  }
  return tx.walletAccount.create({ data: { userId, currency, balanceMinor: initial } })
}

/**
 * Atomic, currency-scoped wallet movement.
 * Debits use a conditional UPDATE, preventing concurrent requests from spending
 * the same balance. `idempotencyKey`/pending `txId` make retries safe.
 */
export async function moveWallet(input: WalletMoveInput, transaction?: Prisma.TransactionClient): Promise<WalletMoveResult> {
  const requestedCurrency = normalizeCurrency(input.currency || 'USD')
  const result = await moveWalletCanonical(input, requestedCurrency, transaction)
  if (!result.ok || result.currency === requestedCurrency || result.balanceMinor === undefined || !result.currency) return result
  const canonicalBalance = walletAmount(result.balanceMinor, result.currency)
  const balanceMinor = walletAmountIn(canonicalBalance, requestedCurrency)
  return { ...result, currency: requestedCurrency, balanceMinor, balance: minorToNumber(balanceMinor, requestedCurrency) }
}

async function moveWalletCanonical(input: WalletMoveInput, requestedCurrency: string, transaction?: Prisma.TransactionClient): Promise<WalletMoveResult> {
  const currency = walletCurrency(requestedCurrency)
  let amountMinor: bigint
  try {
    amountMinor = walletAmount(toMinor(input.amount, requestedCurrency), requestedCurrency)
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'invalid amount' }
  }
  if (amountMinor === 0n) return { ok: false, message: 'amount must not be zero' }
  if (['PAY_CREDIT', 'PAY_RESERVE', 'PAY_RELEASE'].includes(input.type) && (!input.funds || !['IRR','USDT'].includes(input.currency || '') || (input.type === 'PAY_RESERVE' ? amountMinor >= 0n : amountMinor <= 0n))) return { ok: false, message: 'invalid merchant proceeds movement' }
  if (input.funds && (!['PAY_CREDIT', 'PAY_RESERVE', 'PAY_RELEASE'].includes(input.type) || input.txId || input.status && input.status !== 'DONE')) return { ok: false, message: 'invalid withdrawable movement' }
  if (input.reversalOfId && (input.type !== 'REFUND' || amountMinor <= 0n || input.funds || input.txId || input.status && input.status !== 'DONE')) return { ok: false, message: 'invalid wallet reversal' }

  // Composed callers own retry/rollback of their whole transaction; never nest or retry a part.
  if (transaction) return moveInTransaction(transaction, input, currency, amountMinor)

  // Two movements can meet on a unique key: a member's first two movements both creating the
  // account, or the same idempotency key sent twice at once. The loser's transaction is rolled
  // back whole, so it is simply run again: the account now exists, and a repeated key is
  // answered from the recorded movement instead of failing the caller.
  for (let attempt = 0; ; attempt++) {
    try { return await moveOnce(input, currency, amountMinor) } catch (error) {
      if ((error as { code?: string })?.code !== 'P2002' || attempt >= 2) throw error
    }
  }
}

async function moveOnce(input: WalletMoveInput, currency: string, amountMinor: bigint): Promise<WalletMoveResult> {
  return db.$transaction(tx => moveInTransaction(tx, input, currency, amountMinor))
}

async function moveInTransaction(tx: Prisma.TransactionClient, input: WalletMoveInput, currency: string, amountMinor: bigint): Promise<WalletMoveResult> {
  if (input.idempotencyKey) {
    const previous = await tx.walletTx.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
    if (previous?.status === 'DONE') {
      if (input.funds && (previous.userId !== input.userId || walletCurrency(previous.currency) !== currency || previous.type !== input.type || walletAmount(previous.amountMinor, previous.currency) !== amountMinor || walletAmount(previous.withdrawableDeltaMinor, previous.currency) !== amountMinor)) throw new Error('withdrawable idempotency collision')
      return {
        ok: true,
        currency: previous.currency,
        balance: minorToNumber(previous.balanceAfterMinor, previous.currency),
        balanceMinor: previous.balanceAfterMinor,
        txId: previous.id,
        idempotent: true,
      }
    }
  }

  const found = await ensureAccount(tx, input.userId, currency)
  if (!found) return { ok: false, message: 'user not found' }
  // Acquire the canonical account's write lock before reading either balance. A no-op
  // update is portable to both supported databases and locks until this transaction ends.
  await tx.walletAccount.updateMany({ where: { id: found.id }, data: { balanceMinor: { increment: 0n } } })
  const account = await tx.walletAccount.findUniqueOrThrow({ where: { id: found.id } })
  const withdrawableBefore = account.withdrawableMinor
  let restoredWithdrawable = 0n
  if (input.reversalOfId) {
    const original = await tx.walletTx.findUnique({ where: { id: input.reversalOfId }, include: { reversedBy: true } })
    if (!original || original.userId !== input.userId || walletCurrency(original.currency) !== currency || original.type !== 'PURCHASE' || original.status !== 'DONE' || walletAmount(original.amountMinor, original.currency) !== -amountMinor) return { ok: false, message: 'original purchase reservation does not match' }
    if (original.reversedBy) return { ok: true, currency, balance: legacyNumber(account.balanceMinor, currency), balanceMinor: account.balanceMinor, txId: original.reversedBy.id, idempotent: true }
    restoredWithdrawable = walletAmount(-original.withdrawableDeltaMinor, original.currency)
    if (restoredWithdrawable < 0n || restoredWithdrawable > amountMinor) throw new Error('invalid original proceeds')
  }

  // When settling a pending top-up, atomically claim exactly that row once.
  // This protects against a signed callback and the recovery poller racing.
  if (input.txId) {
    const before = await tx.walletTx.findUnique({ where: { id: input.txId } })
    if (!before) return { ok: false, message: 'wallet transaction not found' }
    if (walletCurrency(before.currency) !== currency || before.userId !== input.userId) return { ok: false, message: 'wallet transaction currency mismatch' }
    if (before.status === 'DONE') {
      return {
        ok: true,
        currency: before.currency,
        balance: minorToNumber(before.balanceAfterMinor, before.currency),
        balanceMinor: before.balanceAfterMinor,
        txId: before.id,
        idempotent: true,
      }
    }
    const claimed = await tx.walletTx.updateMany({
      where: { id: input.txId, status: 'PENDING' },
      data: { status: 'PROCESSING' },
    })
    if (claimed.count !== 1) {
      const fresh = await tx.walletTx.findUnique({ where: { id: input.txId } })
      if (fresh?.status === 'DONE') {
        return {
          ok: true,
          currency: fresh.currency,
          balance: minorToNumber(fresh.balanceAfterMinor, fresh.currency),
          balanceMinor: fresh.balanceAfterMinor,
          txId: fresh.id,
          idempotent: true,
        }
      }
      return { ok: false, message: 'wallet transaction is already being settled or cannot be settled' }
    }
  }

  if (amountMinor < 0n) {
    const debit = -amountMinor
    if (input.funds && withdrawableBefore < debit) return { ok: false, message: 'insufficient withdrawable balance' }
    const remaining = account.balanceMinor - debit
    const withdrawableMinor = input.funds ? withdrawableBefore - debit : withdrawableBefore < remaining ? withdrawableBefore : remaining
    const changed = await tx.walletAccount.updateMany({
      where: { id: account.id, balanceMinor: { gte: debit } },
      data: { balanceMinor: { decrement: debit }, withdrawableMinor },
    })
    if (changed.count !== 1) return { ok: false, message: 'insufficient wallet balance' }
  } else {
    await tx.walletAccount.update({ where: { id: account.id }, data: { balanceMinor: { increment: amountMinor }, ...(input.funds || restoredWithdrawable ? { withdrawableMinor: { increment: input.funds ? amountMinor : restoredWithdrawable } } : {}) } })
  }

  const updated = await tx.walletAccount.findUnique({ where: { id: account.id } })
  if (!updated) throw new Error('wallet account disappeared during transaction')
  const balance = legacyNumber(updated.balanceMinor, currency)
  const amount = legacyNumber(amountMinor, currency)

  const ledgerData = {
    userId: input.userId,
    amount,
    amountMinor,
    balanceAfter: balance,
    balanceAfterMinor: updated.balanceMinor,
    withdrawableDeltaMinor: updated.withdrawableMinor - withdrawableBefore,
    withdrawableAfterMinor: updated.withdrawableMinor,
    currency,
    type: input.type,
    status: input.status || 'DONE',
    description: input.description || '',
    orderId: input.orderId ?? null,
    invoiceId: input.invoiceId ?? null,
    adminId: input.adminId ?? null,
    idempotencyKey: input.idempotencyKey || null,
    reversalOfId: input.reversalOfId || null,
  }

  let txId = input.txId ?? null
  if (txId) {
    const settled = await tx.walletTx.updateMany({ where: { id: txId, status: 'PROCESSING' }, data: ledgerData })
    if (settled.count !== 1) throw new Error('wallet settlement claim lost')
  } else {
    const row = await tx.walletTx.create({ data: ledgerData })
    txId = row.id
  }

  // Compatibility only: old screens/integrations may still read this USD mirror.
  if (currency === 'USD') {
    await tx.user.update({ where: { id: input.userId }, data: { walletBalance: balance } })
  }

  return { ok: true, currency, balance, balanceMinor: updated.balanceMinor, txId }
}

export async function walletBalance(userId: number, currency = 'USD', reader: Pick<Prisma.TransactionClient, 'walletAccount' | 'user'> = db) {
  return minorToNumber(await walletBalanceMinor(userId, currency, reader), currency)
}

export async function walletBalanceMinor(userId: number, currency: string, reader: Pick<Prisma.TransactionClient, 'walletAccount' | 'user'> = db) {
  const code = normalizeCurrency(currency)
  const account = await reader.walletAccount.findUnique({ where: { userId_currency: { userId, currency: walletCurrency(code) } } })
  if (account) return walletAmountIn(account.balanceMinor, code)
  if (code !== 'USD') return 0n
  const user = await reader.user.findUnique({ where: { id: userId }, select: { walletBalance: true } })
  return toMinor(user?.walletBalance || 0, 'USD')
}

export async function walletBalances(userId: number) {
  const accounts = await db.walletAccount.findMany({ where: { userId }, orderBy: { currency: 'asc' } })
  if (accounts.length) {
    return accounts.map((account) => ({
      currency: account.currency,
      balance: minorToNumber(account.balanceMinor, account.currency),
      balanceMinor: account.balanceMinor,
    }))
  }
  const legacy = await walletBalance(userId, 'USD')
  return legacy ? [{ currency: 'USD', balance: legacy, balanceMinor: toMinor(legacy, 'USD') }] : []
}

export interface WalletBalanceView {
  currency: string
  balance: number
}

/** Batch-load balances for admin/customer listings without an N+1 query per user. */
export async function walletBalancesForUsers(userIds: number[]): Promise<Map<number, WalletBalanceView[]>> {
  const ids = [...new Set(userIds.filter((id) => Number.isSafeInteger(id) && id > 0))]
  const result = new Map<number, WalletBalanceView[]>()
  if (!ids.length) return result

  const accounts = await db.walletAccount.findMany({
    where: { userId: { in: ids } },
    orderBy: [{ userId: 'asc' }, { currency: 'asc' }],
  })
  for (const account of accounts) {
    const list = result.get(account.userId) || []
    list.push({ currency: account.currency, balance: minorToNumber(account.balanceMinor, account.currency) })
    result.set(account.userId, list)
  }

  const missing = ids.filter((id) => !result.has(id))
  if (missing.length) {
    const legacyUsers = await db.user.findMany({
      where: { id: { in: missing } },
      select: { id: true, walletBalance: true },
    })
    for (const user of legacyUsers) {
      const balance = Number(user.walletBalance || 0)
      result.set(user.id, balance ? [{ currency: 'USD', balance }] : [])
    }
  }

  return result
}

/** Records a pending top-up intent; no balance changes until the gateway settles it. */
export async function recordPendingTopup(input: {
  userId: number
  amount: number | string
  currency?: string
  invoiceId?: number | null
  description?: string
  idempotencyKey?: string | null
}) {
  const requestedCurrency = normalizeCurrency(input.currency || 'USD')
  const currency = walletCurrency(requestedCurrency)
  const amountMinor = walletAmount(toMinor(input.amount, requestedCurrency), requestedCurrency)
  const balanceAfterMinor = await walletBalanceMinor(input.userId, currency)
  const balance = minorToNumber(balanceAfterMinor, currency)
  return db.walletTx.create({
    data: {
      userId: input.userId,
      amount: legacyNumber(amountMinor, currency),
      amountMinor,
      balanceAfter: balance,
      balanceAfterMinor,
      currency,
      type: 'TOPUP',
      status: 'PENDING',
      description: input.description || 'wallet top-up',
      invoiceId: input.invoiceId ?? null,
      idempotencyKey: input.idempotencyKey || null,
    },
  })
}
