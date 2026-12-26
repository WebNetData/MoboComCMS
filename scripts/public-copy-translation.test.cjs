const assert = require('node:assert/strict')
const test = require('node:test')
const loader = require('./connected-source-loader.cjs')

function fixture(locale = 'es') {
  const site = structuredClone(loader()('src/modules/site/config/defaults.ts').defaultSite)
  site.tagline = { fa: 'پیشنهاد ۱۲۳', en: 'Existing English' }
  site.copyright = { fa: 'حقوق', en: 'Copyright', es: 'Revisado' }
  site.announcement = { enabled: false, text: { fa: 'خصوصی', en: '' }, link: { href: '/', label: { fa: 'پنهان', en: '' } } }
  site.sections = [{ id: 'hidden', enabled: false, kind: 'hero', eyebrow: { fa: 'خصوصی', en: '' }, title: { fa: 'خصوصی', en: '' },
    description: { fa: 'خصوصی', en: '' }, action: { href: '/', label: { fa: 'خصوصی', en: '' } }, items: [], image: '', formSlug: '' }]
  site.sections.push({ ...structuredClone(site.sections[0]), id: 'products', kind: 'products', enabled: true })
  let calls = 0, revisions = 0, audits = 0, active = true
  const mocks = {
    '@/platform/database/prisma': { db: {} },
    '@/modules/settings/server': { updateJsonSetting: async (_, action) => action(site, {}) },
    '@/modules/content/server/translations/background-authority': {
      backgroundPublicationEnabled: async () => active, backgroundTranslationActor: async () => ({ id: 1 }),
      backgroundTranslationLocales: async () => [locale],
    },
    '@/modules/content/server/translations/glossary': { glossary: async () => '' },
    '@/modules/content/server/revisions': { recordRevision: async () => { revisions++ } },
    '@/platform/audit/server': { auditSystemStrict: async () => { audits++ } },
    '@/extensions/server/state': { getPublicExtensionRuntime: async () => ({ announcement: { enabled: true }, store: { enabled: true, paths: ['/products'] } }) },
    '@/modules/catalog/server/storefront': { storefrontEnabledFrom: async () => false },
    './maintenance': { closedSectionPlugins: async () => new Set() },
    '@/extensions/server/modules': { isModuleEnabled: async () => true },
    '../config/store': { SITE_KEY: 'site.config.v1', getSiteConfigFrom: async () => site },
    '../config/history': { siteSettingsSnapshot: x => structuredClone(x) },
    './builder-preview': { resolveBuilderDoc: async () => null }, './theme-templates': { resolvePlacedPage: async () => null },
    '@/modules/ai/server/generation': { generateBackgroundCopy: async (prompt, signal, check) => {
      await check()
      calls++
      assert.doesNotMatch(prompt.user, /پنهان|خصوصی|حقوق/)
      const segments = JSON.parse(prompt.user).segments.map(({ id, text }) =>
        ({ id, text: 'Texto ' + (text.match(/⟦\d+⟧/g) || []).join(' ') }))
      if (state.revoke) active = false
      if (state.invalid) segments[0].text = '<html>'
      if (state.edit) site.tagline.es = 'Manual'
      return { text: JSON.stringify({ segments }) }
    } },
  }
  const { publishNextSiteCopy } = loader(mocks)('src/modules/site/server/public-copy-translation.ts')
  const state = { site, run: () => publishNextSiteCopy(locale, 1, async () => true), counts: () => [calls, revisions, audits] }
  return state
}

test('public site copy is persisted once and retains manual translations and placeholders', async () => {
  const state = fixture()
  assert.equal(await state.run(), 'published')
  assert.equal(state.site.tagline.es, 'Texto ۱۲۳')
  assert.equal(state.site.copyright.es, 'Revisado')
  assert.equal(state.site.announcement.text.es, undefined)
  assert.equal(state.site.sections[0].description.es, undefined)
  assert.equal(await state.run(), 'idle')
  assert.deepEqual(state.counts(), [1, 1, 1])
})
test('storefront off excludes products even when the Store module and landing sections are enabled', async () => {
  const state = fixture('en')
  assert.equal(await state.run(), 'idle')
  assert.deepEqual(state.counts(), [0, 0, 0])
})
test('public site copy refuses changed settings, revocation and markup', async () => {
  for (const mode of ['edit','revoke','invalid']) {
    const state = fixture()
    state[mode] = true
    if (mode === 'invalid') await assert.rejects(state.run(), /Invalid public site translation/)
    else assert.equal(await state.run(), 'skipped')
    assert.equal(state.site.tagline.es, mode === 'edit' ? 'Manual' : undefined)
    assert.deepEqual(state.counts(), [1, 0, 0])
  }
})
