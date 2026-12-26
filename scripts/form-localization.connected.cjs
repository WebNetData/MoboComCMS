const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')
assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const tag = 'form-edition-' + randomUUID()
const { createInboxEvent: persistFixtureNotice } = source({
  '@/platform/database/prisma': { db },
})('src/modules/notifications/server/inbox.ts')
let expectedNoticeForm, expectedNoticeRecipient
let localeEnabled = true, formsOn = true
let freeCalls = 0
let onProvider = async () => {}
const translated = segments => ({ text: JSON.stringify({ segments: segments.map(({ id, text }) => ({
  id, text: 'Translated ' + (text.match(/⟦\d+⟧/g) || []).join(' '),
})) }) })
let providerReply = translated
const load = source({
  '@/platform/database/prisma': { db },
  '@/platform/config/env': { authSecret: () => 'fixture-only' },
  '@/extensions/server/modules': {
    moduleGuard: async () => formsOn ? null : new Response(null, { status: 404 }),
    isModuleEnabled: async () => formsOn,
  },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }), rateLimitHit: () => ({ ok: true }), clientIp: () => '192.0.2.93' },
  '@/modules/identity/server/human-check': { humanCheckRefusal: async () => null },
  '@/modules/mail/server/mailer': { sendMail: async () => assert.fail('outbound mail') },
  '@/modules/notifications/server/inbox': { createInboxEvent: async event => {
    assert.equal(event.href, `/admin/forms?form=${expectedNoticeForm}&tab=inbox`)
    assert.equal(event.userId, expectedNoticeRecipient)
    return persistFixtureNotice(event)
  } },
  '@/modules/automation/server/engine': { emitAutomation: async () => {} },
  '@/modules/content/server/translations/editions': {
    siteEditions: async () => ({ codes: localeEnabled ? ['en', 'ar'] : [] }),
    activePublicationLocales: async () => localeEnabled ? ['en', 'ar'] : [],
  },
  '@/modules/ai/server/generation': {
    AiError: class extends Error {},
    generate: async () => assert.fail('paid provider reached'),
    generateWithoutPaidFallback: async (prompt, purpose, signal) => {
      freeCalls++
      assert.equal(purpose, 'translation')
      assert.ok(!signal.aborted)
      assert.doesNotMatch(prompt.user, /fixture-only|private (secret|label)|example\.invalid|ترجمهٔ دستی|must be ignored|entry_id|field:choice|private confirmation|\{(?:field|limit|currency)\}/i)
      await onProvider()
      return providerReply(JSON.parse(prompt.user).segments)
    },
  },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-fixture-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
})
const { GET, PUT } = load('src/app/api/admin/forms/localization/route.ts')
const { GET: publicGet, POST: publicSubmit } = load('src/modules/site/server/http/forms/[slug]/route.ts')
const { formPublication } = load('src/modules/forms/server/localization.ts')
const { formSitemapRows, sampleFormSitemapRows, nextFormSitemapId, formSitemapLocales } = load('src/modules/forms/server/localization-sitemap.ts')
const { parseForm, checkSubmission } = load('src/modules/forms/domain/forms.ts')
const { localizedRequest } = load('src/modules/content/domain/publication-locales.ts')
const { attachedPageForm } = load('src/modules/site/server/page-form.ts')
const { validatePageLayout } = load('src/modules/site/server/page-layout.ts')
const base = 'http://localhost'
let formId
const forms = []
const get = (user, form, locale = 'en') => GET(new NextRequest(`${base}/api/admin/forms/localization?form=${form}&locale=${locale}`, {
  headers: { 'x-fixture-account': String(user.id) },
}))
const coverage = (user, after, scope) => GET(new NextRequest(`${base}/api/admin/forms/localization?view=coverage&after=${after}${scope ? '&scope=' + scope : ''}`, {
  headers: user ? { 'x-fixture-account': String(user.id) } : {},
}))
const write = (user, patch, origin = base) => PUT(new NextRequest(`${base}/api/admin/forms/localization?form=${formId}`, {
  method: 'PUT', headers: { 'content-type': 'application/json', 'x-fixture-account': String(user.id), ...(origin ? { origin } : {}) },
  body: JSON.stringify({ actorId: user.id, locale: 'en', ...patch }),
}))

