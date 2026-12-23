const assert = require('node:assert/strict')
const { NextRequest } = require('next/server')
const client = require(process.env.STUDIO_MENU_TEST_CLIENT || '@prisma/client')
assert(/navigation|check/i.test(new URL(process.env.DATABASE_URL).pathname), 'Use a disposable navigation fixture database')

const db = new client.PrismaClient()
const stamp = `menu-translation-${Date.now()}`
const users = []
const roleIds = []
const siteKey = 'site.config.v1'
const nativeSite = {
  navigation: [{ id: 'root', href: '/private-fixture-path', label: { fa: 'راهنما', en: 'Guide' },
    description: { fa: 'راهنمای خرید', en: 'Guide to purchasing' }, menuColumns: 3, children: [
      { id: 'child', href: '/buyers', label: { fa: 'خریداران', en: 'Buyers', ar: 'تعديل يدوي' } },
      { id: 'hidden', href: '/hidden', enabled: false, label: { fa: 'hidden-fixture-text', en: '' } },
    ] }],
  footer: [{ href: '/footer', label: { fa: 'پشتیبانی', en: 'Support' } }],
}
const publicCategories = [
  { key: 'c1', parentKey: null, label: 'موضوع‌ها', href: '/blog?category=topics', inMenu: true },
  { key: 'c2', parentKey: 'c1', label: 'آموزش‌ها', href: '/blog?category=guides', inMenu: true },
  { key: 'c3', parentKey: null, label: 'hidden-fixture-text', href: '/blog?category=off', inMenu: false },
  { key: 'c4', parentKey: null, label: 'hidden-fixture-text', href: '/blog?category=disabled-module', inMenu: true, available: false },
]
let viewer
let editions = ['ar', 'es']
let providerCalls = 0
let capacity = true
let freeReady = true
let aiEnabled = true
let onProvider
let original, capturedOriginal = false
const autoRows = new Map()

const load = require('./connected-source-loader.cjs')({
  '@prisma/client': client,
  '@/platform/database/prisma': { db },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: capacity }) },
  '@/platform/observability/logger': { logEvent: () => {}, requestIdFrom: () => stamp },
  react: { ...require('react'), cache: fn => fn },
  'next-auth/jwt': { getToken: async () => viewer ? { uid: viewer.id, authAt: Date.now(), authMethod: 'password' } : null },
  '@/extensions/server/modules': { isModuleEnabled: async id => id !== 'ai-assistant' || aiEnabled },
  '@/extensions/server/state': { getPublicExtensionRuntime: async () => ({}) },
  '@/modules/content/server/translations/editions': { siteEditions: async () => ({ codes: editions }) },
  '@/modules/content/server/translations/glossary': { glossary: async locale => locale === 'ar' ? 'راهنما: دليل' : '' },
  '@/modules/site/config/store': { getSiteConfigFrom: async reader => {
    const row = await reader.setting.findUniqueOrThrow({ where: { key: siteKey } })
    return JSON.parse(row.value)
  } },
  '@/modules/navigation/server/megamenu': {
    getMegaConfig: async () => ({ sections: { blog: { customItems: nativeSite.footer, nodeOverrides: {}, hiddenItems: [] } } }),
    getCategoryDraftLinks: async (_section, config) => load('src/modules/navigation/domain/category-translation.ts')
      .categoryDraftLinks(publicCategories, config.sections.blog),
  },
  './runtime': { runtimeOwnsBackgroundWork: () => true },
  '@/modules/ai/server/generation': {
    freeGenerationReady: async () => freeReady,
    generateWithoutPaidFallback: async (prompt, purpose, signal) => {
      assert.equal(purpose, 'translation')
      assert.equal(signal.aborted, false)
      providerCalls++
      const { segments: fields, glossary } = JSON.parse(prompt.user)
      if (prompt.system.includes('(ar)')) assert.equal(glossary, 'راهنما: دليل')
      assert(!JSON.stringify(fields).includes('fixture-path'))
      assert(!JSON.stringify(fields).includes('hidden-fixture-text'))
      assert(!JSON.stringify(fields).includes('تعديل يدوي'))
      assert(!JSON.stringify(fields).includes('previous'))
      await onProvider?.()
      return { text: JSON.stringify({ translations: fields.map(({ text }, index) => text === 'راهنمای تازه' ? 'عنوان جديد' : index ? 'وصف مترجم' : 'عنوان مترجم') }) }
    },
  },
})
const api = load('src/modules/navigation/server/http/menu-translation.ts')
const domain = load('src/modules/navigation/domain/menu-translation.ts')
const queue = load('src/modules/operations/server/queue.ts')
const { runAutomaticMenuTranslation } = load('src/modules/navigation/server/automatic-menu-translation.ts')
const { menuPolicyKey } = load('src/modules/navigation/server/menu-translation-policy.ts')
const { editMenuText } = load('src/modules/site/config/menu-translation-marks.ts')
const { filterMenu } = load('src/modules/site/config/menus.ts')
const { validateMenu } = load('src/modules/site/config/validation.ts')
const footerPolicyKey = menuPolicyKey({ scope: 'footer', locale: 'ar' })
const navigationTarget = { scope: 'navigation', locale: 'ar' }
const navigationPolicyKey = menuPolicyKey(navigationTarget)
const request = (verb, scope = 'navigation', locale = 'ar', origin = 'http://fixture.invalid') => {
  const url = 'http://fixture.invalid/api/admin/menu-translation?' + new URLSearchParams({ scope, locale })
  return new NextRequest(url, verb === 'GET' ? {} : {
    method: verb, headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ scope, locale }),
  })
}
const read = async (...query) => (await api.GET(request('GET', ...query))).json()
const coverage = (scope = 'navigation', locale = 'ar') => api.GET(new NextRequest(
  'http://fixture.invalid/api/admin/menu-translation?' + new URLSearchParams({ scope, locale, view: 'coverage' }),
))
const coverageAll = (scope = 'navigation') => api.GET(new NextRequest(
  'http://fixture.invalid/api/admin/menu-translation?' + new URLSearchParams({ scope, view: 'coverage-all' }),
))
const run = () => queue.runQueue(5000, [domain.MENU_TRANSLATION_JOB])
const setAutomatic = (automatic, origin = 'http://fixture.invalid', scope = 'footer') => api.PATCH(new NextRequest('http://fixture.invalid/api/admin/menu-translation', {
  method: 'PATCH', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ scope, locale: 'ar', automatic }),
}))

