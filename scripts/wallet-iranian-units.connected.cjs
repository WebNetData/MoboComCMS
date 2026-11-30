const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()
const load = require('./connected-source-loader.cjs')({ '@/platform/database/prisma': { db } })
const { moveWallet, walletBalanceMinor, walletBalances } = load('src/modules/wallet/server/wallet.ts')

async function main() {
  const user = await db.user.create({ data: { email: `${randomUUID()}@wallet.invalid`, passwordHash: 'synthetic' } })
  const userId = user.id
  const move = options => moveWallet({ userId, ...options })
  const balance = currency => walletBalanceMinor(userId, currency)
  try {
    const pending = await db.walletTx.create({ data: { userId, currency: 'IRT', type: 'TOPUP', status: 'PENDING', amount: 100, amountMinor: 100n, balanceAfter: 0 } })
    const credit = { amount: '100', currency: 'IRT', type: 'TOPUP', txId: pending.id }
    const results = await Promise.all([move(credit), move(credit)])
    assert.ok(results.every(row => row.ok && row.balanceMinor === 100n))
    assert.equal(await balance('IRR'), 1000n)
    assert.equal(await balance('TMN'), 100n)
    assert.ok((await move({ amount: '-997', currency: 'IRR', type: 'PURCHASE' })).ok)
    assert.equal(await balance('IRT'), 0n)
    assert.equal(await balance('IRR'), 3n)
    assert.equal((await move({ amount: '-1', currency: 'TMN', type: 'PURCHASE' })).ok, false)
    assert.ok((await move({ amount: '17', currency: 'IRR', type: 'PAY_CREDIT', funds: 'WITHDRAWABLE' })).ok)
    const spend = await move({ amount: '-1', currency: 'IRT', type: 'PURCHASE' })
    assert.equal(spend.balanceMinor, 1n)
    const refund = { amount: '1', currency: 'TMN', type: 'REFUND', reversalOfId: spend.txId }
    assert.ok((await move(refund)).ok)
    assert.ok((await move(refund)).idempotent)
    assert.deepEqual((await walletBalances(userId)).map(row => [row.currency, row.balance]), [['IRR', 20]])
    const account = await db.walletAccount.findUniqueOrThrow({ where: { userId_currency: { userId, currency: 'IRR' } } })
    assert.equal(account.withdrawableMinor, 17n)
    await assert.rejects(db.walletAccount.create({ data: { userId, currency: 'IRT' } }), /WalletAccount_iranian_unit_check/)
    console.log('Iranian wallet uses one ledger account, including historical pending top-ups, remainder, replay and exact proceeds restoration.')
  } finally {
    await db.walletTx.deleteMany({ where: { userId } })
    await db.user.delete({ where: { id: userId } })
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
