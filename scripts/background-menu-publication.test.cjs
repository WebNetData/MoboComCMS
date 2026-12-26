const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const loadSource = require('./connected-source-loader.cjs')

const siteKey = 'site.config.v1'
const megaKey = 'site.megamenu.v1'
const actor = { id: 8, email: 'owner@example.invalid' }
const link = (id, href, fa, fields = {}) => ({ id, href, label: { fa, en: '' }, ...fields })

function fixture({ site, mega, manual = [] }) {
  const rows = new Map(Object.entries({ ...(site ? { [siteKey]: site } : {}), ...(mega ? { [megaKey]: mega } : {}) }))
  const revisions = []
  const audit = []
  const calls = []
  let enabled = true
  let lease = true
  let beforeFallback = () => {}
  let afterProvider = () => {}
  let invalid = false
  const reader = data => ({
    setting: { findUnique: async ({ where }) => data.has(where.key) ? { key: where.key, value: JSON.stringify(data.get(where.key)) } : null },
    backgroundJob: { findMany: async ({ where }) => manual.filter(job => job.dedupeKey.endsWith(where.dedupeKey.endsWith)) },
    data,
  })
  const db = { ...reader(rows), async $transaction(save, options) {
    assert.equal(options.isolationLevel, 'Serializable')
    const tx = reader(new Map(structuredClone([...rows])))
    await save(tx)
    for (const [key, value] of tx.data) rows.set(key, value)
  } }
  class JsonSettingMutationError extends Error {}
  const menuOwner = {
    MEGA_MENU_SETTINGS_KEY: megaKey,
    megaCustomItemKey: id => `custom-${id}`,
    getBackgroundCategoryLinks: async (section, config, reader, allows) => {
      if (section !== 'blog' || !config.sections.blog.nodeOverrides.c1 || !await allows('/blog?category=sample')) return []
      return [{ id: 'c1', href: '/blog?category=sample', label: { fa: 'دسته نمونه', en: '', ...config.sections.blog.nodeOverrides.c1?.localizedLabels } }]
    },
    invalidateSectionBars() {},
  }
  const allows = href => !href.startsWith('/dashboard/') && !href.startsWith('/missing')
  const load = loadSource({
    '@/platform/database/prisma': { db },
    '@/extensions/server/modules': { isModuleEnabled: async () => true },
    '@/modules/ai/server/generation': {
      async generateBackgroundCopy(prompt, _signal, check) {
        beforeFallback()
        await check()
        const segments = JSON.parse(prompt.user).segments
        calls.push(segments.map(segment => segment.text))
        assert.ok(segments.every(segment => Object.keys(segment).sort().join() === 'maxLength,text'))
        afterProvider()
        return { text: JSON.stringify({ translations: segments.map(() => invalid ? '<script>' : 'Translated') }) }
      },
    },
    '@/modules/content/server/revisions': { recordRevision: async event => revisions.push(event) },
    '@/modules/content/server/translations/background-authority': {
      backgroundPublicationEnabled: async () => enabled,
      backgroundTranslationActor: async () => actor,
      backgroundTranslationLocales: async () => ['en'],
    },
    '@/modules/content/server/translations/editions': { siteEditions: async () => ({ codes: ['en'] }) },
    '@/modules/content/server/translations/glossary': { glossary: async () => '' },
    '@/modules/settings/server': { JsonSettingMutationError, invalidateSettingsCache: async () => {},
      async updateJsonSetting(key, work, { transaction }) {
        const stored = transaction.data.get(key) ?? {}
        await work(stored, transaction)
        transaction.data.set(key, stored)
      },
    },
    '@/modules/settings/server/configuration-history': { configurationSnapshot: value => value },
    '@/modules/site/config/history': { siteSettingsSnapshot: value => value },
    '@/modules/site/config/store': { SITE_KEY: siteKey, getSiteConfigFrom: async reader => reader.data.get(siteKey) },
    '@/platform/audit/server': { auditSystemStrict: async event => audit.push(event) },
    './assistant-menu': { siteMenuRevision: value => createHash('sha256').update(JSON.stringify(value)).digest('hex') },
    '@/modules/navigation/server/megamenu': menuOwner,
    './menu-translation-policy': { menuTranslationKey: ({ scope, locale }) => `${scope}:${locale}` },
    './public-menu-translation-links': { publicTranslationLinks: async () => allows, publicCategoryTranslationLinks: async () => allows },
  })
  const { defaultSite } = load('src/modules/site/config/defaults.ts')
  if (site) rows.set(siteKey, { ...defaultSite, footer: [], ...site })
  const { publishNextMenuTranslation } = load('src/modules/navigation/server/background-menu-translation.ts')
  return {
    rows, revisions, audit, calls,
    run: () => publishNextMenuTranslation('en', actor.id, async () => lease),
    fallbackRevocation: () => { beforeFallback = () => { lease = false } },
    writeRevocation: () => { afterProvider = () => { enabled = false } },
    invalidReply: () => { invalid = true },
  }
}

