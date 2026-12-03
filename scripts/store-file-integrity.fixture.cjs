const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const { Readable } = require('node:stream')
const { PrismaClient } = require('@prisma/client')
const loadSource = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = loadSource({ '@/platform/database/prisma': { db } })
const { writePrivateFile } = load('src/modules/media/server/private-files.ts')
const { checkStoreFileIntegrity } = load('src/modules/store/server/file-integrity.ts')

async function seed() {
  const quality = JSON.parse(await fs.readFile('var/professional/quality.private.json', 'utf8'))
  assert.equal(quality.baseURL, 'http://localhost:3128')
  const slug = 'file-health-ui-' + randomUUID()
  const product = await db.product.create({ data: {
    name: 'محصول آزمایشی پایش فایل', slug, kind: 'VIRTUAL', digitalMode: 'FILES', price: 2500, priceMinor: 2500n,
  } })
  const blob = () => writePrivateFile(Readable.from([Buffer.from('original')]), { maxBytes: 32 })
  const integrityDueAt = new Date('2001-01-01T00:00:00Z')
  const catalog = await db.productFile.create({ data: {
    ...await blob(), productId: product.id, filename: 'catalog.bin', label: 'فایل فروشی آزمایشی', integrityDueAt,
  } })
  const delivery = await db.orderDeliveryFile.create({ data: {
    ...await blob(), orderId: quality.orderId, lineId: quality.lineIds[0], filename: 'delivery.bin', label: 'پیوست تحویل آزمایشی', integrityDueAt,
  } })
  await fs.writeFile('storage/private-media/' + delivery.storageKey, 'tampered')
  await checkStoreFileIntegrity()
  assert.equal((await db.productFile.findUniqueOrThrow({ where: { id: catalog.id } })).integrityStatus, 'OK')
  assert.equal((await db.orderDeliveryFile.findUniqueOrThrow({ where: { id: delivery.id } })).integrityStatus, 'CHANGED')
  await fs.writeFile('var/professional/file-integrity.private.json', JSON.stringify({
    baseURL: quality.baseURL, adminCookies: quality.adminCookies, buyerCookies: quality.buyerCookies,
    productId: product.id, orderId: quality.orderId,
  }), { mode: 0o600 })
  console.log('Synthetic integrity fixture ready')
}
seed().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