async function main() {
  const manager = await db.user.create({ data: { email: tag + '-admin@example.invalid', name: tag, role: 'ADMIN', passwordHash: 'fixture' } })
  const handlerRole = await db.role.create({ data: { name: tag, permissions: 'forms.handle' } })
  const handler = await db.user.create({ data: { email: tag + '-staff@example.invalid', role: 'ADMIN', roleId: handlerRole.id, passwordHash: 'fixture' } })
  const row = await db.siteForm.create({ data: {
    slug: tag, title: 'فرم نمونه', description: 'راهنما https://example.invalid/guide', published: true, successText: 'ثبت شد',
    fields: JSON.stringify([{ id: 'choice', type: 'select', label: 'روش', required: true, options: ['ارسال', 'دریافت'] }, { id: 'secret', type: 'hidden', label: 'Private label', value: 'private secret' }]),
  } })
  formId = row.id
  forms.push(formId)
  const scopedCoverage = async (state) => {
    const response = await coverage(manager, row.id - 1)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    const blank = { live: 0, stale: 0, unpublished: 0, missing: 0, incomplete: 0 }
    assert.deepEqual(await response.json(), { total: 1, nextAfter: null, counts: [
      { code: 'en', ...blank, [state]: 1 }, { code: 'ar', ...blank, missing: 1 },
    ] })
  }
  assert.equal((await coverage(null, row.id - 1)).status, 403)
  assert.equal((await coverage(handler, row.id - 1)).status, 403)
  assert.equal((await coverage(manager, '-1')).status, 400)
  await scopedCoverage('missing')
  const settings = (await get(manager, row.id))
  assert.equal(settings.status, 200)
  assert.equal(settings.headers.get('cache-control'), 'private, no-store')
  const initial = await settings.json()
  const validationTotal = initial.entries.filter(entry => entry.validation).length
  assert.ok(validationTotal > 0)
  const validationCoverage = async (state, total = validationTotal) => {
    const response = await coverage(manager, row.id - 1, 'validation')
    assert.equal(response.status, 200)
    const report = await response.json()
    assert.equal(report.total, total)
    assert.deepEqual(report.counts.map(row => row.code), ['en', 'ar'])
    assert.equal(report.counts[0][state], total)
    assert.equal(report.counts[1].missing, total)
    assert.equal(report.counts[1].live, 0)
  }
  await validationCoverage('missing')
  assert.equal((await coverage(handler, row.id - 1, 'validation')).status, 403)
  const values = Object.fromEntries(initial.entries.map(({ key, source }) => [key, 'EN ' + source]))
  values.title = 'Delivery form'
  values['field.choice.option.0'] = 'Shipping'
  const draft = { operation: 'draft', version: 0, source: initial.source, values }
  assert.doesNotMatch(JSON.stringify(initial), /private (secret|label)/i)
  assert.equal((await get(handler, row.id)).status, 403)
  assert.equal((await write(manager, draft, null)).status, 403)
  assert.equal((await write(manager, { ...draft, actorId: handler.id })).status, 409)
  assert.equal((await write(manager, { ...draft, values: { ...values, 'field.secret.value': 'replace' } })).status, 422)
  assert.equal((await write(manager, draft)).status, 200)
  await scopedCoverage('unpublished')
  await validationCoverage('unpublished')
  assert.equal((await formPublication(parseForm(row), 'en')).copy, null)
  assert.deepEqual(await formSitemapRows('en', row.id - 1, row.id), [])
  assert.equal((await write(manager, { ...draft, operation: 'publish' })).status, 409)
  assert.equal((await write(manager, { ...draft, operation: 'publish', version: 1 })).status, 200)
  await scopedCoverage('live')
  await validationCoverage('live')
  const published = await formPublication(parseForm(row), 'en')
  assert.equal(published.form.title, 'Delivery form')
  assert.equal(published.copy['field.choice.option.0'], 'Shipping')
  assert.deepEqual(published.form.fields[0].options, ['ارسال', 'دریافت'])
  assert.equal(published.form.fields[1].value, undefined)
  assert.deepEqual(Object.keys(checkSubmission(parseForm(row).fields, { choice: 'ارسال' }).errors), [])
  assert.ok(checkSubmission(parseForm(row).fields, { choice: 'Shipping' }).errors.choice)
  assert.equal((await formPublication(parseForm({ ...row, published: false }), 'en')).copy, null)
  assert.equal((await formPublication(parseForm({ ...row, title: 'عنوان دیگر' }), 'en')).copy, null)
  assert.equal((await formPublication(parseForm(row), 'fa')).translations.en, '/en/forms/' + tag)
  const layout = validatePageLayout({ formSlug: tag })
  const attachment = await attachedPageForm(layout, 'en')
  assert.equal(attachment.translationLocale, 'en')
  assert.equal(attachment.form.title, 'Delivery form')
  assert.equal(attachment.state, 'open')
  assert.equal(attachment.translatedCopy['field.choice.option.0'], 'Shipping')
  assert.deepEqual(attachment.form.fields[0].options, ['ارسال', 'دریافت'])
  assert.doesNotMatch(JSON.stringify(attachment), /private secret|"notifyEmails":\["/)
  const contact = await attachedPageForm({ ...layout, companyPanel: 'contact' }, 'en')
  assert.deepEqual(contact, attachment)
  assert.equal((await attachedPageForm(layout, 'de')).form.title, row.title)
  assert.equal((await attachedPageForm(layout, 'de')).translationLocale, undefined)
  assert.equal(await attachedPageForm({ ...layout, companyPanel: 'legal' }, 'en'), null)
  await db.siteForm.update({ where: { id: row.id }, data: { settings: JSON.stringify({ closesAt: '2020-01-01' }) } })
  assert.equal((await attachedPageForm(layout, 'en')).state, 'closed')
  await db.siteForm.update({ where: { id: row.id }, data: { settings: row.settings, published: false } })
  assert.equal(await attachedPageForm(layout, 'en'), null)
  await db.siteForm.update({ where: { id: row.id }, data: { published: true } })
  console.log('PostgreSQL page attachments: published copy and canonical values, eligible layouts, safe projection, missing-locale fallback, schedule and unpublished form guards passed.')
  assert.equal(await nextFormSitemapId('en', row.id - 1), row.id)
  assert.ok((await formSitemapLocales()).includes('en'))
  const [listed] = await formSitemapRows('en', row.id - 1, row.id)
  assert.deepEqual([listed.path, listed.defaultPath, listed.links.en], ['/en/forms/' + tag, '/forms/' + tag, '/en/forms/' + tag])
  assert.ok(listed.updatedAt >= row.updatedAt)
  const sample = await sampleFormSitemapRows('en', 1, row.id - 1)
  assert.deepEqual(sample.entries.map(entry => [entry.path, entry.title, entry.summary]), [[listed.path, published.form.title, published.form.description]])
  await db.siteForm.update({ where: { id: row.id }, data: { settings: JSON.stringify({ requireLogin: true }) } })
  assert.deepEqual(await formSitemapRows('en', row.id - 1, row.id), [])
  assert.deepEqual((await sampleFormSitemapRows('en', 1, row.id - 1)).entries, [])
  await db.siteForm.update({ where: { id: row.id }, data: { settings: row.settings, title: 'Changed' } })
  assert.deepEqual(await formSitemapRows('en', row.id - 1, row.id), [])
  await db.siteForm.update({ where: { id: row.id }, data: { title: row.title } })
  await db.siteForm.update({ where: { id: row.id }, data: { title: 'عنوان به‌روز' } })
  await scopedCoverage('stale')
  await validationCoverage('stale')
  await db.siteForm.update({ where: { id: row.id }, data: { settings: JSON.stringify({ requireLogin: true }) } })
  const privateCoverage = await (await coverage(manager, row.id - 1)).json()
  await validationCoverage('missing', 0)
  assert.equal(privateCoverage.total, 0)
  assert.ok(privateCoverage.counts.every(count => count.live + count.stale + count.missing + count.unpublished === 0))
  await db.siteForm.update({ where: { id: row.id }, data: { title: row.title, settings: row.settings } })
  assert.deepEqual(localizedRequest('/ar/forms/' + tag), { locale: 'ar', guardPath: '/forms', rewrite: '/en/forms/' + tag })
  assert.equal(localizedRequest('/ar/forms/%2e%2e'), null)
  localeEnabled = false
  assert.equal((await coverage(manager, row.id - 1)).status, 404)
  assert.equal(await nextFormSitemapId('en', row.id - 1), null)
  assert.deepEqual(await formSitemapLocales(), [])
  assert.equal((await formPublication(parseForm(row), 'en')).copy, null)
  assert.equal((await write(manager, { ...draft, version: 2 })).status, 422)
  localeEnabled = true
  formsOn = false
  assert.equal((await coverage(manager, row.id - 1)).status, 404)
  assert.equal(await attachedPageForm(layout, 'en'), null)
  assert.deepEqual(await formSitemapRows('en', row.id - 1, row.id), [])
  assert.equal((await write(manager, { ...draft, version: 2 })).status, 404)
  formsOn = true
  const [one, two] = await Promise.all([write(manager, { ...draft, version: 2 }), write(manager, { ...draft, version: 2 })])
  assert.deepEqual([one.status, two.status].sort(), [200, 409])
  assert.equal((await write(manager, { ...draft, operation: 'withdraw', version: 3 })).status, 200)
  await scopedCoverage('unpublished')
  assert.equal((await attachedPageForm(layout, 'en')).form.title, row.title)
  assert.equal((await formPublication(parseForm(row), 'en')).copy, null)
  assert.deepEqual(await formSitemapRows('en', row.id - 1, row.id), [])
  assert.equal(await db.auditLog.count({ where: { targetType: 'form', targetId: String(row.id), action: { startsWith: 'forms.translation.' } } }), 4)
  console.log('PostgreSQL form localization: separate draft and live copy, private source minimization, original values, locale and permissions, stale and racing writes, withdrawal and audit passed.')

  const manual = { operation: 'draft', locale: 'ar', version: 0, source: initial.source, values: { title: 'ترجمهٔ دستی' } }
  assert.equal((await write(manager, manual)).status, 200)
  const generate = { operation: 'generate', locale: 'ar', version: 1, source: initial.source, values: { notAnInput: 'must be ignored' } }
  assert.equal((await write(handler, generate)).status, 403)
  assert.equal((await write(manager, { ...generate, source: 'wrong' })).status, 409)
  await db.siteForm.update({ where: { id: row.id }, data: { settings: JSON.stringify({ requireLogin: true }) } })
  assert.equal((await write(manager, generate)).status, 409)
  await db.siteForm.update({ where: { id: row.id }, data: { settings: row.settings } })
  assert.equal(freeCalls, 0)
  providerReply = () => ({ text: '{"segments":[]}' })
  assert.equal((await write(manager, generate)).status, 502)
  providerReply = translated
  onProvider = async () => {
    assert.equal((await write(manager, generate)).status, 409)
    assert.equal((await write(manager, { ...manual, version: 1 })).status, 200)
  }
  assert.equal((await write(manager, generate)).status, 409)
  onProvider = async () => { localeEnabled = false }
  assert.equal((await write(manager, { ...generate, version: 2 })).status, 409)
  localeEnabled = true
  onProvider = async () => {}
  const generated = await write(manager, { ...generate, version: 2 })
  assert.equal(generated.status, 200)
  const generatedState = await generated.json()
  assert.equal(generatedState.version, 3)
  assert.equal(generatedState.draft.values.title, 'ترجمهٔ دستی')
  assert.equal(generatedState.draft.values.description, 'Translated https://example.invalid/guide')
  assert.equal(generatedState.draft.values['validation.required'], 'Translated {field}')
  assert.equal(generatedState.live, null)
  assert.equal((await formPublication(parseForm(row), 'ar')).copy, null)
  assert.equal((await write(manager, { ...generate, version: 3 })).status, 422)
  assert.equal(freeCalls, 4)
  assert.equal(await db.auditLog.count({ where: { targetType: 'form', targetId: String(row.id), action: 'forms.translation.generate' } }), 1)
  console.log('PostgreSQL form text generation: free-only, missing copy only, literals restored, restricted sources excluded, invalid/stale/overlapping writes rejected and review required.')

  const updatedLabel = 'برچسب تازهٔ فرم'
  await db.siteForm.update({ where: { id: row.id }, data: { description: updatedLabel } })
  const changedSource = await (await get(manager, row.id, 'ar')).json()
  assert.notEqual(changedSource.source, initial.source)
  assert.equal(changedSource.reusable.title, generatedState.draft.values.title)
  assert.equal(changedSource.reusable['validation.required'], generatedState.draft.values['validation.required'])
  assert.equal(changedSource.reusable.description, undefined)
  assert.equal((await write(manager, { ...generate, version: 3 })).status, 409)
  providerReply = segments => {
    assert.deepEqual(segments.map(segment => segment.text), [updatedLabel])
    return translated(segments)
  }
  const refreshed = await write(manager, { ...generate, source: changedSource.source, version: 3 })
  assert.equal(refreshed.status, 200)
  const refreshedDraft = (await refreshed.json()).draft
  assert.deepEqual(refreshedDraft.values, { ...generatedState.draft.values, description: 'Translated' })
  assert.equal(await db.auditLog.count({ where: { targetType: 'form', targetId: String(row.id), action: 'forms.translation.generate' } }), 2)
  assert.equal((await formPublication(parseForm(await db.siteForm.findUniqueOrThrow({ where: { id: row.id } })), 'ar')).copy, null)
  providerReply = translated

  const template = 'ثبت شد {entry_id} {field:choice}'
  const conditionalSettings = { notifyInbox: false, confirmations: [
    { message: template, redirectUrl: '/match', when: [{ field: 'choice', op: 'eq', value: 'ship' }] },
    { redirectUrl: '/redirect-only', when: [{ field: 'choice', op: 'eq', value: 'collect' }] },
    { message: 'Private confirmation', when: [{ field: 'choice', op: 'eq', value: 'internal' }] },
  ] }
  const conditional = await db.siteForm.create({ data: {
    slug: tag + '-conditional', title: 'فرم پیام', published: true, successText: template,
    settings: JSON.stringify(conditionalSettings), fields: JSON.stringify([{ id: 'choice', type: 'select', label: 'روش', required: true, options: ['ship', 'collect', 'other', 'internal'] }]),
  } })
  formId = conditional.id
  forms.push(formId)
  const edition = await (await get(manager, formId)).json()
  const branch = edition.entries.find(entry => entry.key.startsWith('confirmation.') && entry.source === template)
  const copyKey = `forms.translation.${formId}.en`
  const baseCopy = { title: 'Published form', success: 'Received {field:choice} as #{entry_id}', 'field.choice.label': 'Method' }
  for (const entry of edition.entries.filter(entry => !entry.manualOnly && !entry.validation)) baseCopy[entry.key] ??= entry.source
  await db.setting.create({ data: { key: copyKey, value: JSON.stringify({ version: 1, draft: null, live: { source: edition.hash, values: baseCopy } }) } })
  assert.equal((await formPublication(parseForm(conditional), 'en')).form.title, 'Published form')
  const params = { params: Promise.resolve({ slug: conditional.slug }) }
  const publicUrl = `${base}/api/forms/${conditional.slug}`
  const submit = async (choice, locale, status = 201) => {
    const response = await publicSubmit(new NextRequest(publicUrl, {
      method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ values: { choice }, locale }),
    }), params)
    assert.equal(response.status, status)
    return response.json()
  }
  const legacyBranch = await submit('ship', 'en')
  assert.match(legacyBranch.message, /^ثبت شد \d+ ship$/)
  assert.equal(legacyBranch.redirect, '/match')
  assert.equal((await submit(undefined, 'en', 400)).error, 'Method is required.')
  const automatic = await write(manager, { operation: 'generate', source: edition.source, version: 0, locale: 'ar' })
  assert.equal(automatic.status, 200)
  assert.equal((await automatic.json()).draft.values[branch.key], undefined)
  assert.equal((await write(manager, { operation: 'publish', source: edition.source, version: 1, locale: 'ar' })).status, 422)
  const complete = { ...baseCopy, [branch.key]: 'Shipped {field:choice} as #{entry_id}' }
  for (const entry of edition.entries.filter(entry => entry.validation)) complete[entry.key] = entry.source
  complete['validation.required'] = 'Choose a value for {field}.'
  complete['validation.option'] = 'Choose an available method.'
  complete[edition.entries.find(entry => entry.source === 'Private confirmation').key] = 'Internal method accepted'
  const next = { operation: 'draft', source: edition.source, version: 1, values: complete }
  assert.equal((await write(manager, { ...next, values: { ...complete, [branch.key]: 'Updated {all_fields}' } })).status, 422)
  assert.equal((await write(manager, { ...next, values: { ...complete, 'validation.required': 'Select something.' } })).status, 422)
  assert.equal((await write(manager, next)).status, 200)
  assert.match((await submit('ship', 'en')).message, /^ثبت شد \d+ ship$/)
  assert.equal((await write(manager, { ...next, operation: 'publish', version: 2 })).status, 200)
  const publicJson = await (await publicGet(new NextRequest(publicUrl + '?locale=en'), params)).json()
  assert.equal(publicJson.translationLocale, 'en')
  assert.deepEqual(publicJson.form.settings.confirmations, [])
  assert.doesNotMatch(JSON.stringify(publicJson), /confirmation\.|Private confirmation|Internal method accepted|\/match/)
  assert.equal(publicJson.translatedCopy['validation.required'], 'Choose a value for {field}.')
  const beforeValidation = await db.formSubmission.count({ where: { formId } })
  assert.equal((await submit(undefined, 'en', 400)).error, 'Choose a value for Method.')
  assert.equal((await submit('translated-display-label', 'en', 400)).error, 'Choose an available method.')
  assert.equal((await submit(undefined, 'fa', 400)).error, 'روش الزامی است')
  assert.equal(await db.formSubmission.count({ where: { formId } }), beforeValidation)
  const shipping = await submit('ship', 'en')
  assert.match(shipping.message, /^Shipped ship as #\d+$/)
  assert.equal(shipping.redirect, '/match')
  const pickup = await submit('collect', 'en')
  assert.match(pickup.message, /^Received collect as #\d+$/)
  assert.equal(pickup.redirect, '/redirect-only')
  assert.match((await submit('other', 'en')).message, /^Received other as #\d+$/)
  assert.match((await submit('ship', 'fa')).message, /^ثبت شد \d+ ship$/)
  assert.match((await submit('ship', 'de')).message, /^ثبت شد \d+ ship$/)
  const editedSettings = { ...conditionalSettings, confirmations: conditionalSettings.confirmations.map((entry, index) =>
    index === 0 ? { ...entry, message: 'تغییر کرد {entry_id} {field:choice}' } : entry) }
  await db.siteForm.update({ where: { id: formId }, data: { settings: JSON.stringify(editedSettings) } })
  assert.equal((await write(manager, { ...next, operation: 'publish', version: 3 })).status, 409)
  assert.match((await submit('ship', 'en')).message, /^تغییر کرد \d+ ship$/)
  assert.equal((await submit('internal', 'en')).message, 'Internal method accepted')
  const stored = await db.formSubmission.findFirstOrThrow({ where: { formId }, orderBy: { id: 'desc' } })
  assert.deepEqual(JSON.parse(stored.data), [{ id: 'choice', type: 'select', label: 'روش', value: 'internal' }])
  console.log('PostgreSQL conditional confirmations: legacy editions retained, branch text private until matched, tag and live review checks, locale and canonical redirects preserved, stale branch falls back independently.')

  const paid = await db.siteForm.create({ data: {
    slug: tag + '-paid', title: 'فرم پرداخت', published: true, successText: 'پرداخت {entry_id}',
    settings: JSON.stringify({ notifyInbox: false, payment: { enabled: true, label: 'پرداخت' } }),
    fields: JSON.stringify([{ id: 'fee', type: 'price', label: 'هزینه', amount: 4200 }, { id: 'name', type: 'text', label: 'نام', required: true },
      { id: 'qty', type: 'number', label: 'تعداد', min: 2, max: 5 }]),
  } })
  formId = paid.id
  forms.push(formId)
  const paidEdition = await (await get(manager, formId)).json()
  const paymentDraft = { operation: 'draft', source: paidEdition.source, version: 0,
    values: Object.fromEntries(paidEdition.entries.map(entry => [entry.key, entry.key === 'success' ? 'Payment for #{entry_id}' : entry.source])) }
  paymentDraft.values['field.qty.label'] = 'Quantity'
  paymentDraft.values['validation.min'] = '{field} must be at least {limit}.'
  assert.equal((await write(manager, paymentDraft)).status, 200)
  assert.equal((await write(manager, { ...paymentDraft, operation: 'publish', version: 1 })).status, 200)
  const payForm = (authenticated, qty = '3') => publicSubmit(new NextRequest(`${base}/api/forms/${paid.slug}`, {
    method: 'POST', headers: { origin: base, 'content-type': 'application/json', ...(authenticated ? { 'x-fixture-account': String(manager.id) } : {}) },
    body: JSON.stringify({ locale: 'en', values: { name: 'Fixture', qty } }),
  }), { params: Promise.resolve({ slug: paid.slug }) })
  assert.equal((await payForm(false)).status, 401)
  const badQuantity = await payForm(true, '1')
  assert.equal(badQuantity.status, 400)
  assert.equal((await badQuantity.json()).error, 'Quantity must be at least 2.')
  assert.equal(await db.formSubmission.count({ where: { formId } }), 0)
  const paidResponse = await payForm(true)
  assert.equal(paidResponse.status, 201)
  const paidData = await paidResponse.json()
  assert.equal(paidData.message, `Payment for #${paidData.pay.submissionId}`)
  assert.equal(paidData.redirect, '')
  assert.equal(paidData.pay.amount, 4200)
  assert.equal(paidData.pay.currency, 'IRT')
  const payable = await db.formSubmission.findUniqueOrThrow({ where: { id: paidData.pay.submissionId } })
  assert.equal(payable.userId, manager.id)
  assert.equal(payable.amountMinor, 4200n)
  assert.equal(payable.payStatus, 'UNPAID')
  assert.equal(payable.orderId, null)
  console.log('PostgreSQL form validation: reviewed messages and placeholders, legacy English fallback, unchanged Persian errors, invalid answers never saved, paid form limits and amount preserved.')

  const inboxForm = await db.siteForm.create({ data: {
    slug: tag + '-inbox', title: 'درخواست آزمایشی', published: true,
    fields: JSON.stringify([
      { id: 'keep', label: 'رضایت', type: 'checkbox' },
      { id: 'share', label: 'اشتراک', type: 'checkbox' },
      { id: 'message', label: 'یادداشت', type: 'text' },
    ]),
    settings: JSON.stringify({ notifyInbox: true, handlers: [handler.id] }),
  } })
  forms.push(inboxForm.id)
  expectedNoticeForm = inboxForm.id
  expectedNoticeRecipient = handler.id
  const submitted = await publicSubmit(new NextRequest(`${base}/api/forms/${inboxForm.slug}`, {
    method: 'POST', headers: { origin: base, 'content-type': 'application/json' },
    body: JSON.stringify({ locale: 'en', values: { keep: true, share: false, message: 'متن اصلی آزمایش' } }),
  }), { params: Promise.resolve({ slug: inboxForm.slug }) })
  assert.equal(submitted.status, 201)
  const submission = await db.formSubmission.findFirstOrThrow({ where: { formId: inboxForm.id } })
  const noticeKey = `form:${submission.id}:${handler.id}`
  let notice
  for (let attempt = 0; attempt < 30 && !notice; attempt++) {
    notice = await db.userNotification.findUnique({ where: { dedupeKey: noticeKey } })
    if (!notice) await delay(50)
  }
  assert.ok(notice, 'the named form handler receives the durable inbox notice')
  assert.equal(notice.titleEn, 'New submission for “درخواست آزمایشی”')
  assert.equal(notice.bodyEn, `Submission #${submission.id} · رضایت: Yes · اشتراک: No · یادداشت: متن اصلی آزمایش`)
  assert.equal(notice.bodyFa, 'رضایت: بله · اشتراک: خیر · یادداشت: متن اصلی آزمایش')
  assert.equal(await db.userNotification.count({ where: { href: notice.href, userId: manager.id } }), 0)

  const before = (await db.siteForm.findFirst({ orderBy: { id: 'desc' }, select: { id: true } })).id
  const hidden = await db.siteForm.createManyAndReturn({ data: Array.from({ length: 100 }, (_, index) => ({
    slug: tag + '-coverage-hidden-' + index, title: 'Protected form', fields: '[]', published: true,
    settings: JSON.stringify({ requireLogin: true }),
  })), select: { id: true } })
  const visible = await db.siteForm.create({ data: {
    slug: tag + '-coverage-public', title: 'Public form', fields: '[]', published: true,
  } })
  forms.push(...hidden.map(form => form.id), visible.id)
  const restrictedBatch = await (await coverage(manager, before)).json()
  assert.equal(restrictedBatch.total, 0)
  assert.equal(restrictedBatch.nextAfter, Math.max(...hidden.map(form => form.id)))
  const publicBatch = await (await coverage(manager, restrictedBatch.nextAfter)).json()
  assert.equal(publicBatch.total, 1)
  assert.equal(publicBatch.nextAfter, null)
  assert.deepEqual(publicBatch.counts.map(row => row.missing), [1, 1])
  console.log('PostgreSQL form coverage: a full page of login-only forms advances to the next public form.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    for (const id of forms) {
      await db.setting.deleteMany({ where: { key: { startsWith: `forms.translation.${id}.` } } })
      await db.auditLog.deleteMany({ where: { targetType: 'form', targetId: String(id) } })
      await db.siteForm.delete({ where: { id } })
    }
    if (expectedNoticeRecipient) await db.userNotification.deleteMany({ where: { userId: expectedNoticeRecipient } })
    await db.user.deleteMany({ where: { email: { startsWith: tag } } })
    await db.role.deleteMany({ where: { name: tag } })
  } finally { await db.$disconnect() }
})