async function main() {
  const links = [
    link('public', '/blog', 'مجله', { description: { fa: 'توضیحات', en: '' } }),
    link('private', '/dashboard/private', 'خصوصی', { children: [link('child', '/blog', 'زیرمنوی خصوصی')] }),
    link('disabled', '/blog', 'غیرفعال', { enabled: false }),
    link('manual', '/blog', 'ویرایش دستی', { label: { fa: 'ویرایش دستی', en: 'Manual' } }),
    link('marked', '/blog', 'مدیریت شده', { translationMarks: { label: { en: 'a'.repeat(48) } } }),
    link('unsafe-label', '/blog', 'https://private.invalid/reference'),
  ]
  const site = { navigation: links, customConfiguration: 'keep' }
  const standard = fixture({ site })
  assert.equal(await standard.run(), 'published')
  assert.deepEqual(standard.calls, [['مجله']])
  const saved = standard.rows.get(siteKey)
  assert.equal(saved.navigation[0].label.en, 'Translated')
  assert.equal(saved.navigation[0].href, '/blog')
  assert.equal(saved.navigation[0].description.en, '')
  assert.deepEqual(saved.navigation.slice(1), links.slice(1))
  assert.equal(saved.customConfiguration, 'keep')
  assert.equal(standard.revisions[0].entityType, 'settings-site')
  assert.equal(standard.audit[0].action, 'navigation.translation.background.publish')

  const pending = fixture({ site, manual: [{ dedupeKey: 'manual:navigation.translate-draft:99:navigation:en', status: 'QUEUED' }] })
  assert.equal(await pending.run(), 'idle')
  assert.deepEqual(pending.calls, [])
  const lostLease = fixture({ site })
  lostLease.fallbackRevocation()
  assert.equal(await lostLease.run(), 'skipped')
  assert.deepEqual(lostLease.calls, [])
  const switchedOff = fixture({ site })
  switchedOff.writeRevocation()
  assert.equal(await switchedOff.run(), 'skipped')
  assert.equal(switchedOff.rows.get(siteKey).navigation[0].label.en, '')
  assert.deepEqual(switchedOff.revisions, [])
  const malformed = fixture({ site })
  malformed.invalidReply()
  await assert.rejects(malformed.run, /output invalid/)
  assert.deepEqual(malformed.audit, [])

  const categories = fixture({ mega: { meta: 'keep', sections: { blog: { nodeOverrides: { c1: { icon: 'heart', extra: 'keep' } } } } } })
  assert.equal(await categories.run(), 'published')
  const mega = categories.rows.get(megaKey)
  assert.equal(mega.sections.blog.nodeOverrides.c1.localizedLabels.en, 'Translated')
  assert.equal(mega.sections.blog.nodeOverrides.c1.extra, 'keep')
  assert.equal(mega.meta, 'keep')
  assert.equal(categories.revisions[0].entityType, 'settings-navigation')
  console.log('Scheduled public menu publication assertions passed.')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
