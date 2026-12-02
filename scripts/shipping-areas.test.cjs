const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')

const cache = new Map()
function load(relative) {
  const candidate = path.resolve(__dirname, '..', relative)
  const file = relative.endsWith('.ts') ? candidate : fs.existsSync(`${candidate}.ts`) ? `${candidate}.ts` : path.join(candidate, 'index.ts')
  if (cache.has(file)) return cache.get(file).exports
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText
  const mod = { exports: {} }
  cache.set(file, mod)
  const localRequire = (specifier) => specifier.startsWith('@/') ? load(`src/${specifier.slice(2)}`) : specifier.startsWith('.') ? load(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(file), specifier))) : require(specifier)
  new Function('require', 'module', 'exports', source)(localRequire, mod, mod.exports)
  return mod.exports
}

const areas = load('src/modules/shipping/domain/delivery-areas')
const carriers = load('src/modules/shipping/domain/carriers')
const quoteServer = load('src/modules/shipping/server/carrier-quotes')
const base = (patch = {}) => carriers.normalizeCarrierSettings({ enabled: true, originProvince: 'تهران', originCity: 'تهران', carriers: [{ id: 'courier', enabled: true, kind: 'local', zones: { city: true, province: true, country: true }, rates: { city: { baseRial: 100_000, perKgRial: 0 }, province: { baseRial: 200_000, perKgRial: 0 }, country: { baseRial: 300_000, perKgRial: 0 } } }], ...patch })

test('free progress only advertises a reachable threshold and waits for geographic eligibility', () => {
  const settings = base({ freeRules: [{ id: 'geo', enabled: true, minRial: 500000, area: 'country', areaIds: ['near'], carrierIds: [] }] })
  assert.deepEqual(carriers.freeShippingOffers(settings, new Date()), [], 'a cart without an address cannot promise a geographic offer')
  const carrier = { ...settings.carriers[0], freeOverRial: 500000, maxOrderRial: 400000 }
  const input = { origin: { province: 'تهران', city: 'تهران' }, dest: { province: 'تهران', city: 'تهران' }, itemRial: 300000, weightGrams: 500 }
  assert.equal(carriers.quote(carrier, input).remainingRial, undefined, 'cannot reach free shipping above the method maximum')
  const free = carriers.quote({ ...carrier, maxOrderRial: 0 }, { ...input, itemRial: 500000 })
  assert(free.free); assert.equal(free.remainingRial, undefined, 'already free needs no more-spend prompt')
})

test('legacy saved carrier settings stay routable without pins or area config', () => {
  const settings = carriers.normalizeCarrierSettings({ enabled: true, carriers: [{ id: 'post-pishtaz', enabled: true }] })
  const result = carriers.quotes(settings, { dest: { province: 'تهران', city: 'تهران' }, weightGrams: 500, itemRial: 1_000_000 })[0]
  assert.equal(result.ok, true)
  assert.equal(settings.originPin, null)
  assert.deepEqual(settings.areas, [])
  assert.deepEqual(settings.carriers[0].areaIds, [])
  assert.equal(settings.carriers[0].allowFragile, true)
  assert.equal(settings.carriers[0].allowBulky, true)
})

test('radius areas use exact origin pin; missing origin or destination is explicit', () => {
  const area = areas.normalizeDeliveryArea({ id: 'near', label: 'Near', shape: 'radius', radiusKm: 50 })
  const settings = base({ originPin: { lat: 35.6892, lng: 51.389 }, areas: [area], carriers: [{ id: 'courier', enabled: true, areaIds: ['near'], zones: { city: true, province: true, country: true }, rates: { city: { baseRial: 100_000 }, province: { baseRial: 200_000 }, country: { baseRial: 300_000 } } }] })
  const noOrigin = carriers.quotes({ ...settings, originPin: null }, { dest: { province: 'تهران', city: 'کرج' }, destGeo: { lat: 35.8, lng: 51.0 }, weightGrams: 1000, itemRial: 0 })[0]
  assert.equal(noOrigin.ok, false)
  assert.equal(noOrigin.reasonCode, 'ORIGIN_PIN_REQUIRED')
  const noDest = carriers.quotes(settings, { dest: { province: 'تهران', city: 'کرج' }, weightGrams: 1000, itemRial: 0 })[0]
  assert.equal(noDest.reasonCode, 'DESTINATION_PIN_REQUIRED')
  const inside = carriers.quotes(settings, { dest: { province: 'تهران', city: 'کرج' }, destGeo: { lat: 35.8, lng: 51.0 }, weightGrams: 1000, itemRial: 0 })[0]
  assert.equal(inside.ok, true)
  assert.equal(inside.areaId, 'near')
  const outside = carriers.quotes(settings, { dest: { province: 'تهران', city: 'کرج' }, destGeo: { lat: 36.3, lng: 52.3 }, weightGrams: 1000, itemRial: 0 })[0]
  assert.equal(outside.reasonCode, 'AREA_NOT_SERVED')
})

