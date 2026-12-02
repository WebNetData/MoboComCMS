// Explicit empty disposable PostgreSQL only. Uses the existing migration runner,
// retaining a populated pre-wallet-disposition financial history across upgrade.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), cp = require('node:child_process')
const { PrismaClient } = require('@prisma/client')
assert.match(new URL(process.env.DATABASE_URL || 'postgresql://invalid/invalid').pathname, /^\/mobocom_pay_test_[a-z0-9_]+$/)
const db = new PrismaClient(), target = '20270421120000_pay_reported_receipt_amount', dir = path.resolve('var/pay-wallet-upgrade-' + process.pid)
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
  // Populate a genuine immutable V1 wallet disposition before the V2 migration.
  const { randomUUID, createHash } = require('node:crypto'), integrationId = randomUUID(), originalBotId = randomUUID(), childBotId = randomUUID()
  process.env.PANEL_CREDENTIAL_KEY = require('node:crypto').randomBytes(32).toString('hex')
  const policy = JSON.stringify({ feeBearer: 'MERCHANT', feeBps: 200, flatFeeRial: '0', feeCapRial: '0', customerFeeShareBps: 0 })
  const cipher = load('src/modules/providers/server/panel-credentials.ts').encryptPanelCredential('synthetic-upgrade-only')
  await db.$transaction(async tx => {
    await tx.$executeRawUnsafe(`INSERT INTO "PayBotIntegration" (id,"terminalId","keyHash","keyPrefix","callbackUrl","callbackTokenCiphertext","ackPolicy","walletProfile","walletReadyVersion",version) VALUES ($1,'wallet-upgrade-terminal',$2,'synthetic','https://example.invalid/api/payment',$3,'JSON_OK','MIRZA_WALLET_V1',1,1)`, integrationId, 'a'.repeat(64), cipher)
    const parentInvoice = (await tx.$queryRawUnsafe(`INSERT INTO "Invoice" (number,kind,currency,subtotal,"subtotalMinor",total,"totalMinor") VALUES ('UPGRADE-V1-ORIGINAL','PAY_COLLECTION','IRR',750000,750000,750000,750000) RETURNING id`))[0]
    const childInvoice = (await tx.$queryRawUnsafe(`INSERT INTO "Invoice" (number,kind,currency,subtotal,"subtotalMinor",total,"totalMinor") VALUES ('UPGRADE-V1-WALLET','PAY_COLLECTION','IRR',740000,740000,740000,740000) RETURNING id`))[0]
    for (const [id, invoice, amount, fee, net, snapshot] of [['wallet-v1-original',parentInvoice.id,750000,15000,735000,''],['wallet-v1-child',childInvoice.id,740000,14800,725200,policy]]) {
      await tx.$executeRawUnsafe(`INSERT INTO "PayPayment" (id,"merchantId","terminalId","bankAccountId","externalId","idempotencyKey",fingerprint,"amountMinor","totalMinor","feeMinor","netMinor","creditMinor","invoiceId","payerVerifiedAt","expiresAt","gatewayAttemptProvider","gatewayAttemptRef","gatewayAttemptStatus","feePolicyJson","replacesPaymentId") VALUES ($1,'wallet-upgrade-merchant','wallet-upgrade-terminal',$2,$1,$1,$1,$3,$3,$4,$5,$5,$6,NOW(),NOW()+INTERVAL '1 hour','MANUAL','manual-upgrade','READY',$7,$8)`, id, bank.id, amount, fee, net, invoice, snapshot, id==='wallet-v1-child'?'wallet-v1-original':null)
    }
    const receipt = (await tx.$queryRawUnsafe(`INSERT INTO "PaymentReceipt" ("invoiceId","bankAccountId","amountMinor",currency,status,"reviewedBy","reviewedAt","trackingCode") VALUES ($1,$2,750000,'IRR','APPROVED',$3,NOW(),'UPGRADEV1') RETURNING id`, parentInvoice.id, bank.id, user.id))[0]
    const payload = JSON.stringify({ version:1,actions:'wallet_credit_v1',delivery_id:childBotId,order_id:'wallet-v1-original',user_id:'123456789',requested_amount_rial:'750000',received_amount_rial:'740000',credit_amount_rial:'740000',currency:'IRR' })
    for (const [id,payment,status,type,action,body] of [[originalBotId,'wallet-v1-original','BLOCKED','purchase','ORDER',''],[childBotId,'wallet-v1-child','WAITING','balance_increase','WALLET_ONLY',payload]]) {
      await tx.$executeRawUnsafe(`INSERT INTO "PayBotDelivery" (id,"paymentId","integrationId","configVersion","callbackUrl","callbackTokenCiphertext","ackPolicy","orderType","customerRefHash","customerContactCiphertext",status,"statusRecovery","deliveryAction","walletPayload") VALUES ($1,$2,$3,1,'https://example.invalid/api/mobocom-pay-wallet.php',$4,'JSON_OK',$5,$6,$4,$7,true,$8,$9)`, id,payment,integrationId,cipher,type,createHash('sha256').update(JSON.stringify({userId:'123456789',type})).digest('hex'),status,action,body)
    }
    await tx.$executeRawUnsafe(`INSERT INTO "PayWalletResolution" ("originalPaymentId","settlementPaymentId","receiptId","integrationId","deliveryId","bankAccountId","receivedRial","feeRial","customerFeeRial","customerCreditRial","merchantCreditRial","roundingRial","feePolicyJson","feePolicyOrigin","requestHash","trackingCode",note,"reviewedBy") VALUES ('wallet-v1-original','wallet-v1-child',$1,$2,$3,$4,740000,14800,0,740000,725200,0,$5,'CURRENT_REVIEW',$6,'UPGRADEV1','Synthetic verified historical bank receipt',$7)`, receipt.id,integrationId,childBotId,bank.id,policy,'b'.repeat(64),user.id)
    await tx.$executeRawUnsafe(`UPDATE "PayPayment" SET status='CANCELLED',"walletOnlyResolved"=true WHERE id='wallet-v1-original' AND status='PENDING'`)
    await tx.$executeRawUnsafe(`UPDATE "Invoice" SET status='VOID' WHERE id=$1 AND status='UNPAID'`,parentInvoice.id)
    const credit = await moveWallet({userId:user.id,amount:'725200',currency:'IRR',type:'PAY_CREDIT',funds:'WITHDRAWABLE',idempotencyKey:'pay-credit:wallet-v1-child'},tx);assert(credit.ok&&credit.txId)
    await tx.$executeRawUnsafe(`UPDATE "Invoice" SET status='PAID',"paidAt"=NOW(),"paidAmount"=740000,"paidAmountMinor"=740000 WHERE id=$1 AND status='UNPAID'`,childInvoice.id)
    await tx.$executeRawUnsafe(`INSERT INTO "Payment" ("invoiceId",provider,"providerTxnId","eventKey",currency,amount,"amountMinor",status,"confirmedAt") VALUES ($1,'MANUAL','UPGRADEV1',$2,'IRR',740000,740000,'CONFIRMED',NOW())`,childInvoice.id,'invoice:'+childInvoice.id+':payment:MANUAL:UPGRADEV1')
    await tx.$executeRawUnsafe(`UPDATE "PayPayment" SET status='PAID',"paidAt"=NOW(),"walletTxId"=$1 WHERE id='wallet-v1-child' AND status='PENDING'`,credit.txId)
  })
  const tables = ['User','BankAccount','PayMerchant','PayTerminal','PayPayment','Invoice','PaymentReceipt','Payment','WalletTx','WalletAccount','PayBotIntegration','PayBotDelivery','PayWalletResolution'], columns = {}
  for (const table of tables) columns[table] = (await db.$queryRawUnsafe(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, table)).map(r => r.column_name)
  const snapshot = async () => {
    const result = {}
    for (const table of tables) result[table] = await db.$queryRawUnsafe(`SELECT ${columns[table].map(c => '"' + c + '"').join(',')} FROM "${table}" ORDER BY "${table==='PayWalletResolution'?'originalPaymentId':'id'}"`)
    return JSON.stringify(result, (_, v) => typeof v === 'bigint' ? String(v) : v)
  }
  const before = await snapshot()
  deploy('prisma/schema.postgresql.prisma')
  assert.equal(await snapshot(), before, 'All original financial, identity and destination fields retained exactly')
  assert.deepEqual(await db.$queryRawUnsafe('SELECT "resolutionMode","serviceAmountRial","collectionAdjustmentRial" FROM "PayWalletResolution"'), [{resolutionMode:'UNDERPAID_WALLET',serviceAmountRial:0n,collectionAdjustmentRial:0n}])
  assert.equal(await db.payWalletResolution.count(), 1, 'No invented or removed historical wallet disposition')
  assert.equal(await db.paymentReceipt.count({where:{reportedAmountMinor:{not:null}}}),0,'No invented historical reported amount')
  // Deferred replacement proof still accepts the old event after a new-version worker write.
  assert.equal((await db.payBotDelivery.updateMany({where:{id:childBotId,status:'WAITING'},data:{lastCode:'UPGRADE_PROOF_CHECK'}})).count,1)
  const applied = await db.$queryRawUnsafe('SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL')
  const expected = fs.readdirSync('prisma/migrations', { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name)
  assert.deepEqual(applied.map(r => r.migration_name).sort(), expected.sort())
  console.log('Populated wallet V1→V2 upgrade PASS: exact historical paid invoice/journal/receipt/Wallet and immutable V1 resolution/integration/payload retained; mode/zero defaults and replacement proof verified; NOSUPERUSER')
} finally {
  await db.$disconnect()
  assert.equal(path.dirname(dir), path.resolve('var'))
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true })
} })().catch(e => { console.error(e.stack); process.exitCode = 1 })
