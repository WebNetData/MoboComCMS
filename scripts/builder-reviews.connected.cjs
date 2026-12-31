const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'builder-reviews-' + randomUUID()
const moduleKey = 'extension.page-builder.state.v1'
const origin = 'http://site.invalid'
const cache = new Map()
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/platform/cache/kv': {
    cached: async (key, _ttl, read) => {
      if (!cache.has(key)) cache.set(key, await read())
      return cache.get(key)
    },
    invalidate: async prefix => { for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key) },
  },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-fixture-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
  react: { ...require('react'), cache: fn => fn },
})
const { GET, POST } = load('src/app/api/admin/builder/reviews/route.ts')
const { getSettings, invalidateSettingsCache } = load('src/modules/settings/server.ts')
const { builderKey, allBuilderDrafts, saveBuilderDoc, saveBuilderDraft, getBuilderDoc } = load('src/modules/site/server/builder.ts')
const { createThemeTemplate, updateThemeTemplate, deleteThemeTemplate } = load('src/modules/site/server/theme-templates.ts')
const { builderReviewKey, MAX_REVIEW_NOTES } = load('src/modules/site/domain/builder-reviews.ts')
const { doc, sec, col, w } = load('src/modules/site/domain/builder-template-kit.ts')

async function staff(suffix, permissions, name) {
  const email = stamp + '-' + suffix + '@example.invalid'
  const role = await db.role.create({ data: { name: stamp + '-' + suffix, permissions } })
  return db.user.create({ data: {
    name: name ?? email, email, role: 'ADMIN', roleId: role.id,
    passwordHash: 'fixture-only', totpEnabledAt: new Date(), emailAlerts: false,
  } })
}

async function request(pageId, actor, edit, postedFrom = origin) {
  const endpoint = origin + '/api/admin/builder/reviews'
  const headers = { 'Content-Type': 'application/json' }
  if (actor) {
    headers.cookie = 'fixture-staff=present'
    headers['x-fixture-account'] = String(actor.id)
  }
  if (postedFrom) headers.Origin = postedFrom
  const response = edit === undefined
    ? await GET(new NextRequest(endpoint + '?' + new URLSearchParams({ pageId }), { headers }))
    : await POST(new NextRequest(endpoint, { method: 'POST', headers, body: JSON.stringify({ pageId, ...edit }) }))
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  return { status: response.status, body: await response.json() }
}

const setEnabled = enabled => {
  const value = JSON.stringify({ enabled, settings: {} })
  return db.setting.upsert({ where: { key: moduleKey }, create: { key: moduleKey, value }, update: { value } })
}

