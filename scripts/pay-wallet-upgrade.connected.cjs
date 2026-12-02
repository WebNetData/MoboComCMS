// Explicit empty disposable PostgreSQL only. Uses the existing migration runner,
// retaining a populated pre-wallet-disposition financial history across upgrade.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), cp = require('node:child_process')
const { PrismaClient } = require('@prisma/client')
assert.match(new URL(process.env.DATABASE_URL || 'postgresql://invalid/invalid').pathname, /^\/mobocom_pay_test_[a-z0-9_]+$/)
const db = new PrismaClient(), target = '20270419180000_pay_wallet_resolution', dir = path.resolve('var/pay-wallet-upgrade-' + process.pid)
function deploy(schema) {
  const r = cp.spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--schema', schema], { encoding: 'utf8', timeout: 120000 })
  assert.equal(r.status, 0, (r.stdout || '') + (r.stderr || ''))
}
;(async () => { try {
  assert.equal((await db.$queryRawUnsafe("SELECT count(*)::int n FROM information_schema.tables WHERE table_schema='public'"))[0].n, 0, 'Empty DB required')
  assert.equal((await db.$queryRawUnsafe('SELECT rolsuper FROM pg_roles WHERE rolname=current_user'))[0].rolsuper, false)
  assert.equal(fs.existsSync(dir), false)
  fs.mkdirSync(dir + '/migrations', { recursive: true })
  fs.copyFileSync('prisma/schema.postgresql.prisma', dir + '/schema.prisma')
  for (const name of fs.readdirSync('prisma/migrations')) if (name < target || name === 'migration_lock.toml') fs.cpSync('prisma/migrations/' + name, dir + '/migrations/' + name, { recursive: true })
  deploy(dir + '/schema.prisma')
  // Raw inserts use only columns present before this migration; no old generated client needed.
  const user = (await db.$queryRawUnsafe(`INSERT INTO "User" (email,"passwordHash",role,"updatedAt") VALUES ('wallet-upgrade@example.invalid','!','ADMIN',NOW()) RETURNING id`))[0]
  const bank = (await db.$queryRawUnsafe(`INSERT INTO "BankAccount" ("bankName","holderName","accountNumber") VALUES ('Synthetic history','Upgrade','5900900000031') RETURNING id`))[0]
  await db.$executeRawUnsafe(`INSERT INTO "PayMerchant" (id,"userId",name,website,status) VALUES ('wallet-upgrade-merchant',$1,'Upgrade history','https://example.invalid','ACTIVE')`, user.id)
  await db.$executeRawUnsafe(`INSERT INTO "PayTerminal" (id,"merchantId",name,"returnUrl") VALUES ('wallet-upgrade-terminal','wallet-upgrade-merchant','Upgrade','https://example.invalid/return')`)
  const load = require('./connected-source-loader.cjs')({ '@/platform/database/prisma': { db } }), { moveWallet } = load('src/modules/wallet/server/wallet.ts')
  await db.$transaction(async tx => {
    const invoice = (await tx.$queryRawUnsafe(`INSERT INTO "Invoice" (number,kind,currency,subtotal,"subtotalMinor",total,"totalMinor") VALUES ('UPGRADE-2026-1','PAY_COLLECTION','IRR',750000,750000,750000,750000) RETURNING id`))[0]
    await tx.$executeRawUnsafe(`INSERT INTO "PayPayment" (id,"merchantId","terminalId","bankAccountId","externalId","idempotencyKey",fingerprint,"amountMinor","totalMinor","feeMinor","netMinor","creditMinor","invoiceId","payerVerifiedAt","expiresAt","gatewayAttemptProvider","gatewayAttemptRef","gatewayAttemptStatus") VALUES ('wallet-upgrade-payment','wallet-upgrade-merchant','wallet-upgrade-terminal',$1,'historical-paid','historical-paid','historical-paid',750000,750000,15000,735000,735000,$2,NOW(),NOW()+INTERVAL '1 hour','MANUAL','manual-upgrade','READY')`, bank.id, invoice.id)
    const credit = await moveWallet({ userId: user.id, amount: '735000', currency: 'IRR', type: 'PAY_CREDIT', funds: 'WITHDRAWABLE', idempotencyKey: 'pay-credit:wallet-upgrade-payment' }, tx)
    assert(credit.ok && credit.txId)
    await tx.$executeRawUnsafe(`UPDATE "Invoice" SET status='PAID',"paidAt"=NOW(),"paidAmount"=750000,"paidAmountMinor"=750000 WHERE id=$1 AND status='UNPAID'`, invoice.id)
    await tx.$executeRawUnsafe(`INSERT INTO "Payment" ("invoiceId",provider,"providerTxnId","eventKey",currency,amount,"amountMinor",status,"confirmedAt") VALUES ($1,'MANUAL','UPGRADE001',$2,'IRR',750000,750000,'CONFIRMED',NOW())`, invoice.id, 'invoice:' + invoice.id + ':payment:MANUAL:UPGRADE001')
    await tx.$executeRawUnsafe(`UPDATE "PayPayment" SET status='PAID',"paidAt"=NOW(),"walletTxId"=$1 WHERE id='wallet-upgrade-payment' AND status='PENDING'`, credit.txId)
    await tx.$executeRawUnsafe(`INSERT INTO "PaymentReceipt" ("invoiceId","bankAccountId","amountMinor",currency,status,"reviewedBy","reviewedAt","trackingCode") VALUES ($1,$2,750000,'IRR','APPROVED',$3,NOW(),'UPGRADE001')`, invoice.id, bank.id, user.id)
  })
  const tables = ['User','BankAccount','PayMerchant','PayTerminal','PayPayment','Invoice','PaymentReceipt','Payment','WalletTx','WalletAccount'], columns = {}
  for (const table of tables) columns[table] = (await db.$queryRawUnsafe(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, table)).map(r => r.column_name)
  const snapshot = async () => {
    const result = {}
    for (const table of tables) result[table] = await db.$queryRawUnsafe(`SELECT ${columns[table].map(c => '"' + c + '"').join(',')} FROM "${table}" ORDER BY id`)
    return JSON.stringify(result, (_, v) => typeof v === 'bigint' ? String(v) : v)
  }
  const before = await snapshot()
  deploy('prisma/schema.postgresql.prisma')
  assert.equal(await snapshot(), before, 'All original financial, identity and destination fields retained exactly')
  assert.deepEqual(await db.$queryRawUnsafe('SELECT "feePolicyJson","walletOnlyResolved" FROM "PayPayment"'), [{ feePolicyJson: '', walletOnlyResolved: false }])
  assert.equal(await db.payWalletResolution.count(), 0, 'No invented historical fee policy or wallet disposition')
  const applied = await db.$queryRawUnsafe('SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL')
  const expected = fs.readdirSync('prisma/migrations', { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name)
  assert.deepEqual(applied.map(r => r.migration_name).sort(), expected.sort())
  console.log('Populated wallet upgrade PASS: exact historical paid invoice/journal/receipt and withdrawable Wallet retained; default fee snapshot empty; no fabricated disposition; NOSUPERUSER')
} finally {
  await db.$disconnect()
  assert.equal(path.dirname(dir), path.resolve('var'))
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true })
} })().catch(e => { console.error(e.stack); process.exitCode = 1 })
