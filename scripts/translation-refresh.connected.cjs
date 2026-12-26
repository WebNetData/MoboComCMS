const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const { encode } = require('next-auth/jwt')
const sourceLoader = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test|check/i)
const db = new PrismaClient()
const host = 'http://translation-refresh.invalid'
const secret = 'fixture-only-' + randomUUID()
process.env.NEXTAUTH_URL = host
process.env.NEXTAUTH_SECRET = secret
const suffix = randomUUID()
const posts = []
const pages = []
const users = []
const calls = []
let duringGeneration
const claimKey = 'lease.content.translation.document.refresh.claims.v1'
const load = sourceLoader({
  '@/platform/database/prisma': { db },
  '@/modules/performance/server/pagecache': { purgeAll: async () => {} },
  react: { ...require('react'), cache: fn => fn },
  '@/modules/ai/server/generation': {
    AiError: class extends Error {},
    async generate() { assert.fail('refresh must not use a paid route') },
    async generateWithoutPaidFallback(prompt, purpose) {
      assert.equal(purpose, 'translation')
      const { segments } = JSON.parse(prompt.user)
      calls.push(segments.map(segment => segment.text))
      if (duringGeneration) await duringGeneration()
      return { text: JSON.stringify({ segments: segments.map(({ id, text }) => ({
        id, text: 'EN ' + (text.match(/⟦\d+⟧/g) || []).join(' '),
      })) }) }
    },
  },
})
const http = load('src/modules/content/server/translations/http.ts')

const heading = (id, text) => ({ id, version: 1, type: 'content.heading', props: { level: 2, text } })
const document = (...blocks) => ({ version: 1, blocks })
const container = (...children) => ({ id: 'layout_frame', type: 'layout.container', version: 1, props: {}, children })
const first = heading('first_block', 'این بخش ثابت است')
const second = heading('second_block', 'متن دوم پیش از تغییر')
const next = heading('second_block', 'بخش دوم پس از اصلاح')
const third = heading('third_block', 'این بخش نیز ثابت است')
const added = heading('added_block', 'افزودهٔ جدید در منبع')
const manual = heading('local_block', 'Handwritten translator note')

async function actor() {
  const user = await db.user.create({ data: {
    role: 'ADMIN', email: randomUUID() + '@example.invalid', passwordHash: 'synthetic',
  } })
  users.push(user.id)
  return encode({ secret, token: { uid: String(user.id), authAt: Date.now() } })
}

async function post(key, body) {
  const row = await db.post.create({ data: {
    slug: 'translation-refresh-' + suffix + '-' + key, title: 'عنوان پایدار', excerpt: 'خلاصهٔ پایدار',
    content: '<p>متن عمومی</p>', editorFormat: 'blocks-v1', contentDocument: JSON.stringify(body),
    status: 'PUBLISHED', access: 'PUBLIC', publishedAt: new Date(Date.now() - 1000),
  } })
  posts.push(row.id)
  return row
}

const editSource = (id, content) => db.post.update({ where: { id }, data: { contentDocument: JSON.stringify(content) } })

async function send(token, id, method, data, expectedStatus = 200, kind = 'posts') {
  const response = await http[method](new NextRequest(`${host}/api/admin/content-translations/${kind}/${id}/en`, {
    method, headers: { origin: host, 'content-type': 'application/json', cookie: 'next-auth.session-token=' + token },
    ...(data ? { body: JSON.stringify(data) } : {}),
  }), { params: Promise.resolve({ kind, id: String(id), locale: 'en' }) })
  const body = await response.json()
  assert.equal(response.status, expectedStatus, JSON.stringify(body))
  return body
}

async function generate(token, id, { refresh = false, status = 200, kind = 'posts' } = {}) {
  const { translation, source } = await send(token, id, 'GET', undefined, 200, kind)
  return send(token, id, 'POST', {
    updatedAt: translation?.updatedAt ?? null, sourceVersion: source.generationVersion, ...(refresh && { refreshChanged: true }),
  }, status, kind)
}

const stored = id => db.contentTranslation.findFirstOrThrow({ where: { postId: id, locale: 'en' } })
const draftDoc = row => JSON.parse(row.document)

