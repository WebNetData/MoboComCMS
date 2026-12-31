const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'form-picker-' + randomUUID()
const formsKey = 'extension.forms.state.v1'
const origin = 'http://site.invalid'
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-fixture-account')
    return uid ? { uid, authAt: new Date().toISOString() } : null
  } },
  react: { ...require('react'), cache: fn => fn },
})
const { GET, POST } = load('src/app/api/admin/forms/route.ts')
const { DEFAULT_SETTINGS } = load('src/modules/forms/domain/forms.ts')

async function staff(suffix, permissions) {
  const name = stamp + '-' + suffix
  const role = await db.role.create({ data: { name, permissions } })
  return db.user.create({ data: {
    name, email: name + '@example.invalid', role: 'ADMIN', roleId: role.id,
    passwordHash: 'fixture-only', totpEnabledAt: new Date(), emailAlerts: false,
  } })
}

const request = (actor, body, query = '?picker=1') => {
  const method = body === undefined ? 'GET' : 'POST'
  const headers = { Origin: origin, 'Content-Type': 'application/json' }
  if (actor) headers['x-fixture-account'] = String(actor.id)
  const req = new NextRequest(origin + '/api/admin/forms' + query, { method, headers, body: JSON.stringify(body) })
  return (method === 'GET' ? GET : POST)(req)
}

const setEnabled = enabled => {
  const value = JSON.stringify({ enabled, settings: {} })
  return db.setting.upsert({ where: { key: formsKey }, create: { key: formsKey, value }, update: { value } })
}

