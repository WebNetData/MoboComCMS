const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript-api')

const cache = new Map()
function load(relative) {
  const file = path.resolve(__dirname, '..', relative.endsWith('.ts') ? relative : `${relative}.ts`)
  if (cache.has(file)) return cache.get(file).exports
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText
  const mod = { exports: {} }
  cache.set(file, mod)
  const localRequire = (specifier) => (specifier.startsWith('@/') ? load(`src/${specifier.slice(2)}`) : require(specifier))
  new Function('require', 'module', 'exports', source)(localRequire, mod, mod.exports)
  return mod.exports
}
const c = load('src/modules/shipping/domain/carriers')
const settings = (patch = {}) => c.normalizeCarrierSettings({ enabled: true, originProvince: 'تهران', originCity: 'تهران', ...patch })
const byId = (list, id) => list.find((item) => item.carrierId === id)

test('zones: same city, same province, other province (Persian spelling variants match)', () => {
  const origin = { province: 'تهران', city: 'تهران' }
  assert.equal(c.zoneOf(origin, { province: 'تهران', city: 'تهران' }), 'city')
  assert.equal(c.zoneOf(origin, { province: 'تهران', city: 'اسلامشهر' }), 'province')
  assert.equal(c.zoneOf(origin, { province: 'اصفهان', city: 'اصفهان' }), 'country')
  assert.equal(c.zoneOf({ province: 'کرمان', city: 'کرمان' }, { province: 'كرمان', city: 'شهر كرمان' }), 'city', 'Arabic kaf and a "شهر" prefix')
})

test('parcel weight uses product weights, a default for unknown ones and packaging; billing rounds kg up', () => {
  assert.equal(c.parcelWeight([{ weightGrams: 400, quantity: 2 }, { weightGrams: 0, quantity: 1 }], { packagingGrams: 200, defaultWeightGrams: 500 }), 1500)
  assert.equal(c.chargeableKg(1), 1)
  assert.equal(c.chargeableKg(1000), 1)
  assert.equal(c.chargeableKg(1001), 2)
})

test('rates: base covers the first kilo, each further kilo adds; cheapest first', () => {
  const list = c.quotes(settings(), { dest: { province: 'اصفهان', city: 'اصفهان' }, weightGrams: 2500, itemRial: 5_000_000 })
  const pishtaz = byId(list, 'post-pishtaz')
  assert.equal(pishtaz.ok, true)
  assert.equal(pishtaz.zone, 'country')
  assert.equal(pishtaz.feeRial, 700_000 + 2 * 180_000)
  assert.equal(byId(list, 'tipax').feeRial, 1_500_000 + 2 * 300_000)
  const fees = list.filter((item) => item.ok).map((item) => item.feeRial)
  assert.deepEqual(fees, [...fees].sort((a, b) => a - b))
})

test('local couriers only inside their cities; weight limits; free-shipping threshold', () => {
  const s = settings({ carriers: [
    { id: 'alopeyk', enabled: true, kind: 'local', cities: ['تهران', 'کرج'] },
    { id: 'courier', enabled: true, kind: 'local', cities: [] },
    { id: 'tipax', enabled: true, freeOverRial: 10_000_000 },
    { id: 'post-pishtaz', enabled: true, maxWeightGrams: 1000 },
  ] })
  const tehran = c.quotes(s, { dest: { province: 'تهران', city: 'تهران' }, weightGrams: 800, itemRial: 1 })
  assert.equal(byId(tehran, 'alopeyk').ok, true)
  assert.equal(byId(tehran, 'courier').ok, true)
  assert.equal(byId(tehran, 'courier').scheduled, true)
  const shiraz = c.quotes(s, { dest: { province: 'فارس', city: 'شیراز' }, weightGrams: 800, itemRial: 1 })
  assert.equal(byId(shiraz, 'alopeyk').ok, false)
  assert.equal(byId(shiraz, 'courier').ok, false)
  const heavy = c.quotes(s, { dest: { province: 'فارس', city: 'شیراز' }, weightGrams: 5000, itemRial: 20_000_000 })
  assert.equal(byId(heavy, 'post-pishtaz').ok, false, 'over the weight limit')
  assert.equal(byId(heavy, 'tipax').feeRial, 0)
  assert.equal(byId(heavy, 'tipax').free, true)
  assert.equal(heavy[0].carrierId, 'tipax', 'available and cheapest first')
})

test('fees convert to the order currency; Toman rounds up', () => {
  assert.equal(c.rialToMinor(700_005, 'IRT'), 70_001n)
  assert.equal(c.rialToMinor(700_000, 'IRR'), 700_000n)
  assert.equal(c.rialToMinor(700_000, 'USD'), null)
})