async function checkPageRefresh(token) {
  const page = await db.page.create({ data: {
    slug: 'translation-refresh-' + suffix + '-page', title: 'برگهٔ آزمایشی', status: 'PUBLISHED',
    content: '<p>متن عمومی</p>', editorFormat: 'blocks-v1', contentDocument: JSON.stringify(document(first, second, third)),
  } })
  pages.push(page.id)
  const generated = await generate(token, page.id, { kind: 'pages' })
  const read = () => db.contentTranslation.findFirstOrThrow({ where: { pageId: page.id, locale: 'en' } })
  const translation = draftDoc(await read())
  translation.blocks[0].props.text = 'Hand-edited public page title'
  await send(token, page.id, 'PUT', { updatedAt: generated.updatedAt, document: translation }, 200, 'pages')
  await db.page.update({ where: { id: page.id }, data: { contentDocument: JSON.stringify(document(first, next, third)) } })
  const before = calls.length
  await generate(token, page.id, { refresh: true, kind: 'pages' })
  const updatedSummary = [first, next, third].map(block => block.props.text).join(' ')
  assert.deepEqual(calls.slice(before), [[next.props.text, updatedSummary]],
    'refresh translates the edited block and the page summary derived from it')
  const refreshed = await read()
  assert.equal(refreshed.publishedAt, null)
  assert.deepEqual(draftDoc(refreshed).blocks[0], translation.blocks[0])
  assert.deepEqual(draftDoc(refreshed).blocks[2], translation.blocks[2])
}