async function main() {
  const previous = await db.setting.findUnique({ where: { key: formsKey } })
  try {
    await setEnabled(true)
    const manager = await staff('pages', 'cms.pages')
    const handler = await staff('handler', 'forms.handle')
    const unrelated = await staff('journal', 'cms.posts')
    const published = await db.siteForm.create({ data: {
      slug: stamp + '-published', title: 'Published form', published: true, updatedAt: new Date(0),
    } })
    const steps = [
      { id: 'contact', title: 'Contact', description: '' },
      { id: 'details', title: 'Details', description: '' },
    ]
    const fields = [
      { id: 'contact', type: 'email', label: 'Email', required: true, options: [], step: 'contact' },
      { id: 'internal', type: 'hidden', label: 'Internal', value: 'fixture-private-value', required: false, options: [], step: 'contact' },
      { id: 'heading', type: 'heading', label: 'Details', required: false, options: [], step: 'details' },
      { id: 'info', type: 'paragraph', label: 'Info', help: 'More information', required: false, options: [], step: 'details' },
      { id: 'message', type: 'textarea', label: 'Message', required: false, options: [], step: 'details' },
      { id: 'topic', type: 'select', label: 'Topic', required: false, options: ['fixture-private-option'], step: 'details' },
      { id: 'fee', type: 'price', label: 'Fee', amount: 1000, required: false, options: [], step: 'details' },
      { id: 'total', type: 'total', label: 'Total', required: false, options: [], step: 'details' },
    ]
    const form = {
      slug: stamp + '-draft', title: 'Draft form', description: 'Fill both steps',
      successText: 'Thank you', fields, published: false,
      settings: { steps, notifyInbox: false, payment: { enabled: true }, handlers: [handler.id], redirectUrl: '/ignored' },
    }

    for (const actor of [null, handler, unrelated]) {
      assert.equal((await request(actor)).status, 403)
      assert.equal((await request(actor, form)).status, 403)
    }
    const handlerListing = await request(handler, undefined, '')
    assert.equal(handlerListing.status, 200)
    assert.equal((await handlerListing.json()).canBuild, false)
    for (const write of [null, { ...form, id: published.id }, { ...form, op: 'delete', id: published.id }, { ...form, op: 'duplicate' }, { ...form, published: true }, { ...form, published: undefined }]) {
      assert.equal((await request(manager, write)).status, 400)
    }
    assert.equal(await db.siteForm.count({ where: { slug: { startsWith: stamp } } }), 1)
    assert.equal((await db.siteForm.findUniqueOrThrow({ where: { id: published.id } })).published, true)

    const created = await request(manager, form)
    assert.equal(created.status, 200)
    assert.equal(created.headers.get('cache-control'), 'private, no-store')
    const draft = await created.json()
    assert.ok(Number.isSafeInteger(draft.id))
    assert.deepEqual(draft, { id: draft.id, slug: form.slug, title: form.title, published: false })
    assert.equal((await request(manager, form)).status, 409)
    const record = await db.siteForm.findUniqueOrThrow({ where: { id: draft.id } })
    assert.deepEqual(JSON.parse(record.fields), fields)
    assert.deepEqual(JSON.parse(record.settings), { ...DEFAULT_SETTINGS, steps })
    assert.equal(record.description, form.description)
    assert.equal(record.successText, form.successText)
    assert.equal(record.published, false)
    assert.equal(await db.formSubmission.count({ where: { formId: draft.id } }), 0)
    assert.equal(await db.searchDocument.count({ where: { itemType: 'form', itemId: draft.id } }), 0)
    assert.equal(await db.auditLog.count({ where: {
      actorUserId: manager.id, action: 'forms.save', targetType: 'form', targetId: String(draft.id),
    } }), 1)

    const list = await request(manager, undefined, '?picker=1&q=' + stamp)
    assert.equal(list.status, 200)
    assert.equal(list.headers.get('cache-control'), 'private, no-store')
    const data = await list.json()
    assert.deepEqual(Object.keys(data), ['options'])
    assert.deepEqual(data.options.filter(row => row.slug.startsWith(stamp)), [
      draft, { id: published.id, slug: published.slug, title: published.title, published: true },
    ])

    const search = async (q, selected = published.slug) =>
      (await (await request(manager, undefined, '?picker=1&' + new URLSearchParams({ q, selected }))).json()).options
    const fieldOptions = [{ id: 'contact', label: 'Email' }, { id: 'message', label: 'Message' }, { id: 'topic', label: 'Topic' }]
    assert.deepEqual(await search(stamp, form.slug), [{ ...draft, fields: fieldOptions }, data.options.find(row => row.slug === published.slug)])
    assert.deepEqual(await search(stamp + '-missing', form.slug), [{ ...draft, fields: fieldOptions }])
    assert.deepEqual(await search(stamp + '-missing'), [{ ...data.options.find(row => row.slug === published.slug), fields: [] }])
    assert.deepEqual((await search(form.slug.toUpperCase())).map(row => row.slug), [form.slug, published.slug])
    await db.siteForm.createMany({ data: Array.from({ length: 42 }, (_, i) => ({ title: stamp, slug: stamp + '-extra-' + i })) })
    assert.equal((await search(stamp)).length, 41)
    await db.siteForm.deleteMany({ where: { slug: { startsWith: stamp + '-extra-' } } })
    await setEnabled(false)
    assert.equal((await request(manager)).status, 404)
    assert.equal((await request(manager, { ...form, slug: stamp + '-off' })).status, 404)
    assert.equal(await db.siteForm.count({ where: { slug: { startsWith: stamp } } }), 2)
    console.log('PASS Studio form picker: permission, selected field projection, draft creation, module guard and audit')
  } finally {
    const users = { email: { startsWith: stamp, endsWith: '@example.invalid' } }
    await db.auditLog.deleteMany({ where: { actorEmail: users.email } })
    const ownedForms = { slug: { startsWith: stamp } }
    const ownedIds = (await db.siteForm.findMany({ where: ownedForms, select: { id: true } })).map(row => row.id)
    await db.searchDocument.deleteMany({ where: { itemType: 'form', itemId: { in: ownedIds } } })
    await db.siteForm.deleteMany({ where: ownedForms })
    await db.user.deleteMany({ where: users })
    await db.role.deleteMany({ where: { name: { startsWith: stamp } } })
    if (previous) await db.setting.update({ where: { key: formsKey }, data: { value: previous.value } })
    else await db.setting.deleteMany({ where: { key: formsKey } })
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