test('settings are sanitised (tracking URLs need https and {code})', () => {
  const s = c.normalizeCarrierSettings({ carriers: [{ id: 'X<b>', name: '<i>ok</i>', enabled: true, trackingUrl: 'javascript:alert(1)//{code}' }, { id: 'tipax', trackingUrl: 'https://t.example/{code}', rates: { city: { baseRial: -5 } } }] })
  assert.equal(s.enabled, false, 'off unless switched on')
  assert.equal(s.carriers[0].id, 'xb')
  assert.doesNotMatch(s.carriers[0].name, /[<>]/)
  assert.equal(s.carriers[0].trackingUrl, '')
  assert.equal(s.carriers[1].trackingUrl, 'https://t.example/{code}')
  assert.equal(s.carriers[1].rates.city.baseRial, 0)
  assert.equal(c.trackingLink('https://t.example/{code}', 'A B'), 'https://t.example/A%20B')
})

test('waybill numbers carry a check digit', () => {
  const code = c.waybillNumber(123, new Date('2026-10-05T10:00:00Z'))
  assert.match(code, /^MC261005000123\d$/)
  assert.equal(c.validWaybill(code), true)
  assert.equal(c.validWaybill(code.slice(0, -1) + ((Number(code.slice(-1)) + 1) % 10)), false)
  assert.deepEqual(c.nextShipmentStatuses('READY'), ['PICKED_UP', 'CANCELLED'])
  assert.deepEqual(c.nextShipmentStatuses('DELIVERED'), ['RETURNED'])
})

test('Code 128-B barcode: start, data, checksum and stop symbols', () => {
  const bars = c.code128('MC1')
  // (start + 3 data + checksum) × 11 modules + stop (13 modules)
  assert.equal(bars.reduce((sum, width) => sum + width, 0), 5 * 11 + 13)
  assert.deepEqual(bars.slice(0, 6), [2, 1, 1, 2, 1, 4], 'start B')
  assert.deepEqual(bars.slice(-7), [2, 3, 3, 1, 1, 1, 2], 'stop')
})

