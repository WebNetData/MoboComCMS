const assert = require('node:assert/strict')
const source = require('./connected-source-loader.cjs')

function fixture({ publish = true, settings = {}, onProvider = () => {}, onBeforeFallback = () => {}, lease = true, published = true, successText = '', malformed = false } = {}) {
  const form = {
    id: 1, title: 'فرم نمونه', slug: 'public-form-fixture', description: 'راهنما https://example.invalid/guide',
    fields: '[{"id":"private","type":"hidden","label":"PRIVATE HIDDEN COPY"}]',
    published, successText, settings: JSON.stringify(settings),
  }
  const rows = new Map()
  const calls = []
  const audit = []
  const reader = data => ({
    siteForm: {
      findMany: async () => form.published ? [form] : [],
      findUnique: async () => form,
    },
    setting: {
      findMany: async ({ where }) => where.key.in.filter(key => data.has(key)).map(key => data.get(key)),
      findUnique: async ({ where }) => data.get(where.key) ?? null,
      create: async ({ data: row }) => { assert.ok(!data.has(row.key)); data.set(row.key, row) },
    },
  })
  const db = {
    ...reader(rows),
    $queryRaw: async () => {},
    $transaction: async (run, options) => {
      assert.equal(options.isolationLevel, 'Serializable')
      const staged = new Map(rows)
      const result = await run({ ...reader(staged), $queryRaw: async () => {} })
      for (const [key, value] of staged) rows.set(key, value)
      return result
    },
  }
  const provider = kind => async prompt => {
    calls.push(kind)
    assert.doesNotMatch(prompt.user, /PRIVATE HIDDEN COPY|example\.invalid|entry_id/)
    onProvider({ form, rows, disable: () => { publish = false } })
    const segments = JSON.parse(prompt.user).segments.map(({ id, text }) => ({
      id, text: ['Translated', ...(text.match(/⟦\d+⟧/g) ?? [])].join(' '),
    }))
    return { text: JSON.stringify({ segments: malformed ? segments.slice(1) : segments }) }
  }
  const load = source({
    '@/platform/database/prisma': { db },
    '@/extensions/server/modules': { isModuleEnabled: async () => true },
    '@/modules/content/server/translations/background-authority': {
      backgroundPublicationEnabled: async () => publish,
      backgroundTranslationActor: async () => ({ id: 1 }),
      backgroundTranslationLocales: async () => ['en'],
    },
    '@/modules/content/server/translations/generation-claims': {
      withTranslationClaim: async (_scope, _target, run) => run(async () => true),
    },
    '@/modules/content/server/translations/glossary': { glossary: async () => '' },
    '@/modules/content/server/translations/editions': { siteEditions: async () => ({ codes: ['en'] }) },
    '@/platform/audit/server': { auditSystemStrict: async event => audit.push(event.action) },
    '@/modules/ai/server/generation': {
      AiError: class extends Error {},
      async generateBackgroundCopy(prompt, _signal, beforeFallback) {
        onBeforeFallback({ disable: () => { publish = false }, loseLease: () => { lease = false } })
        await beforeFallback()
        return provider('background')(prompt)
      },
      generateWithoutPaidFallback: provider('free'),
    },
  })
  const { nextFormDraft, prepareBackgroundFormDraft } = load('src/modules/forms/server/localization-background.ts')
  const { formPublication, formTranslationSource } = load('src/modules/forms/server/localization.ts')
  const { parseForm } = load('src/modules/forms/domain/forms.ts')
  const candidate = () => nextFormDraft('en', 0)
  return {
    calls, audit, candidate,
    run: () => prepareBackgroundFormDraft({ id: 1, locale: 'en', source: formTranslationSource(parseForm(form)).source, version: 0 }, 1, async () => lease),
    publicResult: () => formPublication(parseForm(form), 'en'),
    state: () => JSON.parse(rows.get('forms.translation.1.en')?.value ?? 'null'),
  }
}

async function main() {
  const automatic = fixture()
  assert.ok((await automatic.candidate()).target)
  assert.equal(await automatic.run(), 'published')
  assert.deepEqual(automatic.calls, ['background'])
  assert.deepEqual(automatic.audit, ['forms.translation.background.publish'])
  assert.equal((await automatic.publicResult()).form.title, 'Translated')
  assert.equal((await automatic.publicResult()).translations.en, '/en/forms/public-form-fixture')
  assert.deepEqual(automatic.state().draft.values, automatic.state().live.values)
  assert.equal(await automatic.run(), 'skipped')
  assert.equal((await automatic.candidate()).target, null)
  assert.deepEqual(automatic.calls, ['background'])

  const defaultMode = fixture({ publish: false })
  assert.equal(await defaultMode.run(), 'draft-created')
  assert.deepEqual(defaultMode.calls, ['free'])
  assert.equal(defaultMode.state().live, null)

  const manual = fixture({ successText: 'فرم با شماره {entry_id} ثبت شد.' })
  assert.equal(await manual.run(), 'draft-created')
  assert.equal(manual.state().live, null)
  assert.equal(manual.state().draft.values.success, undefined)

  const malformed = fixture({ malformed: true })
  await assert.rejects(malformed.run, error => error.status === 502)
  assert.equal(malformed.state(), null)
  assert.deepEqual(malformed.audit, [])

  for (const fixtureOptions of [
    { settings: { requireLogin: true } }, { published: false }, { lease: false },
    { onBeforeFallback: ({ disable }) => disable() },
    { onBeforeFallback: ({ loseLease }) => loseLease() },
    { onProvider: ({ disable }) => disable() },
    { onProvider: ({ form }) => { form.title = 'متن تغییر کرده' } },
    { onProvider: ({ form }) => { form.settings = '{"requireLogin":true}' } },
  ]) {
    const refused = fixture(fixtureOptions)
    assert.equal(await refused.run(), 'skipped')
    assert.equal(refused.state(), null)
    assert.deepEqual(refused.audit, [])
    if (!fixtureOptions.onProvider) assert.deepEqual(refused.calls, [])
  }

  const invalid = fixture({ onProvider: ({ rows }) => {
    rows.set('forms.translation.1.en', { key: 'forms.translation.1.en', value: '{"version":1,"draft":null,"live":null}' })
  } })
  assert.equal(await invalid.run(), 'skipped')
  assert.equal(invalid.state().live, null)
  assert.deepEqual(invalid.audit, [])
  console.log('Scheduled form publication passed against source owners with doubled database and provider boundaries.')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
