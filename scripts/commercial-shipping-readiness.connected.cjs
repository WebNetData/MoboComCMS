const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /mobocom_pay_test_/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'shipops-' + randomUUID().slice(0, 8)
const settingKey = 'shipping.carriers.v1'
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  '@/modules/identity/server/admin-guard': {
    adminGuard: async (req, module, permissions) => module === 'store' && permissions.includes('orders.manage') && req.headers.get('x-fixture-role') === 'shipping'
      ? { admin: { id: 1 } } : { response: Response.json({}, { status: 403 }) },
  },
  '@/extensions/server/modules': { moduleGuard: async () => null, isModuleEnabled: async () => true },
})
const { GET_simulatorProducts: products, POST_simulatorQuote: quote } = load('src/modules/shipping/server/http/carriers.ts')
const { getCarrierSettings, saveCarrierSettings } = load('src/modules/shipping/server/carriers.ts')
const { findCarriers, findAreas, findFreeRules, readDestinationPoint, readSimulationQuantity } = load('src/modules/shipping/domain/admin-discovery.ts')
const fa = n => String(n).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[+digit])
function request(path, body, role = 'shipping') {
  return new NextRequest('http://localhost' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Host: 'localhost', Origin: 'http://localhost', 'Content-Type': 'application/json', 'x-fixture-role': role },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}
async function get(route, req, status = 200) {
  const res = await route(req)
  assert.equal(res.status, status, await res.clone().text())
  return res.json()
}
const counts = () => Promise.all([db.order.count(), db.invoice.count(), db.shipment.count(), db.cart.count(), db.inventoryReservation.count()])