test('checkout re-prices the carrier on the server', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', 'src/modules/checkout/server/checkout.ts'), 'utf8')
  assert.match(source, /shippingMinor = carrier\.feeMinor/)
  assert.match(source, /checkoutCarrier\(\{ carrierId: carrier\.carrierId/)
})

test('free shipping by order size and place: the store city, its province, listed cities or everywhere', () => {
  const settings = c.normalizeCarrierSettings({ enabled: true, originProvince: 'مازندران', originCity: 'قائم‌شهر', carriers: [{ id: 'post-pishtaz', enabled: true }, { id: 'tipax', enabled: true }], freeRules: [
    { id: 'home', minRial: 50_000_000, area: 'city', label: 'ارسال رایگان در قائم‌شهر' },
    { id: 'region', minRial: 80_000_000, area: 'cities', cities: ['ساری', 'بابل'], carrierIds: ['tipax'] },
    { id: 'bad', minRial: 0, area: 'country' },
    { id: 'old', minRial: 1, area: 'country', endsAt: '2020-01-01' },
  ] })
  assert.deepEqual(settings.freeRules.map((rule) => rule.id), ['home', 'region', 'old'], 'a rule without a minimum is dropped')
  const now = new Date('2026-10-27T10:00:00Z')
  const price = (dest, itemRial) => Object.fromEntries(c.quotes(settings, { dest, weightGrams: 1200, itemRial, now }).filter((q) => q.ok).map((q) => [q.carrierId, q.free ? q.freeBy || 'free' : q.feeRial]))
  const home = { province: 'مازندران', city: 'قائمشهر' }
  assert.equal(price(home, 49_999_990)['post-pishtaz'] > 0, true, 'below the minimum the fee stays')
  assert.deepEqual(price(home, 50_000_000), { 'post-pishtaz': 'ارسال رایگان در قائم‌شهر', tipax: 'ارسال رایگان در قائم‌شهر' }, 'in the store city every carrier is free; the city name matches without its space')
  assert.equal(price({ province: 'مازندران', city: 'آمل' }, 90_000_000)['tipax'] > 0, true, 'another city of the province is not the store city')
  const sari = price({ province: 'مازندران', city: 'ساری' }, 90_000_000)
  assert.equal(sari.tipax, 'ارسال رایگان در ساری، بابل', 'listed cities, with the place in words when the rule has no text')
  assert.equal(sari['post-pishtaz'] > 0, true, 'only the rule\'s carriers')
  assert.equal(price({ province: 'تهران', city: 'تهران' }, 900_000_000)['post-pishtaz'] > 0, true, 'an ended rule does nothing')
  const offers = c.freeShippingOffers(settings, now)
  assert.deepEqual(offers.map((offer) => [offer.id, offer.place]), [['home', 'در قائم‌شهر'], ['region', 'در ساری، بابل، با تیپاکس']], 'open offers, lowest minimum first, with required carrier named')
  assert.deepEqual(c.freeShippingOffers({ ...settings, enabled: false }, now), [], 'nothing to tell while carriers are off')
})

test('full control: routes, places, flat and hand-set fees, extras, order range and freight paid on delivery', () => {
  const origin = { province: 'مازندران', city: 'قائم‌شهر' }
  const base = c.normalizeCarrierSettings({ enabled: true, originProvince: origin.province, originCity: origin.city, carriers: [] })
  assert.deepEqual(base.carriers, [], 'an empty saved list stays empty')
  const make = (patch) => c.normalizeCarrierSettings({ enabled: true, originProvince: origin.province, originCity: origin.city, carriers: [{ id: 'x', enabled: true, kind: 'express', rates: { city: { baseRial: 100_000, perKgRial: 10_000, etaMin: 0, etaMax: 1 }, province: { baseRial: 200_000, perKgRial: 20_000, etaMin: 1, etaMax: 2 }, country: { baseRial: 300_000, perKgRial: 30_000, etaMin: 2, etaMax: 4 } }, ...patch }] }).carriers[0]
  const q = (carrier, dest, itemRial = 10_000_000, weightGrams = 2500) => c.quote(carrier, { origin, dest, weightGrams, itemRial })
  const home = { province: 'مازندران', city: 'قائمشهر' }, sari = { province: 'مازندران', city: 'ساری' }, tehran = { province: 'تهران', city: 'تهران' }

  // a courier in town at a fixed price
  const courier = make({ kind: 'local', zones: { city: true }, pricing: 'flat', flatRial: 400_000 })
  assert.equal(q(courier, home).feeRial, 400_000, 'flat fee, weight ignored')
  assert.equal(q(courier, sari).ok, false, 'not outside the city')
  // freight out of town, paid by the receiver, with a fee for taking the parcel to the office
  const freight = make({ kind: 'freight', zones: { province: true, country: true }, pricing: 'collect', extraRial: 150_000, freeOverRial: 1 })
  assert.equal(q(freight, home).ok, false, 'not inside the city')
  const out = q(freight, tehran)
  assert.ok(out.ok && out.collect === true && out.feeRial === 150_000 && out.free === false, 'collect: only the extra now, never free')
  // places: only / except
  assert.equal(q(make({ placeMode: 'only', provinces: ['مازندران'] }), tehran).ok, false, 'only the listed province')
  assert.equal(q(make({ placeMode: 'only', provinces: ['مازندران'] }), sari).ok, true)
  assert.equal(q(make({ placeMode: 'except', cities: ['ساری'] }), sari).ok, false, 'all but the listed city')
  assert.equal(q(make({ placeMode: 'only' }), tehran).ok, true, 'nothing listed = no limit')
  // hand-set fees: city beats its province; weight table otherwise, plus the extra
  const priced = make({ extraRial: 50_000, placeFees: [{ level: 'province', place: 'مازندران', feeRial: 120_000 }, { level: 'city', place: 'ساری', feeRial: 90_000 }] })
  assert.equal(q(priced, sari).feeRial, 140_000)
  assert.equal(q(priced, { province: 'مازندران', city: 'آمل' }).feeRial, 170_000)
  assert.equal(q(priced, tehran).feeRial, 300_000 + 2 * 30_000 + 50_000, 'zone table: base + whole extra kilos + extra')
  // order range
  const ranged = make({ minOrderRial: 5_000_000, maxOrderRial: 50_000_000 })
  assert.equal(q(ranged, tehran, 4_000_000).ok, false)
  assert.equal(q(ranged, tehran, 60_000_000).ok, false)
  assert.equal(q(ranged, tehran, 20_000_000).ok, true)
  // saved before this: a local courier keeps its city-only routes and its listed cities
  const legacy = c.normalizeCarrierSettings({ carriers: [{ id: 'alopeyk', enabled: true, kind: 'local', cities: ['تهران', 'کرج'] }] }).carriers[0]
  assert.deepEqual([legacy.zones, legacy.placeMode, legacy.pricing], [{ city: true, province: false, country: false }, 'only', 'zone'])
  // free rules outside the store city / everywhere but listed cities
  const rules = c.normalizeFreeRules([{ id: 'out', minRial: 1, area: 'outside' }, { id: 'but', minRial: 1, area: 'except', cities: ['ساری'] }])
  const now = new Date()
  assert.equal(c.freeRuleFor([rules[0]], { carrierId: 'x', origin, dest: home, itemRial: 5, now }), null)
  assert.equal(c.freeRuleFor([rules[0]], { carrierId: 'x', origin, dest: sari, itemRial: 5, now })?.id, 'out')
  assert.equal(c.freeRuleFor([rules[1]], { carrierId: 'x', origin, dest: sari, itemRial: 5, now }), null)
  assert.equal(c.freeAreaLabel(rules[1], origin), 'در همه‌جا به‌جز ساری')
  // templates get a free id and start off
  const added = c.presetCarrier('freight', ['freight'])
  assert.deepEqual([added.id, added.enabled, added.pricing], ['freight-2', false, 'collect'])
})
