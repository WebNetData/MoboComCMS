const fs = require('node:fs/promises')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const loadSource = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const load = loadSource({ '@/platform/database/prisma': { db } })
const carriers = load('src/modules/shipping/server/carriers.ts')
const fixture = 'var/professional/shipping-simulator.private.json'
const key = 'shipping.carriers.v1'
const counts = () => Promise.all([db.order.count(), db.invoice.count(), db.cart.count(), db.shipment.count(), db.inventoryReservation.count()])

async function main() {
  if (process.argv[2] === 'verify') {
    const f = JSON.parse(await fs.readFile(fixture, 'utf8'))
    try { assert.deepEqual(await counts(), f.before); console.log('Simulator did not create an order, invoice, cart, reservation or shipment') }
    finally {
      if (f.previous) await db.setting.upsert({ where: { key }, create: { key, value: f.previous.value }, update: { value: f.previous.value } })
      else await db.setting.deleteMany({ where: { key } })
    }
    return
  }
  const f = JSON.parse(await fs.readFile('var/professional/quality.private.json', 'utf8'))
  assert.equal(f.baseURL, 'http://localhost:3128')
  const slug = 'simulator-ui-' + randomUUID()
  const product = await db.product.create({ data: {
    name: 'جعبه آزمایشی ' + slug.slice(-6), slug, kind: 'PHYSICAL', active: true, approval: 'APPROVED',
    price: 2500, priceMinor: 2500n, currency: 'IRT', weightGrams: 500, stock: 5,
    variants: { create: [
      { sku: slug + '-a', name: 'طرح پایه', price: 2500, priceMinor: 2500n },
      { sku: slug + '-b', name: 'طرح ویژه', price: 3500, priceMinor: 3500n },
    ] },
  }, include: { variants: { orderBy: { id: 'asc' } } } })
  const previous = await db.setting.findUnique({ where: { key }, select: { value: true } })
  const original = await carriers.getCarrierSettings()
  const courier = {
    ...original.carriers[0], id: 'sim-courier', name: 'پیک آزمایشی', enabled: true, pricing: 'flat', flatRial: 5000,
    extraRial: 0, areaIds: ['sim-radius'], minOrderRial: 0, maxOrderRial: 0, freeOverRial: 65000,
    zones: { city: true, province: true, country: true },
  }
  await carriers.saveCarrierSettings({
    ...original, enabled: true, originProvince: 'مازندران', originCity: 'قائم‌شهر',
    originPin: { lat: 36.46, lng: 52.86 }, freeRules: [],
    areas: [{ id: 'sim-radius', label: 'شعاع پنج کیلومتر', shape: 'radius', radiusKm: 5, enabled: true, priority: 1 }],
    carriers: [courier, { ...courier, id: 'sim-freight', name: 'باربری آزمایشی', pricing: 'collect', areaIds: [], extraRial: 1000, freeOverRial: 0 }],
  })
  await fs.writeFile(fixture, JSON.stringify({
    baseURL: f.baseURL, cookies: f.adminCookies, productId: product.id, name: product.name, variantId: product.variants[1].id,
    previous, before: await counts(),
  }), { mode: 0o600 })
  console.log('Synthetic simulator fixture ready')
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => db.$disconnect())
