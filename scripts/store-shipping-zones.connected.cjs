// Connected regression: real module owners + PostgreSQL; only identity and external boundaries are mocked.
const assert = require('node:assert/strict')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

const databaseUrl = process.env.DATABASE_URL || ''
assert(/^postgres(?:ql)?:/.test(databaseUrl), 'DATABASE_URL must point to PostgreSQL')
assert(/(?:test|check)/i.test(new URL(databaseUrl).pathname), 'refusing to run against a database not named test/check')
assert(typeof process.getuid !== 'function' || process.getuid() !== 0, 'connected regressions must run as a non-root user')
const db = new PrismaClient()
const settingKey = 'shipping.carriers.v1'
let previousSetting
let auditFault = false
const fixture = { users: [], products: [], orders: [] }

async function main() {
  const saved = await db.setting.findUnique({ where: { key: settingKey } })
  previousSetting = saved?.value ?? null

  const mocks = {
    '@/platform/database/prisma': { db },
    // Saving without an audit context keeps this external identity/audit boundary unused.
    '@/platform/audit/server': { auditAdminStrict: async () => { if (auditFault) throw Error('injected shipment audit fault'); return {} } },
    react: { ...require('react'), cache: fn => fn },
    '@/platform/observability/logger': { logEvent: () => {} },
  }
  const load = source(mocks)
  const settingsApi = load('src/modules/shipping/server/carriers/settings.ts')
  const quoteApi = load('src/modules/shipping/server/carriers/quotes.ts')
    const shipmentApi = load('src/modules/shipping/server/carriers/commands.ts')
    const parcelApi = load('src/modules/shipping/server/carriers/parcels.ts')
    const trackingApi = load('src/modules/shipping/server/carriers/read.ts')
    const packingApi = load('src/modules/store/server/packing.ts')
  const domain = load('src/modules/shipping/domain/carriers.ts')
  const original = await settingsApi.getCarrierSettings()

  try {
    const carrier = structuredClone(domain.DEFAULT_CARRIERS.find(item => item.id === 'post-pishtaz'))
    carrier.enabled = true
    carrier.zones = { city: true, province: true, country: true }
    carrier.areaIds = ['radius-test']
    carrier.excludeAreaIds = []
    carrier.pricing = 'flat'
    carrier.flatRial = 120000
    carrier.extraRial = 0
    carrier.freeOverRial = 0
    const testSettings = {
      ...original,
      enabled: true,
      originProvince: 'تهران', originCity: 'تهران',
      originPin: { lat: 35.6892, lng: 51.389 },
      carriers: [carrier],
      freeRules: [],
      areas: [
        { id: 'radius-test', label: 'Radius', enabled: true, priority: 10, shape: 'radius', radiusKm: 20 },
        { id: 'polygon-test', label: 'Polygon', enabled: true, priority: 5, shape: 'polygon', polygon: [
          { lat: 35.5, lng: 51.2 }, { lat: 35.5, lng: 51.6 }, { lat: 35.9, lng: 51.6 }, { lat: 35.9, lng: 51.2 },
        ] },
      ],
    }
    await settingsApi.saveCarrierSettings(testSettings)

    // Checkout snapshots may carry coordinates as decimal strings; the quote boundary normalizes them.
    const savedCoordinateQuote = await quoteApi.checkoutCarrier({
      lines: [], dest: { province: 'تهران', city: 'تهران', lat: '35.6892', lng: '51.389' },
      itemMinor: 100000n, currency: 'IRT',
    })
    assert.equal(savedCoordinateQuote.carrierId, carrier.id)
    assert.equal(savedCoordinateQuote.feeMinor, 12000n)

    const outOfRadius = await quoteApi.quoteOptions({
      lines: [], dest: { province: 'تهران', city: 'تهران', lat: 36.2, lng: 51.7 },
      itemMinor: 100000n, currency: 'IRT',
    })
    assert.equal(outOfRadius.options.some(option => option.ok), false, 'geo area carrier must reject an out-of-area destination')

    const polygonCarrier = { ...carrier, id: 'polygon-test-carrier', areaIds: ['polygon-test'] }
    await settingsApi.saveCarrierSettings({ ...testSettings, carriers: [polygonCarrier] })
    const polygonQuote = await quoteApi.checkoutCarrier({
      lines: [], dest: { province: 'البرز', city: 'کرج', lat: 35.7, lng: 51.4 },
      itemMinor: 100000n, currency: 'IRT',
    })
    assert.equal(polygonQuote.carrierId, polygonCarrier.id, 'polygon area accepts an interior point')

    const collect = { ...carrier, id: 'collect-test', pricing: 'collect', extraRial: 30000, areaIds: [], zones: { city: true, province: true, country: true } }
    await settingsApi.saveCarrierSettings({ ...testSettings, carriers: [collect] })
    const collectQuote = await quoteApi.checkoutCarrier({
      lines: [], dest: { province: 'تهران', city: 'تهران' }, itemMinor: 100000n, currency: 'IRT', memberFree: true,
    })
    assert.equal(collectQuote.collect, true)
    assert.equal(collectQuote.feeMinor, 3000n, 'only configured extra fees are charged now; collect amount is due to the carrier')

    const freeCarrier = { ...carrier, id: 'free-test', areaIds: [], pricing: 'flat', flatRial: 120000, zones: { city: true, province: true, country: true } }
    await settingsApi.saveCarrierSettings({
      ...testSettings, carriers: [freeCarrier],
      freeRules: [{ id: 'free-everywhere', enabled: true, label: 'Free', minRial: 500000, area: 'country', cities: [], carrierIds: [freeCarrier.id], startsAt: '', endsAt: '' }],
    })
    const freeQuote = await quoteApi.checkoutCarrier({
      lines: [], dest: { province: 'فارس', city: 'شیراز' }, itemMinor: 50000n, currency: 'IRT',
    })
    assert.equal(freeQuote.feeMinor, 0n, 'configured free-shipping threshold applies to matching items')

    const buyer = await db.user.create({ data: { email: `shipping-buyer-${Date.now()}@invalid.test`, passwordHash: 'unused', role: 'CUSTOMER' } })
    fixture.users.push(buyer.id)
    const actor = await db.user.create({ data: { email: `shipping-staff-${Date.now()}@invalid.test`, passwordHash: 'unused', role: 'ADMIN' } })
    fixture.users.push(actor.id)
    const makePaidPhysicalOrder = async suffix => {
      const product = await db.product.create({ data: { slug: `shipping-${suffix}-${Date.now()}`, name: 'Shipping fixture', kind: 'PHYSICAL', currency: 'IRT', priceMinor: 1000n, price: 1000, stock: 5 } })
      fixture.products.push(product.id)
      const order = await db.order.create({ data: {
        userId: buyer.id, productId: product.id, status: 'PAID', totalAmount: 2000, totalMinor: 2000n, currency: 'IRT',
        lines: { create: { line: 0, productId: product.id, name: 'Shipping fixture', variantName: '', kind: 'PHYSICAL', quantity: 2, currency: 'IRT', unitPriceMinor: 1000n, totalMinor: 2000n, deviceIdentifiers: '[]' } },
        productDelivery: { create: { status: 'PENDING', address: JSON.stringify({ recipient: 'Private Receiver', phone: '09121111111', province: 'تهران', city: 'تهران', address: 'Private Street 12', postalCode: '1111111111' }) } },
      } })
      fixture.orders.push(order.id)
      await db.$transaction(tx => packingApi.recordCounterPacking(tx, order.id, actor.id, true))
      return order
    }
    const parcelOrder = await makePaidPhysicalOrder('parcels')
    auditFault = true
    await assert.rejects(shipmentApi.createShipment({ orderId: parcelOrder.id, carrier: freeCarrier.id, actorId: actor.id, parcels: 2, audit: { req: {}, actor } }), /injected shipment audit fault/)
    auditFault = false
    assert.equal(await db.shipment.count({ where: { orderId: parcelOrder.id } }), 0)
    assert.equal((await db.productDelivery.findUniqueOrThrow({ where: { orderId: parcelOrder.id } })).status, 'PENDING', 'waybill and PACKED transition roll back together')
    const shipment = await shipmentApi.createShipment({
      orderId: parcelOrder.id, carrier: freeCarrier.id, actorId: actor.id,
      packages: [{ trackingCode: 'DUPETRACK001' }, { trackingCode: 'CHILDTRACK002' }],
    })
    const parcels = await db.shipmentParcel.findMany({ where: { shipmentId: shipment.id }, orderBy: { position: 'asc' } })
    assert.equal(parcels.length, 2)
    const trackingNotice = await db.userNotification.findFirstOrThrow({ where: { userId: buyer.id, kind: 'SHIPMENT_TRACKING' } })
    assert(!trackingNotice.bodyFa.includes('Private Receiver') && !trackingNotice.bodyFa.includes('09121111111'))
    assert.equal(await db.backgroundJob.count({ where: { dedupeKey: `notification:${trackingNotice.id}:sms` } }), 1, 'tracking uses the canonical idempotent SMS queue')
    await assert.rejects(db.shipmentParcel.create({ data: { shipmentId: shipment.id, position: 51, carrier: freeCarrier.id, carrierName: freeCarrier.name } }), /constraint|check/i)
    await parcelApi.updateShipmentParcel({ shipmentId: shipment.id, parcelId: parcels[0].id, version: parcels[0].version, status: 'PICKED_UP', actorId: actor.id })
    await assert.rejects(
      parcelApi.updateShipmentParcel({ shipmentId: shipment.id, parcelId: parcels[0].id, version: parcels[0].version, status: 'IN_TRANSIT', actorId: actor.id }),
      error => error.status === 409 || error.code === 'CONFLICT',
      'stale parcel version is rejected',
    )
    const picked = await db.shipmentParcel.findUniqueOrThrow({ where: { id: parcels[0].id } })
    await parcelApi.updateShipmentParcel({ shipmentId: shipment.id, parcelId: picked.id, version: picked.version, status: 'DELIVERED', actorId: actor.id })
    assert.notEqual((await db.productDelivery.findUniqueOrThrow({ where: { orderId: parcelOrder.id } })).status, 'DELIVERED', 'one delivered parcel does not close fulfilment')
    const secondParcel = await db.shipmentParcel.findUniqueOrThrow({ where: { id: parcels[1].id } })
    await parcelApi.updateShipmentParcel({ shipmentId: shipment.id, parcelId: secondParcel.id, version: secondParcel.version, status: 'PICKED_UP', actorId: actor.id })
    const secondPicked = await db.shipmentParcel.findUniqueOrThrow({ where: { id: secondParcel.id } })
    await parcelApi.updateShipmentParcel({ shipmentId: shipment.id, parcelId: secondPicked.id, version: secondPicked.version, status: 'DELIVERED', actorId: actor.id })
    assert.equal((await db.productDelivery.findUniqueOrThrow({ where: { orderId: parcelOrder.id } })).status, 'DELIVERED', 'fulfilment closes only after every package is delivered')

    const publicResult = await trackingApi.publicTracking('DUPETRACK001')
    assert(publicResult, 'public lookup by a child parcel code resolves the shipment')
    const publicText = JSON.stringify(publicResult)
    for (const privateValue of ['Private Receiver', '09121111111', 'Private Street 12', '1111111111']) assert(!publicText.includes(privateValue), `public tracking omits ${privateValue}`)
    const duplicateOrder = await makePaidPhysicalOrder('ambiguous')
    await shipmentApi.createShipment({ orderId: duplicateOrder.id, carrier: freeCarrier.id, actorId: actor.id, packages: [{ trackingCode: 'DUPETRACK001' }] })
    assert.equal(await trackingApi.publicTracking('DUPETRACK001'), null, 'ambiguous carrier code fails closed')

    const legacyOrder = await makePaidPhysicalOrder('legacy')
    const legacy = await db.shipment.create({ data: { orderId: legacyOrder.id, waybill: `LEGACY-${legacyOrder.id}`, carrier: freeCarrier.id, carrierName: freeCarrier.name, trackingCode: 'LEGACYCODE001', status: 'IN_TRANSIT', parcels: 3, feeMinor: 12000n, currency: 'IRT', receiver: '{}', sender: '{}' } })
    const sql = require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../prisma/migrations/20270424120000_shipping_areas_parcels/migration.sql'), 'utf8')
    const backfill = sql.slice(sql.indexOf('INSERT INTO "ShipmentParcel"')).trim().replace(/;$/, ` WHERE s.id = ${legacy.id};`)
    await db.$executeRawUnsafe(backfill)
    const migrated = await db.shipmentParcel.findMany({ where: { shipmentId: legacy.id }, orderBy: { position: 'asc' } })
    assert.equal(migrated.length, 3); assert.deepEqual(migrated.map(row => row.trackingCode), ['LEGACYCODE001', '', ''])
    assert(migrated.every(row => row.status === 'IN_TRANSIT' && row.version === 1))
    assert.equal((await db.order.findUniqueOrThrow({ where: { id: legacyOrder.id } })).totalMinor, legacyOrder.totalMinor, 'legacy parcel backfill preserves paid totals')

    console.log('Store shipping PostgreSQL: quote areas/pricing, paid packed-order dispatch, multi-package partial/all delivery, stale parcel version, and public child-code privacy/ambiguity passed; delivery-slot capacity race not covered.')
  } finally {
    try {
      const notices = await db.userNotification.findMany({ where: { userId: { in: fixture.users } }, select: { id: true } })
      await db.backgroundJob.deleteMany({ where: { dedupeKey: { in: notices.flatMap(row => ['sms', 'email', 'push'].map(channel => `notification:${row.id}:${channel}`)) } } })
      await db.userNotification.deleteMany({ where: { userId: { in: fixture.users } } })
      await db.shipmentEvent.deleteMany({ where: { shipment: { orderId: { in: fixture.orders } } } })
      await db.shipmentParcel.deleteMany({ where: { shipment: { orderId: { in: fixture.orders } } } })
      await db.shipment.deleteMany({ where: { orderId: { in: fixture.orders } } })
      await db.orderPackingCheck.deleteMany({ where: { orderId: { in: fixture.orders } } })
      await db.orderEvent.deleteMany({ where: { orderId: { in: fixture.orders } } })
      await db.productDelivery.deleteMany({ where: { orderId: { in: fixture.orders } } })
      await db.orderLine.deleteMany({ where: { orderId: { in: fixture.orders } } })
      await db.order.deleteMany({ where: { id: { in: fixture.orders } } })
      await db.product.deleteMany({ where: { id: { in: fixture.products } } })
      await db.auditLog.deleteMany({ where: { actorUserId: { in: fixture.users } } })
      await db.user.deleteMany({ where: { id: { in: fixture.users } } })
    } finally {
      if (previousSetting === null || previousSetting === undefined) await db.setting.deleteMany({ where: { key: settingKey } })
      else await db.setting.upsert({ where: { key: settingKey }, create: { key: settingKey, value: previousSetting }, update: { value: previousSetting } })
    }
  }
}

main().catch(error => { console.error(error.stack || error); process.exitCode = 1 }).finally(() => db.$disconnect())