async function main() {
  const originalModule = await db.setting.findUnique({ where: { key: moduleKey } })
  const pages = []
  let template
  try {
    await setEnabled(true)
    const owner = await staff('owner', 'cms.pages,settings.manage', 'ویراستار اول')
    const peer = await staff('peer', 'cms.pages')
    const journal = await staff('journal', 'cms.posts', 'Journal editor')
    const settings = await staff('settings', 'settings.manage', 'Settings editor')
    for (const suffix of ['review', 'control']) {
      const created = await db.page.create({ data: { slug: stamp + '-' + suffix, title: suffix, status: 'DRAFT' } })
      pages.push(String(created.id))
    }
    const [pageId, control] = pages
    const layer = w('heading', { text: 'Saved layer' })
    const working = doc([sec([col([layer])])])
    const revision = await saveBuilderDoc(pageId, working)
    const privateLayer = w('heading', { text: 'Private draft layer' })
    await saveBuilderDraft(pageId, doc([sec([col([privateLayer])])]), owner.id, revision)
    const initial = { action: 'add', layerId: layer.id, version: '0', revision, body: '  یادداشت <em>متنی</em>  ' }

    for (const actor of [null, journal]) {
      assert.equal((await request(pageId, actor)).status, 403)
      assert.equal((await request(pageId, actor, initial)).status, 403)
    }
    assert.equal((await request('orphan-' + stamp.slice(-12), owner)).status, 404)
    assert.deepEqual(await request(pageId, owner), { status: 200, body: { notes: [], version: '0', viewerId: owner.id, alerts: 'all' } })
    assert.equal((await request(pageId, owner, initial, null)).status, 403)
    assert.equal((await request(pageId, owner, initial, 'https://foreign.invalid')).status, 403)
    assert.equal((await request(pageId, owner, { ...initial, body: 'x'.repeat(801) })).status, 422)
    assert.equal((await request(pageId, owner, { ...initial, body: '   ' })).status, 422)
    assert.equal((await request(pageId, owner, { ...initial, layerId: privateLayer.id })).status, 422)
    assert.equal((await request(pageId, owner, { ...initial, revision: 'f'.repeat(64) })).status, 409)
    assert.equal(await db.setting.count({ where: { key: builderReviewKey(pageId) } }), 0)

    const firstWrites = await Promise.all([
      request(pageId, owner, { ...initial, authorId: peer.id, authorName: 'Ignored spoofed name' }),
      request(pageId, owner, initial),
    ])
    assert.deepEqual(firstWrites.map(result => result.status).sort(), [200, 409])
    const first = firstWrites.find(result => result.status === 200).body
    assert.equal(first.notes.length, 1)
    const [root] = first.notes
    const notices = () => db.userNotification.findMany({ where: {
      kind: 'STUDIO_REVIEW', userId: { in: [owner.id, peer.id, settings.id] },
    }, orderBy: { id: 'asc' } })
    assert.equal((await notices()).length, 0)
    assert.deepEqual(root, {
      id: root.id, layerId: layer.id, revision, body: initial.body.trim(), authorId: owner.id, authorName: owner.name,
      createdAt: root.createdAt, resolvedAt: null, parentId: null,
    })
    assert.deepEqual((await request(pageId, peer)).body, { ...first, viewerId: peer.id })
    assert.equal((await request(pageId, peer, { action: 'alerts', expected: 'all', alerts: 'off', version: first.version })).status, 403)
    assert.deepEqual((await request(control, owner)).body.notes, [])
    assert.equal((await request(pageId, peer, { version: first.version, action: 'remove', id: root.id })).status, 403)
    await invalidateSettingsCache()
    const all = await getSettings()
    assert.ok(Object.hasOwn(all, builderKey(pageId)), 'fresh settings still include the public design')
    assert.equal(Object.hasOwn(all, builderReviewKey(pageId)), false)
    assert.equal(JSON.stringify(await getBuilderDoc(pageId)).includes(root.body), false)

    const revised = await saveBuilderDoc(pageId, { ...working, sections: working.sections.map(section => ({ ...section, layerName: 'Changed' })) })
    assert.notEqual(revised, revision)
    assert.equal((await request(pageId, owner, { ...initial, version: first.version })).status, 409)
    const replyEdit = { ...initial, parentId: root.id, version: first.version, body: 'پاسخ بررسی', revision: revised }
    const replyWrites = await Promise.all([request(pageId, peer, replyEdit), request(pageId, peer, replyEdit)])
    assert.deepEqual(replyWrites.map(result => result.status).sort(), [200, 409])
    const replied = replyWrites.find(result => result.status === 200)
    const reply = replied.body.notes.find(note => note.parentId === root.id)
    assert.equal(reply.revision, revision)
    assert.equal(reply.authorName, '')
    const alerts = await notices()
    assert.equal(alerts.length, 1)
    assert.equal(alerts[0].userId, owner.id)
    assert.equal(alerts[0].deliveryChannels, '-')
    assert.equal(alerts[0].href, '/admin/builder/' + pageId + '?review=' + root.id)
    assert.equal(alerts[0].bodyFa + alerts[0].bodyEn, '')
    assert.equal(JSON.stringify(alerts).includes(reply.body), false)
    assert.equal(JSON.stringify(alerts).includes(root.body), false)
    assert.equal((await request(pageId, peer, { ...replyEdit, version: replied.body.version, parentId: reply.id })).status, 422)
    assert.equal((await request(pageId, peer, { ...replyEdit, version: replied.body.version, layerId: working.sections[0].id })).status, 422)
    assert.equal((await request(pageId, peer, { version: replied.body.version, action: 'resolve', id: reply.id })).status, 422)
    assert.equal((await request(pageId, owner, { version: replied.body.version, action: 'remove', id: root.id })).status, 409)

    const resolved = await request(pageId, peer, { version: replied.body.version, action: 'resolve', id: root.id })
    assert.equal(resolved.status, 200)
    assert.ok(resolved.body.notes.find(note => note.id === root.id).resolvedAt)
    assert.equal((await request(pageId, peer, {version:resolved.body.version,action:'resolve',id:root.id})).status,200)
    assert.deepEqual((await notices()).map(n=>n.userId),[owner.id,owner.id])
    assert.equal((await request(pageId, owner, { ...replyEdit, version: resolved.body.version })).status, 422)
    assert.equal((await request(pageId, owner, { action: 'reopen', id: root.id, version: first.version })).status, 409)
    await saveBuilderDoc(pageId, doc([]))
    assert.equal((await request(pageId, owner)).body.notes.length, 2)
    const reopened = await request(pageId, owner, { action: 'reopen', id: root.id, version: resolved.body.version })
    assert.equal(reopened.status, 200)
    assert.equal(reopened.body.notes.find(note => note.id === root.id).resolvedAt, null)
    assert.equal((await request(pageId, owner, { ...replyEdit, version: reopened.body.version })).status, 422)
    const muted = await request(pageId, peer, { action: 'alerts', expected: 'all', alerts: 'off', version: reopened.body.version })
    assert.equal(muted.body.alerts, 'off')
    assert.equal((await request(control, peer)).body.alerts, 'all', 'independent per design')
    const withoutReply = await request(pageId, peer, { action: 'remove', id: reply.id, version: reopened.body.version })
    assert.equal(withoutReply.status, 200)
    assert.equal(withoutReply.body.alerts, 'all', 'last contribution removed')
    const empty = await request(pageId, owner, { action: 'remove', id: root.id, version: withoutReply.body.version })
    assert.deepEqual(empty.body.notes, [])
    assert.deepEqual((await notices()).map(n=>n.userId),[owner.id,owner.id,peer.id])
    assert.notEqual(empty.body.version, '0', 'deletion never restores the initial CAS token')
    const audit = await db.auditLog.findMany({ where: { targetId: pageId, action: { startsWith: 'studio.review.' } } })
    assert.equal(audit.length, 7)
    for (const record of audit) {
      if (record.action === 'studio.review.alerts') {
        assert.deepEqual(JSON.parse(record.metadata), { preference: true })
        continue
      }
      assert.deepEqual(Object.keys(JSON.parse(record.metadata)).sort(), ['layerId', 'noteId', 'parentId'])
      assert.equal(record.metadata.includes(root.body), false)
      assert.equal(record.metadata.includes(reply.body), false)
    }

    template = await createThemeTemplate({ type: 'surface', surface: 'content-page', name: stamp, doc: working })
    const templateDoc = await db.setting.findUniqueOrThrow({ where: { key: builderKey(template.id) } })
    const { builderRevision } = load('src/modules/site/server/builder.ts')
    const templateEdit = { ...initial, revision: builderRevision(templateDoc.value) }
    assert.equal((await request(template.id, settings)).status, 200)
    await updateThemeTemplate(template.id, { status: 'published' })
    assert.equal((await request(template.id, settings)).status, 403)
    assert.equal((await request(template.id, settings, templateEdit)).status, 403)
    const note = await request(template.id, owner, templateEdit)
    assert.equal(note.status, 200)
    const same = await request(template.id, owner, { ...templateEdit, version: note.body.version, parentId: note.body.notes[0].id })
    assert.equal(same.status, 200)
    assert.equal((await notices()).length, 3, 'no notification for a self-reply')
    await updateThemeTemplate(template.id, { status: 'draft' })
    const limited = await request(template.id, settings, { ...templateEdit, version: same.body.version })
    assert.equal(limited.status, 200)
    await updateThemeTemplate(template.id, { status: 'published' })
    const protectedReply = await request(template.id, owner, {
      ...templateEdit, version: limited.body.version, parentId: limited.body.notes.at(-1).id,
    })
    assert.equal(protectedReply.status, 200)
    assert.equal((await notices()).length, 3, 'publication added an owner permission that the starter lacks')
    // The private design preference does not invalidate another author's pending reply.
    await updateThemeTemplate(template.id, { status: 'draft' })
    const preference = (expected, alerts, version = protectedReply.body.version) =>
      ({ action: 'alerts', expected, alerts, version, viewerId: owner.id })
    const mode = preference('all', 'replies')
    assert.equal((await request(template.id, settings, mode, null)).status, 403)
    assert.equal((await request(template.id, settings, preference('all', 'bad'))).status, 422)
    assert.equal((await request(template.id, settings, preference('all', 'off', first.version))).status, 409)
    const replies = await request(template.id, settings, mode)
    assert.equal(replies.body.alerts, 'replies')
    assert.equal(replies.body.version, protectedReply.body.version)
    assert.equal((await request(template.id, settings, preference('all', 'off'))).status, 409)
    assert.deepEqual((await request(template.id, owner)).body, protectedReply.body)
    const target = limited.body.notes.at(-1).id
    const change = async (data, last) => {
      const result = await request(template.id, owner, { ...data, version: last.version })
      assert.equal(result.status, 200)
      return result.body
    }
    const answer = { ...templateEdit, parentId: target }
    const answered = await change(answer, protectedReply.body)
    assert.equal((await notices()).length, 4)
    const done = await change({ action: 'resolve', id: target }, answered)
    const active = await change({ action: 'reopen', id: target }, done)
    assert.equal((await notices()).length, 4, 'status changes are quiet in replies-only mode')
    assert.equal((await request(template.id, settings, preference('replies', 'off', active.version))).status, 200)
    const silent = await change(answer, active)
    assert.equal((await notices()).length, 4)
    assert.equal((await request(template.id, settings, preference('off', 'all', silent.version))).status, 200)
    await change({ action: 'resolve', id: target }, silent)
    assert.equal((await notices()).length, 5, 'restoring all alerts resumes status delivery')
    const standalone = await request(template.id, settings, { ...templateEdit, version: (await request(template.id, settings)).body.version })
    assert.equal(standalone.status, 200)
    const quiet = await request(template.id, settings, preference('all', 'off', standalone.body.version))
    assert.equal(quiet.body.alerts, 'off')
    const removed = await request(template.id, settings, { action: 'remove', version: standalone.body.version, id: standalone.body.notes.at(-1).id })
    assert.equal(removed.body.alerts, 'off', 'another note by this participant remains')
    await updateThemeTemplate(template.id, { status: 'published' })
    const full = {
      version: note.body.version,
      notes: Array.from({ length: MAX_REVIEW_NOTES }, () => ({ ...note.body.notes[0], id: randomUUID() })),
    }
    await db.setting.update({ where: { key: builderReviewKey(template.id) }, data: { value: JSON.stringify(full) } })
    assert.equal((await request(template.id, owner, { ...templateEdit, version: full.version })).status, 422)
    await setEnabled(false)
    assert.equal((await request(template.id, owner)).status, 404)
    assert.equal((await request(template.id, owner, templateEdit)).status, 404)
    await setEnabled(true)
    assert.equal(await deleteThemeTemplate(template.id), true)
    assert.equal((await request(template.id, owner)).status, 404)
    assert.equal(await db.setting.count({ where: { key: builderReviewKey(template.id) } }), 0)
    console.log('PASS Studio review notes: role boundaries, private projection, saved anchors, reply ownership, CAS and audit')
  } finally {
    if (template) await deleteThemeTemplate(template.id)
    for (const id of [...pages, ...(template ? [template.id] : [])]) {
      await db.auditLog.deleteMany({ where: { targetId: id, action: { startsWith: 'studio.review.' } } })
      await db.contentRevision.deleteMany({ where: { entityType: 'builder:' + id } })
      await db.setting.deleteMany({ where: { OR: [{ key: builderKey(id) }, { key: builderReviewKey(id) }, ...allBuilderDrafts(id)] } })
    }
    await db.page.deleteMany({ where: { id: { in: pages.map(Number) } } })
    await db.userNotification.deleteMany({ where: { kind: 'STUDIO_REVIEW', user: { email: { startsWith: stamp, endsWith: '@example.invalid' } } } })
    await db.user.deleteMany({ where: { email: { startsWith: stamp, endsWith: '@example.invalid' } } })
    await db.role.deleteMany({ where: { name: { startsWith: stamp } } })
    if (originalModule) await db.setting.update({ where: { key: moduleKey }, data: { value: originalModule.value } })
    else await db.setting.deleteMany({ where: { key: moduleKey } })
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