test('polygon edges count inside, polygons validate bounds, point count and radius', () => {
  const polygon = [{ lat: 32, lng: 51.2 }, { lat: 32, lng: 51.3 }, { lat: 38, lng: 51.3 }, { lat: 38, lng: 51.2 }]
  assert.equal(areas.pointInPolygon({ lat: 32, lng: 51.25 }, polygon), true)
  assert.equal(areas.normalizeDeliveryArea({ id: 'edge', label: 'Edge', enabled: true, priority: 1, shape: 'polygon', polygon }), null, 'this polygon exceeds the 300km maximum radius')
  const small = [{ lat: 35.6, lng: 51.2 }, { lat: 35.6, lng: 51.3 }, { lat: 35.7, lng: 51.3 }, { lat: 35.7, lng: 51.2 }]
  assert.ok(areas.normalizeDeliveryArea({ id: 'small', label: 'Small', shape: 'polygon', polygon: small }))
  assert.equal(areas.normalizeDeliveryArea({ id: 'bad', label: 'Bad', shape: 'polygon', polygon: [{ lat: 24, lng: 51 }, { lat: 35, lng: 51 }, { lat: 35, lng: 52 }] }), null)
  assert.equal(areas.normalizeDeliveryArea({ id: 'many', label: 'Many', shape: 'polygon', polygon: Array.from({ length: 101 }, (_, i) => ({ lat: 35 + i / 1000, lng: 51 + i / 1000 })) }), null)
  assert.equal(areas.normalizeDeliveryArea({ id: 'cross', label: 'Cross', shape: 'polygon', polygon: [{ lat: 35, lng: 51 }, { lat: 35.1, lng: 51.1 }, { lat: 35, lng: 51.1 }, { lat: 35.1, lng: 51 }] }), null, 'self-intersecting polygons fail validation')
})

test('places areas normalize names and city exclusions override province matches', () => {
  const area = areas.normalizeDeliveryArea({ id: 'province', label: 'Province', shape: 'places', provinces: ['استان تهران'], excludeCities: ['شهر ری'] })
  assert.equal(areas.areaMatches(area, { province: 'تهران', city: 'شهرک اندیشه' }), true)
  assert.equal(areas.areaMatches(area, { province: 'تهران', city: 'ري' }), false)
  assert.equal(areas.normalizePlaceName('يک شهرک'), 'یکشهرک')
  assert.equal(areas.normalizePlaceName('شهرک اندیشه'), 'شهرکاندیشه', 'do not strip a real city name prefix')
})

test('carrier allowed areas union by priority; exclusions and inactive references fail closed', () => {
  const settings = base({ areas: [
    { id: 'low', label: 'Low', enabled: true, priority: 1, shape: 'places', cities: ['کرج'] },
    { id: 'high', label: 'High', enabled: true, priority: 9, shape: 'places', cities: ['کرج'] },
    { id: 'deny', label: 'Deny', enabled: true, priority: 1, shape: 'places', cities: ['کرج'] },
  ], carriers: [{ id: 'courier', enabled: true, areaIds: ['low', 'high'], zones: { city: true, province: true, country: true } }] })
  const selected = carriers.quotes(settings, { dest: { province: 'البرز', city: 'کرج' }, weightGrams: 1000, itemRial: 0 })[0]
  assert.equal(selected.ok, true)
  assert.equal(selected.areaId, 'high')
  const excludedSettings = { ...settings, carriers: [{ ...settings.carriers[0], excludeAreaIds: ['deny'] }] }
  assert.equal(carriers.quotes(excludedSettings, { dest: { province: 'البرز', city: 'کرج' }, weightGrams: 1000, itemRial: 0 })[0].reasonCode, 'AREA_EXCLUDED')
  const inactive = { ...settings, areas: [{ ...settings.areas[0], enabled: false }] }
  assert.equal(carriers.quotes(inactive, { dest: { province: 'البرز', city: 'کرج' }, weightGrams: 1000, itemRial: 0 })[0].reasonCode, 'AREA_NOT_CONFIGURED')
  const dangling = carriers.normalizeCarrierSettings({ enabled: true, carriers: [{ id: 'courier', enabled: true, areaIds: ['deleted-area'] }] })
  assert.equal(dangling.carriers[0].areaIds[0], 'deleted-area', 'tolerant reads preserve unknown restrictions')
  assert.equal(carriers.quotes(dangling, { dest: { province: 'تهران', city: 'تهران' }, weightGrams: 1000, itemRial: 0 }).find(q => q.carrierId === 'courier').reasonCode, 'AREA_NOT_CONFIGURED')
})