async function main() {
  const originalClaims = await db.setting.findUnique({ where: { key: claimKey } })
  const token = await actor()
  const before = await post('manual', document(first, container(second, third)))
  let translated = await generate(token, before.id)
  assert.equal(translated.hasTranslationBaseline, true)
  assert.equal(translated.canRefreshTranslation, false)
  translated = await send(token, before.id, 'PATCH', { action: 'publish', updatedAt: translated.updatedAt, sourceVersion: translated.sourceVersion })
  const live = (await stored(before.id)).liveDocument
  const originalDraft = draftDoc(await stored(before.id))
  originalDraft.blocks[0].props.text = 'Edited by the translator'
  originalDraft.blocks.push(manual)
  await send(token, before.id, 'PUT', { updatedAt: translated.updatedAt, document: originalDraft })
  const reviewedDraft = draftDoc(await stored(before.id))

  await editSource(before.id, document(first, container(next, third)))
  const info = await send(token, before.id, 'GET')
  assert.equal(info.translation.canRefreshTranslation, true)
  const callsBefore = calls.length
  const refreshed = await generate(token, before.id, { refresh: true })
  assert.deepEqual(calls.slice(callsBefore), [[next.props.text]])
  assert.equal(refreshed.canRefreshTranslation, false)
  const saved = await stored(before.id)
  assert.equal(saved.liveDocument, live)
  assert.equal(draftDoc(saved).blocks[0].props.text, 'Edited by the translator')
  assert.deepEqual(draftDoc(saved).blocks.at(-1), reviewedDraft.blocks.at(-1))
  assert.deepEqual(draftDoc(saved).blocks[1].children[1], reviewedDraft.blocks[1].children[1])
  const refreshedAgain = await generate(token, before.id, { refresh: true, status: 409 })
  assert.equal(refreshedAgain.code, 'TRANSLATION_SOURCE_UNCHANGED')
  assert.equal(calls.length, callsBefore + 1)

  await editSource(before.id, document(heading('first_block', 'منبع بخش اول اکنون تغییر کرده'), container(next, third)))
  const conflict = await generate(token, before.id, { refresh: true, status: 409 })
  assert.equal(conflict.code, 'TRANSLATION_REFRESH_CONFLICT')
  assert.equal(calls.length, callsBefore + 1, 'conflicting translator edits never trigger a provider call')
  assert.equal((await stored(before.id)).document, saved.document)
  await editSource(before.id, document(container(next, third)))
  const removalConflict = await generate(token, before.id, { refresh: true, status: 409 })
  assert.equal(removalConflict.code, 'TRANSLATION_REFRESH_CONFLICT', 'a source deletion must not discard translator edits')
  assert.equal(calls.length, callsBefore + 1)

  const shape = await post('layout', document(first, container(second, third)))
  await generate(token, shape.id)
  await editSource(shape.id, document(container(third, added), first))
  const beforeLayout = calls.length
  await generate(token, shape.id, { refresh: true })
  assert.deepEqual(calls.slice(beforeLayout), [[added.props.text]])
  assert.deepEqual(draftDoc(await stored(shape.id)).blocks.map(block => block.id), ['layout_frame', 'first_block'])
  assert.deepEqual(draftDoc(await stored(shape.id)).blocks[0].children.map(block => block.id), ['third_block', 'added_block'])

  const beforeMove = calls.length
  await editSource(shape.id, document(first, container(third, added)))
  await generate(token, shape.id, { refresh: true })
  assert.equal(calls.length, beforeMove, 'layout-only refresh does not use the provider')

  await db.contentTranslation.update({ where: { id: (await stored(shape.id)).id }, data: { translationBaseline: '' } })
  const old = await send(token, shape.id, 'GET')
  assert.equal(old.translation.hasTranslationBaseline, false)
  await send(token, shape.id, 'PATCH', {
    action: 'baseline', updatedAt: old.translation.updatedAt, sourceVersion: old.source.generationVersion,
  })
  assert.equal((await send(token, shape.id, 'GET')).translation.hasTranslationBaseline, true)
  assert.equal(calls.length, beforeMove)
  await db.post.update({ where: { id: shape.id }, data: { editorFormat: 'legacy', contentDocument: '' } })
  const legacy = await generate(token, shape.id, { refresh: true, status: 409 })
  assert.equal(legacy.code, 'TRANSLATION_BASELINE_REQUIRED')
  assert.equal(calls.length, beforeMove)

  const tokenTwo = await actor()
  const guarded = await post('race', document(first, second))
  const draft = await generate(tokenTwo, guarded.id)
  await editSource(guarded.id, document(first, next))
  duringGeneration = () => editSource(guarded.id, document(first, heading('second_block', 'منبع عوض شد')))
  const stale = await generate(tokenTwo, guarded.id, { refresh: true, status: 409 })
  duringGeneration = undefined
  assert.equal(stale.code, 'CHANGED')
  assert.equal((await stored(guarded.id)).updatedAt.toISOString(), draft.updatedAt)

  await db.post.update({ where: { id: guarded.id }, data: { access: 'MEMBERS' } })
  const beforePrivate = calls.length
  await generate(tokenTwo, guarded.id, { refresh: true, status: 409 })
  assert.equal(calls.length, beforePrivate)

  const concurrent = await post('concurrent', document(first, second))
  const current = await generate(tokenTwo, concurrent.id)
  await editSource(concurrent.id, document(first, next))
  let entered
  let resume
  const inProvider = new Promise(resolve => { entered = resolve })
  const releaseProvider = new Promise(resolve => { resume = resolve })
  duringGeneration = async () => { entered(); await releaseProvider }
  const beforeRace = calls.length
  const running = generate(tokenTwo, concurrent.id, { refresh: true, status: 409 })
  try {
    await Promise.race([inProvider, running.then(() => { throw new Error('Refresh did not reach the provider') })])
    const collision = await generate(await actor(), concurrent.id, { refresh: true, status: 409 })
    assert.equal(collision.code, 'TRANSLATION_REFRESH_BUSY')
    assert.equal(calls.length, beforeRace + 1)
    const changedDraft = draftDoc(await stored(concurrent.id))
    changedDraft.blocks[0].props.text = 'Saved while generation was running'
    await send(tokenTwo, concurrent.id, 'PUT', { document: changedDraft, updatedAt: current.updatedAt })
  } finally { resume() }
  assert.equal((await running).code, 'CHANGED')
  duringGeneration = undefined
  assert.equal(draftDoc(await stored(concurrent.id)).blocks[0].props.text, 'Saved while generation was running')
  await generate(tokenTwo, concurrent.id, { refresh: true })
  assert.equal(calls.length, beforeRace + 2, 'a stale refresh releases the claim for the next review')
  assert.equal(draftDoc(await stored(concurrent.id)).blocks[0].props.text, 'Saved while generation was running')

  const metadataToken = await actor()
  const title = 'عنوان تازهٔ مطلب'
  const excerpt = 'توضیح تازهٔ مطلب'
  await db.post.update({ where: { id: concurrent.id }, data: { title } })
  await generate(metadataToken, concurrent.id, { refresh: true })
  await db.post.update({ where: { id: concurrent.id }, data: { excerpt } })
  await generate(metadataToken, concurrent.id, { refresh: true })
  assert.deepEqual(calls.slice(beforeRace + 2), [[title], [excerpt]], 'each changed metadata field is translated independently')
  assert.equal(draftDoc(await stored(concurrent.id)).blocks[0].props.text, 'Saved while generation was running')
  await checkPageRefresh(await actor())

  const claim = await db.setting.findUnique({ where: { key: claimKey } })
  if (!originalClaims && claim?.value === '{}') await db.setting.deleteMany({ where: { key: claimKey, value: '{}' } })
  assert.equal(await db.auditLog.count({ where: { targetType: 'content-translations', targetId: String((await stored(concurrent.id)).id), action: 'content.translation.refresh' } }), 3)
  console.log('Translation refresh: selected source blocks only, preserved edits and live version, structural changes, manual baseline, source race and privacy passed')
}

main().finally(async () => {
  try {
    const rows = await db.contentTranslation.findMany({ where: { OR: [{ postId: { in: posts } }, { pageId: { in: pages } }] }, select: { id: true } })
    const ids = rows.map(row => row.id)
    await db.contentRevision.deleteMany({ where: { entityType: 'content-translations', entityId: { in: ids } } })
    await db.auditLog.deleteMany({ where: { targetType: 'content-translations', targetId: { in: ids.map(String) } } })
    await db.post.deleteMany({ where: { id: { in: posts } } })
    await db.page.deleteMany({ where: { id: { in: pages } } })
    await db.user.deleteMany({ where: { id: { in: users } } })
  } finally { await db.$disconnect() }
}).catch(error => { console.error(error); process.exitCode = 1 })