async function employee(name, permissions) {
  const role = await db.role.create({ data: { name: stamp + name, permissions } })
  roleIds.push(role.id)
  const user = await db.user.create({ data: {
    email: `${stamp}-${name}@example.invalid`, passwordHash: 'fixture-only', role: 'ADMIN', roleId: role.id, totpEnabledAt: new Date(),
  } })
  users.push(user.id)
  return user
}

async function save(value) {
  await db.setting.upsert({ where: { key: siteKey }, create: { key: siteKey, value: JSON.stringify(value) }, update: { value: JSON.stringify(value) } })
}

async function main() {
  original = await db.setting.findUnique({ where: { key: siteKey } })
  capturedOriginal = true
  for (const key of [footerPolicyKey, navigationPolicyKey, 'navigation.menu-translation.cursor.v1']) {
    autoRows.set(key, await db.setting.findUnique({ where: { key } }))
  }
  assert.equal(await db.backgroundJob.count({ where: { kind: domain.MENU_TRANSLATION_JOB } }), 0)
  await save(nativeSite)
  const manager = await employee('manager', 'settings.manage')
  const other = await employee('other', 'settings.manage')
  const section = await employee('section', 'cms.posts')
  assert.equal((await api.GET(request('GET'))).status, 403)
  assert.equal((await coverage()).status, 403)
  assert.equal((await coverageAll()).status, 403)
  viewer = section
  assert.equal((await api.POST(request('POST'))).status, 403)
  assert.equal((await coverage()).status, 403)
  assert.equal((await coverageAll()).status, 403)
  viewer = manager
  aiEnabled = false
  assert.equal((await api.GET(request('GET'))).status, 404)
  const initialCoverage = await coverage()
  assert.equal(initialCoverage.status, 200)
  assert.equal(initialCoverage.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await initialCoverage.json(), { current: 1, missing: 2, stale: 0 })
  const all = await coverageAll()
  assert.equal(all.status, 200)
  assert.equal(all.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await all.json(), { total: 3, nextAfter: null, counts: [
    { code: 'ar', live: 1, missing: 2, stale: 0, unpublished: 0, incomplete: 0 },
    { code: 'es', live: 0, missing: 3, stale: 0, unpublished: 0, incomplete: 0 },
  ] })
  assert.equal((await coverageAll('section:invalid')).status, 400)
  assert.equal((await coverage('footer', 'fr')).status, 404)
  assert.equal((await coverage('section:invalid')).status, 400)
  aiEnabled = true
  assert.equal((await api.POST(request('POST', 'navigation', 'ar', 'http://elsewhere.invalid'))).status, 403)
  assert.equal((await api.POST(request('POST', 'navigation', 'fr'))).status, 404)
  assert.equal((await api.POST(request('POST', 'section:invalid'))).status, 400)
  capacity = false
  assert.equal((await api.POST(request('POST'))).status, 429)
  assert.equal((await coverage()).status, 429)
  assert.equal((await coverageAll()).status, 429)
  capacity = true
  const accepted = await api.POST(request('POST'))
  assert.equal(accepted.status, 202)
  assert.equal(accepted.headers.get('cache-control'), 'private, no-store')
  assert.equal((await api.POST(request('POST'))).status, 202)
  assert.equal(await db.backgroundJob.count({ where: { kind: domain.MENU_TRANSLATION_JOB } }), 1)
  assert.equal(providerCalls, 0, 'generation happens only in the worker')
  viewer = other
  assert.equal((await read()).state, 'idle', 'another settings editor cannot read the requesting account’s draft')
  await run()
  assert.equal(providerCalls, 1)
  viewer = manager
  const result = await read()
  assert.equal(result.state, 'ready')
  const monitoring = (await queue.queueOverview()).recent.find(job => job.kind === domain.MENU_TRANSLATION_JOB)
  assert.equal(monitoring.result, '', 'generic monitoring does not expose a private translation draft')
  const candidates = await domain.menuTranslationCandidates(nativeSite.navigation, navigationTarget)
  assert.equal(await domain.menuTranslationBasis(candidates), result.basis)
  assert.equal(candidates.length, 2)
  const applied = await domain.applyMenuTranslations(nativeSite.navigation, 'ar', candidates, result.translations)
  assert.equal(applied[0].label.ar, 'عنوان مترجم')
  assert.equal(applied[0].description.ar, 'وصف مترجم')
  assert.equal(applied[0].children[0].label.ar, 'تعديل يدوي')
  assert.equal(applied[0].children[1].label.ar, undefined)
  assert.equal(applied[0].href, nativeSite.navigation[0].href)
  assert.equal(applied[0].menuColumns, 3)
  assert.match(applied[0].translationMarks.label.ar, /^[a-f0-9]{48}$/)
  assert.equal(applied[0].children[0].translationMarks, undefined)
  assert.equal(validateMenu(applied), true)
  assert.equal(validateMenu([{ ...applied[0], translationMarks: { label: { ar: 'invalid' } } }]), false)
  assert.equal(filterMenu(applied, () => true)[0].translationMarks, undefined, 'public navigation strips editorial metadata')
  assert.deepEqual(JSON.parse((await db.setting.findUniqueOrThrow({ where: { key: siteKey } })).value), nativeSite)
  assert.deepEqual(await (await coverage()).json(), { current: 1, missing: 2, stale: 0 })

  assert.equal((await api.POST(request('POST', 'navigation', 'es'))).status, 202)
  onProvider = () => save({ ...nativeSite, navigation: [{ ...nativeSite.navigation[0], label: { fa: 'عنوان جدید', en: '' } }] })
  await run()
  onProvider = undefined
  assert.equal((await read('navigation', 'es')).state, 'changed', 'a source edited during generation invalidates the result')
  assert.equal((await api.POST(request('POST', 'section:blog'))).status, 202)
  await db.user.update({ where: { id: manager.id }, data: { role: 'USER' } })
  await run()
  assert.equal(providerCalls, 2, 'revocation prevents the provider call')
  await db.user.update({ where: { id: manager.id }, data: { role: 'ADMIN' } })
  assert.equal((await read('section:blog')).state, 'failed')
  assert.equal((await api.POST(request('POST', 'section:blog'))).status, 202)
  onProvider = () => db.user.update({ where: { id: manager.id }, data: { role: 'USER' } })
  await run()
  onProvider = undefined
  await db.user.update({ where: { id: manager.id }, data: { role: 'ADMIN' } })
  assert.equal(providerCalls, 3)
  assert.equal((await read('section:blog')).state, 'failed', 'revocation in flight prevents saving the response')

  assert.equal(await runAutomaticMenuTranslation(), 'disabled', 'automation starts off')
  assert.equal((await setAutomatic(true, 'http://elsewhere.invalid')).status, 403)
  viewer = section
  assert.equal((await setAutomatic(true)).status, 403)
  viewer = manager
  assert.deepEqual(await (await setAutomatic(true)).json(), { automatic: 'mine' })
  await db.user.update({ where: { id: manager.id }, data: { loginPolicy: '{"password":false}' } })
  assert.equal(await runAutomaticMenuTranslation(), 'authorization-required', 'revoking the captured method blocks the scheduler')
  await db.user.update({ where: { id: manager.id }, data: { loginPolicy: '{}' } })
  freeReady = false
  assert.equal(await runAutomaticMenuTranslation(), 'provider-unavailable')
  freeReady = true
  assert.equal(await runAutomaticMenuTranslation(), 'queued')
  assert.equal(await runAutomaticMenuTranslation(), 'idle', 'same source does not schedule twice')
  const newer = { ...nativeSite, footer: [{ ...nativeSite.footer[0], label: { fa: 'راهنمای خرید', en: 'Buying guide' } }] }
  await save(newer)
  assert.equal(await runAutomaticMenuTranslation(), 'busy', 'the newest source stays eligible while the older job is queued')
  await run()
  assert.equal(providerCalls, 3, 'the preceding publication does not reach the provider')
  assert.equal(await runAutomaticMenuTranslation(), 'queued')
  await run()
  assert.equal((await read('footer')).state, 'ready')
  assert.equal(providerCalls, 4)
  assert.equal(await runAutomaticMenuTranslation(), 'idle')
  viewer = other
  assert.deepEqual(await read('footer'), { state: 'idle', automatic: 'another' })
  viewer = manager

  await save(nativeSite)
  assert.equal(await runAutomaticMenuTranslation(), 'queued')
  assert.deepEqual(await (await setAutomatic(false)).json(), { automatic: 'off' })
  assert.deepEqual(await (await setAutomatic(true)).json(), { automatic: 'mine' })
  await run()
  assert.equal(providerCalls, 4, 're-enabling does not restore the preceding grant')
  assert.equal((await read('footer')).state, 'changed')
  assert.equal(await runAutomaticMenuTranslation(), 'queued')
  onProvider = () => setAutomatic(false)
  await run()
  onProvider = undefined
  assert.equal(providerCalls, 5)
  assert.deepEqual(await read('footer'), { state: 'changed', automatic: 'off' })
  assert.equal(await runAutomaticMenuTranslation(), 'disabled')
  assert.deepEqual(JSON.parse((await db.setting.findUniqueOrThrow({ where: { key: siteKey } })).value), nativeSite)
  assert.equal((await setAutomatic(true)).status, 200)
  assert.equal(await runAutomaticMenuTranslation(), 'queued')
  editions = []
  await run()
  assert.equal(providerCalls, 5)
  editions = ['ar', 'es']
  assert.equal(await runAutomaticMenuTranslation(), 'queued', 're-enabled language retries the same deferred source')
  await run()
  assert.equal(providerCalls, 6)
  assert.equal((await read('footer')).state, 'ready')
  await setAutomatic(false)
  await save({ ...nativeSite, navigation: applied })
  assert.deepEqual(await (await coverage()).json(), { current: 3, missing: 0, stale: 0 })
  assert.equal((await setAutomatic(true, 'http://fixture.invalid', 'navigation')).status, 200)
  assert.equal(await runAutomaticMenuTranslation(), 'idle', 'an unchanged accepted draft is never translated again')
  const editedSource = [{ ...applied[0], ...editMenuText(applied[0], 'label', 'fa', 'راهنمای تازه') }]
  await save({ ...nativeSite, navigation: editedSource })
  assert.deepEqual(await (await coverage()).json(), { current: 2, missing: 0, stale: 1 })
  assert.equal(await runAutomaticMenuTranslation(), 'queued')
  await run()
  const refreshed = await read()
  const refreshCandidates = await domain.menuTranslationCandidates(editedSource, navigationTarget)
  assert.deepEqual(refreshCandidates, [{ path: '0', field: 'label', text: 'راهنمای تازه', previous: 'عنوان مترجم' }])
  assert.equal(refreshed.basis, await domain.menuTranslationBasis(refreshCandidates))
  assert.deepEqual(refreshed.translations, ['عنوان جديد'])
  assert.equal(JSON.parse((await db.setting.findUniqueOrThrow({ where: { key: siteKey } })).value).navigation[0].label.ar, 'عنوان مترجم',
    'the scheduler does not write the editorial publication')
  const revised = await domain.applyMenuTranslations(editedSource, 'ar', refreshCandidates, refreshed.translations)
  assert.equal(revised[0].label.ar, 'عنوان جديد')
  assert.equal(revised[0].description.ar, 'وصف مترجم')
  assert.equal(revised[0].children[0].label.ar, 'تعديل يدوي')
  assert.equal(revised[0].translationMarks.description.ar, applied[0].translationMarks.description.ar)
  const priorMarkButEdited = [{ ...editedSource[0], label: { ...editedSource[0].label, ar: 'تحرير يدوي جديد' } }]
  assert.deepEqual(await domain.menuTranslationCandidates(priorMarkButEdited, navigationTarget), [],
    'a different target value is treated as authored even if a client retained its old mark')
  assert.deepEqual(await domain.applyMenuTranslations(priorMarkButEdited, 'ar', refreshCandidates, refreshed.translations), priorMarkButEdited)
  const manual = { ...editedSource[0], ...editMenuText(editedSource[0], 'label', 'ar', editedSource[0].label.ar) }
  assert.equal(manual.translationMarks.label, undefined)
  assert.deepEqual(await domain.menuTranslationCandidates([manual], navigationTarget), [])
  assert.deepEqual(await domain.applyMenuTranslations([manual], 'ar', refreshCandidates, refreshed.translations), [manual])
  const categoryDomain = load('src/modules/navigation/domain/category-translation.ts')
  const categoryTarget = { scope: 'categories:blog', locale: 'ar' }
  assert.equal((await api.POST(request('POST', categoryTarget.scope))).status, 202)
  await run()
  const categoryDraft = await read(categoryTarget.scope)
  const categoryLinks = categoryDomain.categoryDraftLinks(publicCategories, { nodeOverrides: {}, hiddenItems: [] })
  const categoryCandidates = await domain.menuTranslationCandidates(categoryLinks, categoryTarget)
  assert.deepEqual(await (await coverage(categoryTarget.scope)).json(), { current: 0, missing: 2, stale: 0 })
  assert.deepEqual(categoryCandidates.map(candidate => candidate.categoryKey), ['c1', 'c2'])
  assert.equal(categoryDraft.basis, await domain.menuTranslationBasis(categoryCandidates))
  const categoryPreview = await domain.applyMenuTranslations(categoryLinks, 'ar', categoryCandidates, categoryDraft.translations)
  const categoryOverrides = categoryDomain.categoryLabelOverride({}, categoryPreview[0], 'ar')
  assert.equal(categoryOverrides.localizedLabels.ar, 'عنوان مترجم')
  assert.match(categoryOverrides.translationMarks.label.ar, /^[a-f0-9]{48}$/)
  assert.equal(categoryPreview[0].href, publicCategories[0].href)
  editions = []
  assert.equal((await api.GET(request('GET'))).status, 404)
  assert.equal(domain.verifiedMenuTranslations(candidates, ['<b>wrong</b>', 'معنی']), null)
  const many = Array.from({ length: 20 }, (_, index) => ({ href: '/', label: { fa: `متن ${index}`, en: '' } }))
  assert.equal((await domain.menuTranslationCandidates(many, { scope: 'footer', locale: 'ar' })).length, 10)
  assert.deepEqual(await domain.menuTranslationCoverage(many, { scope: 'footer', locale: 'ar' }), { current: 0, missing: 20, stale: 0 })
  console.log('Menu translation: eligible category drafts, changed generated fields, manual ownership, private drafts, and authority cancellation passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.backgroundJob.deleteMany({ where: {
      kind: domain.MENU_TRANSLATION_JOB,
      OR: users.map(id => ({ payload: { contains: `"actorId":${id},` } })),
    } })
    await db.auditLog.deleteMany({ where: { actorUserId: { in: users } } })
    if (original) await db.setting.update({ where: { key: siteKey }, data: { value: original.value } })
    else if (capturedOriginal) await db.setting.deleteMany({ where: { key: siteKey } })
    for (const [key, row] of autoRows) {
      if (row) await db.setting.upsert({ where: { key }, create: { key, value: row.value }, update: { value: row.value } })
      else await db.setting.deleteMany({ where: { key } })
    }
    await db.user.deleteMany({ where: { id: { in: users } } })
    await db.role.deleteMany({ where: { id: { in: roleIds } } })
  } finally { await db.$disconnect() }
})