async function main() {
  const previous = await db.setting.findUnique({ where: { key: settingKey }, select: { value: true } })
  try {
    const now = new Date()
    const seed = await getCarrierSettings()
    const originPin = { lat: 36.46, lng: 52.86 }
    const area = { id: 'five-km', label: 'شعاع پنج کیلومتر', shape: 'radius', radiusKm: 5, enabled: true, priority: 2 }
    const otherArea = { id: 'outside', label: 'منطقه جانبی', shape: 'places', cities: ['بابل'], enabled: false, priority: 1 }
    const courier = {
      ...seed.carriers[0], id: 'test-courier', name: 'پيك مركز', kind: 'local', enabled: true, pricing: 'flat', flatRial: 5000,
      extraRial: 0, areaIds: [area.id], excludeAreaIds: [], minOrderRial: 0, maxOrderRial: 0, freeOverRial: 65000,
      zones: { city: true, province: true, country: true },
    }
    const freight = { ...courier, id: 'test-freight', name: 'باربری', kind: 'freight', pricing: 'collect', areaIds: [], extraRial: 1000, freeOverRial: 0 }
    const unavailable = { ...courier, id: 'test-not-eligible', name: 'حمل سبک', maxWeightGrams: 250 }
    const off = { ...freight, id: 'test-off', name: 'حمل غیرفعال', enabled: false, excludeAreaIds: [otherArea.id] }
    const rule = { id: 'rule-a', label: 'خرید ویژه', enabled: true, area: 'country', cities: [], carrierIds: [], areaIds: [], startsAt: '', endsAt: '', minRial: 90000 }
    const upcoming = { ...rule, id: 'rule-b', carrierIds: [courier.id], areaIds: [area.id], startsAt: new Date(+now + 60_000).toISOString(), minRial: 50000 }
    const cheaper = { ...rule, id: 'rule-c', minRial: 80000 }
    const ended = { ...rule, id: 'rule-d', endsAt: new Date(+now - 60_000).toISOString(), minRial: 65000 }
    const options = [courier, freight, unavailable, off], areas = [area, otherArea], rules = [rule, upcoming, cheaper, ended]
    await saveCarrierSettings({ ...seed, enabled: true, originProvince: 'مازندران', originCity: 'قائم‌شهر',
      originPin, freeRules: rules, areas, carriers: options })
    const saved = await db.setting.findUniqueOrThrow({ where: { key: settingKey }, select: { value: true } })
    assert.deepEqual(findCarriers(options, { q: 'پیک  مرکز', state: 'enabled', kind: 'local', pricing: 'flat', coverage: 'areas' }).map(row => row.id), [courier.id])
    assert.deepEqual(findCarriers(options, { q: '', state: 'disabled', kind: 'freight', pricing: 'collect', coverage: 'areas' }).map(row => row.id), [off.id])
    const areaFilters = { q: 'بابل', state: 'disabled', shape: 'places', setup: 'ready', used: 'linked' }
    assert.deepEqual(findAreas(areas, areaFilters, { origin: originPin, references: new Set(off.excludeAreaIds) }).map(row => row.id), [otherArea.id])
    assert.deepEqual(findAreas(areas, { q: '', state: 'enabled', shape: 'radius', setup: 'missing', used: 'unused' }, { origin: null, references: new Set() }).map(row => row.id), [area.id])
    const ruleFilters = { q: 'خرید', window: 'current', carrier: freight.id, coverage: 'places', sort: 'minimum' }
    assert.deepEqual(findFreeRules(rules, ruleFilters, now).map(row => row.id), [cheaper.id, rule.id])
    assert.deepEqual(findFreeRules(rules, { ...ruleFilters, window: 'upcoming', carrier: courier.id, coverage: 'areas' }, now).map(row => row.id), [upcoming.id])
    assert.deepEqual(findFreeRules(rules, { ...ruleFilters, window: 'closed' }, now).map(row => row.id), [ended.id])
    assert.deepEqual(rules.map(row => row.id), ['rule-a', 'rule-b', 'rule-c', 'rule-d'])

    const base = { kind: 'PHYSICAL', active: true, approval: 'APPROVED', price: 3500, priceMinor: 3500n, currency: 'IRT', weightGrams: 500, stock: 5 }
    const product = await db.product.create({ data: { ...base, slug: stamp + '-main', name: stamp + ' %_' } })
    await db.product.create({ data: { ...base, slug: stamp + '-similar', name: stamp + ' AB ' + product.id } })
    const privateProduct = await db.product.create({ data: { ...base, slug: stamp + '-private', name: stamp + ' %_', access: 'MEMBERS' } })
    const lookup = q => get(products, request('/?' + new URLSearchParams({ q })))
    assert.deepEqual((await lookup('#' + fa(product.id))).products.map(row => row.id), [product.id])
    assert.deepEqual((await lookup(String(product.id))).products.map(row => row.id), [product.id])
    assert.deepEqual((await lookup('%_')).products.map(row => row.id), [product.id])
    assert.deepEqual((await lookup(fa(privateProduct.id))).products, [])
    assert.equal((await products(request('/?q=' + product.id, null, 'denied'))).status, 403)
    const before = await counts()
    const point = readDestinationPoint('۳۶٫۴۶', '٥٢٫٨٦')
    assert.deepEqual(point, { valid: true, point: originPin })
    assert.equal(readDestinationPoint('۳۶٫۴۶', '').valid, false)
    assert.equal(readDestinationPoint('۴۱', '۵۲').valid, false)
    assert.equal(readSimulationQuantity('۲'), 2)
    for (const invalid of ['', '۰', '۲٫۵', '۱۰۱', '-۲']) assert.equal(readSimulationQuantity(invalid), null)
    const body = { province: 'مازندران', city: 'قائم‌شهر', geo: point.point, lines: [{ productId: product.id, quantity: readSimulationQuantity('۲') }] }
    const result = await get(quote, request('/', body))
    assert.equal(result.subtotal, 7000)
    assert.equal(result.lines[0].totalMinor, '7000')
    assert.equal(result.options.find(row => row.carrierId === courier.id).free, true)
    assert.equal(result.options.find(row => row.carrierId === freight.id).total, 7100)
    assert.equal(result.options.find(row => row.carrierId === unavailable.id).ok, false)
    assert.equal(result.options.some(row => row.carrierId === off.id), false)
    await get(quote, request('/', { ...body, geo: { lat: 41, lng: 52 } }), 400)
    await get(quote, request('/', { ...body, lines: [{ productId: privateProduct.id, quantity: 1 }] }), 404)
    assert.deepEqual(await counts(), before)
    assert.deepEqual(await db.setting.findUniqueOrThrow({ where: { key: settingKey }, select: { value: true } }), saved)
    console.log('Shipping setup and simulation: draft filters, stored order, real exact product lookups, exact quote totals and no new commerce state passed')
  } finally {
    await db.product.deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    if (previous) await db.setting.upsert({ where: { key: settingKey }, create: { key: settingKey, value: previous.value }, update: previous })
    else await db.setting.deleteMany({ where: { key: settingKey } })
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