test('strict settings writes reject malformed geometry, duplicate IDs and dangling references', () => {
  const good = { enabled: true, originPin: { lat: 35.6, lng: 51.4 }, areas: [{ id: 'teh', label: 'Tehran', enabled: true, priority: 1, shape: 'places', cities: ['تهران'] }], carriers: [{ id: 'courier', enabled: true, areaIds: ['teh'] }] }
  assert.equal(carriers.parseCarrierSettings(good).carriers[0].areaIds[0], 'teh')
  assert.throws(() => carriers.parseCarrierSettings({ ...good, originPin: { lat: 22, lng: 51 } }), error => error.code === 'INVALID_ORIGIN_PIN')
  assert.throws(() => carriers.parseCarrierSettings({ ...good, areas: [...good.areas, good.areas[0]] }), error => error.code === 'DUPLICATE_AREA_ID')
  assert.throws(() => carriers.parseCarrierSettings({ ...good, carriers: [{ id: 'courier', enabled: true, areaIds: ['missing'] }] }), error => error.code === 'UNKNOWN_AREA_REFERENCE')
})

test('fragile and bulky restrictions, free-rule area progress, and collect never becomes free', () => {
  const settings = base({ areas: [{ id: 'teh', label: 'تهران', enabled: true, priority: 1, shape: 'places', cities: ['تهران'] }], freeRules: [{ id: 'large', enabled: true, minRial: 5_000_000, area: 'country', areaIds: ['teh'] }], carriers: [
    { id: 'prepaid', enabled: true, zones: { city: true, province: true, country: true }, areaIds: ['teh'], allowFragile: false, freeOverRial: 10_000_000, rates: { city: { baseRial: 500_000 }, province: { baseRial: 500_000 }, country: { baseRial: 500_000 } } },
    { id: 'collect', enabled: true, pricing: 'collect', zones: { city: true, province: true, country: true }, extraRial: 120_000, rates: { city: { baseRial: 0 }, province: { baseRial: 0 }, country: { baseRial: 0 } } },
  ] })
  const destination = { province: 'تهران', city: 'تهران' }
  const fragile = carriers.quotes(settings, { dest: destination, weightGrams: 1000, itemRial: 2_000_000, fragile: true })
  assert.equal(fragile.find(q => q.carrierId === 'prepaid').reasonCode, 'FRAGILE_UNSUPPORTED')
  const bulkySettings = { ...settings, carriers: settings.carriers.map(carrier => carrier.id === 'prepaid' ? { ...carrier, allowBulky: false } : carrier) }
  assert.equal(carriers.quotes(bulkySettings, { dest: destination, weightGrams: 1000, itemRial: 2_000_000, bulky: true }).find(q => q.carrierId === 'prepaid').reasonCode, 'BULKY_UNSUPPORTED')
  const quote = carriers.quotes(settings, { dest: destination, weightGrams: 1000, itemRial: 2_000_000 }).find(q => q.carrierId === 'prepaid')
  assert.equal(quote.remainingRial, 3_000_000)
  const free = carriers.quotes(settings, { dest: destination, weightGrams: 1000, itemRial: 5_000_000 }).find(q => q.carrierId === 'prepaid')
  assert.equal(free.free, true)
  const priced = quoteServer.quoteCarrierOptions(settings, { dest: destination, weightGrams: 1000, itemMinor: 5_000_000n, currency: 'IRR', memberFree: true })
  const collect = priced.options.find(q => q.carrierId === 'collect')
  assert.equal(collect.free, false)
  assert.equal(collect.feeRial, 120_000)
  assert.equal(collect.feeMinor, 120_000n)
  const member = priced.options.find(q => q.carrierId === 'prepaid')
  assert.equal(member.feeMinor, 0n)
  assert.equal(member.free, true)
  assert.equal(Object.hasOwn(member, 'remainingRial'), false)
  const unsupported = quoteServer.quoteCarrierOptions(settings, { dest: destination, weightGrams: 1000, itemMinor: 5_000_000n, currency: 'USD' })
  assert.equal(unsupported.options.every(q => !q.ok && q.reasonCode === 'CURRENCY_UNSUPPORTED'), true)
})

test('new courier methods are templates only, disabled with zero tariffs', () => {
  for (const id of ['delivery-courier', 'snapp', 'darbast']) {
    const carrier = carriers.DEFAULT_CARRIER_SETTINGS.carriers.find(item => item.id === id)
    assert.ok(carrier)
    assert.equal(carrier.enabled, false)
    assert.equal(carrier.flatRial, 0)
    assert.ok(Object.values(carrier.rates).every(rate => rate.baseRial === 0 && rate.perKgRial === 0))
  }
})
