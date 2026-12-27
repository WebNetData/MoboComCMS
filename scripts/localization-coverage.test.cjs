const assert = require('node:assert/strict')
const { test } = require('node:test')
const load = require('./connected-source-loader.cjs')()
const { translatedLocales } = load('src/i18n/publication-languages.ts')
const { extensionCatalog } = load('src/extensions/generated/catalog.ts')
const { extensionDictionaryCoverage, extensionCardCoverage, extensionAdminMenuCoverage } = load('src/i18n/extension-card-coverage.ts')
const { expertServiceCopy, expertServiceCoverage } = load('src/modules/store/domain/expert-service-copy.ts')
const { storeWorkflowNoticeCopy } = load('src/modules/notifications/domain/store-workflow-notice-copy.ts')
const { storeFulfillmentNoticeCopy } = load('src/modules/notifications/domain/store-fulfillment-notice-copy.ts')

test('dynamic status and expense keys count once and stay in the consuming surface', () => {
  const inventory = require('../src/i18n/extension-dictionary-usage.generated.json')
  const { dictionaries } = load('src/i18n/dictionaries.ts')
  for (const [surface, namespace] of [['interface', /^st[A-Z_]+$/], ['admin', /^exp[A-Z_]+$/]]) {
    const expected = Object.keys(dictionaries.fa).filter(key => namespace.test(key)).sort()
    assert.ok(expected.length > 0)
    const actual = inventory['core:' + surface].keys.filter(key => namespace.test(key))
    assert.deepEqual(actual, expected)
    assert.ok(!inventory['core:public'].keys.some(key => namespace.test(key)))
  }
})

test('each extension has three distinct inventories and no credited fallback', () => {
  const sources = require('../src/i18n/extension-dictionary-usage.generated.json')
  for (const { id } of [...extensionCatalog, { id: 'core' }]) {
    const groups = extensionDictionaryCoverage(id, translatedLocales)
    assert.deepEqual(groups.map(row => row.surface), ['public', 'admin', 'interface'])
    for (const { surface, snapshot } of groups) {
      const inventory = sources[id + ':' + surface]
      assert.equal(snapshot.total, inventory.total + inventory.keys.length)
      assert.equal(snapshot.live.ar, 0)
      assert.ok(snapshot.live.en <= snapshot.total)
    }
  }
  const sample = { id: 'test', name: 'نام', nameEn: 'Name', description: 'توضیح',
    adminMenu: { title: 'منو', titleEn: 'Menu', items: [{ label: 'پیوند' }] } }
  for (const scan of [extensionCardCoverage, extensionAdminMenuCoverage]) {
    assert.deepEqual(scan(sample, ['en', 'fr']), { total: 2, live: { en: 1, fr: 0 } })
  }
})

test('fixed order controls and exact notification templates cover every selectable edition', () => {
  const coverage = expertServiceCoverage(translatedLocales)
  const order = { kind: 'STORE_EXPERT_FOLLOWUP', titleFa: 'زمان پیگیری سفارش ۱٬۲۳۴ رسیده است',
    bodyFa: 'گفت‌وگوی سفارش را بررسی و مرحلهٔ بعد را مشخص کنید.', href: '/admin/store/orders/1234', dedupeKey: 'store-expert-followup:1234:2' }
  const feedback = { kind: 'STORE_DELIVERY_FEEDBACK', titleFa: 'از خریدتان چه تجربه‌ای داشتید؟',
    bodyFa: 'برای ثبت نظر دربارهٔ خرید، جزئیات سفارش را باز کنید.', href: '/dashboard/orders/12', dedupeKey: 'store-delivery-feedback:12' }
  const consultation = { kind: 'STORE_EXPERT_CONSULTATION', dedupeKey: 'store-consultation:9:decision', titleFa: 'پاسخ مشاوره ثبت شد',
    bodyFa: 'مشاورهٔ داخلی سفارش را بررسی کنید.', href: '/admin/store/orders/12' }
  for (const locale of translatedLocales) {
    const copy = expertServiceCopy(locale)
    assert.equal(coverage.live[locale], coverage.total)
    assert.equal(Object.keys(copy).length, coverage.total)
    assert.ok(copy.security && copy.review && copy.pause && copy.conversation)
    for (const [source, resolve] of [[order, storeWorkflowNoticeCopy], [consultation, storeWorkflowNoticeCopy], [feedback, storeFulfillmentNoticeCopy]]) {
      const result = resolve(source, locale)
      assert.ok(result?.body && result.title && !result.title.includes('{order}'), locale)
      assert.equal(resolve({ ...source, bodyFa: source.bodyFa + ' متن شخصی' }, locale), undefined)
    }
    assert.equal(storeWorkflowNoticeCopy({ ...order, href: '/admin/store/orders/12' }, locale), undefined)
    assert.equal(storeFulfillmentNoticeCopy({ ...feedback, href: '/dashboard/orders/13' }, locale), undefined)
  }
})
