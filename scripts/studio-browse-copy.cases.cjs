const assert = require('node:assert/strict')
const { NextRequest } = require('next/server')

module.exports = async function browseCopy({
  db, req, api, faultHome, actor, perms, templates, builder, load, surfaceDraft, select, createdKeys, resolveSurfaceTemplate, closedDuringCopy,
}) {
  const { doc, col, sec, w } = load('src/modules/site/domain/builder-template-kit')
  const listing = text => doc([sec([col([w('heading', { text }), w('surface-content', {})])])])
  const sourceId = await surfaceDraft('browse-movie', listing('saved'))
  const destination = 'surface-browse-games'
  const targetId = await surfaceDraft('browse-games')
  await select('browse-games', targetId)
  const summary = async (status = 200, id = sourceId, to = destination) => {
    const { revision } = await templates.readThemeIndex()
    const params = new URLSearchParams({ browseSource: id, destination: to, revision })
    const r = await api.GET(new NextRequest(req.url + '?' + params))
    assert.equal(r.status, status, await r.clone().text())
    if (status !== 200) return
    assert.equal(r.headers.get('cache-control'), 'private, no-store')
    const { options } = await r.json()
    assert.equal(options.length, 1)
    const { copyRevision, ...counts } = options[0]
    assert.match(copyRevision, /^[0-9a-f]{64}$/)
    assert.deepEqual(counts, { sections: 1, widgets: 2 })
    return { action: 'browse-copy', sourceId: id, destination: to, revision, copyRevision }
  }
  const submit = async (payload, status, origin = true) => {
    const r = await api.POST(new NextRequest(req.url, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: 'https://owned.test' } : {}) },
      body: JSON.stringify({ ...payload, status: 'published', conditions: [], surface: 'dashboard' }),
    }))
    assert.equal(r.status, status, await r.clone().text())
    if (status !== 200) return
    const state = await r.json()
    createdKeys.add(builder.builderKey(state.createdId))
    const copy = state.templates.find(t => t.id === state.createdId)
    assert.equal(copy.status, 'draft')
    assert.equal(copy.surface, 'browse-games')
    assert.equal(copy.placement.kind, 'none')
    assert.deepEqual(copy.conditions, [{ mode: 'include', target: 'all' }])
    assert.equal((await resolveSurfaceTemplate('browse-games', 0)).meta.id, targetId)
    return copy.id
  }
  const start = await summary()
  await submit(start, 403, false)
  await summary(400, sourceId, 'surface-browse-movie')
  await summary(400, sourceId, 'surface-game')
  await summary(404, 'tpl-surface-absent')
  for (const permission of ['games.manage', 'cinema.manage']) {
    perms.delete(permission)
    try { await summary(403); await submit(start, 403) } finally { perms.add(permission) }
  }
  const changed = listing('new saved version')
  changed.code.html = '<p>page code</p>'
  changed.layout.header = 'none'
  await builder.saveBuilderDoc(sourceId, changed, actor)
  await submit(start, 409)
  const saved = await builder.readBuilderState(sourceId)
  createdKeys.add(builder.draftKey(sourceId, actor.id))
  await builder.saveBuilderDraft(sourceId, listing('private'), actor.id, saved.revision)
  const current = await summary()
  const before = await templates.readThemeIndex()
  const writes = () => Promise.all([
    db.contentRevision.count({ where: { actorId: actor.id } }),
    db.setting.count({ where: { key: { startsWith: 'page.builder.tpl-' } } }),
    db.auditLog.count({ where: { actorUserId: actor.id } }),
  ])
  const baseline = await writes()
  for (const id of ['games', 'cinema']) {
    await assert.rejects(closedDuringCopy(id).copyBrowseDraft(req, current), e => e.status === 409 && e.message.includes('نگهداری'))
  }
  const { safeTransferLinks } = load('src/modules/site/server/builder-transfer')
  assert.equal(await safeTransferLinks(saved.doc, sourceId), false, 'the clipboard cannot transfer native slots')
  assert.equal(await safeTransferLinks(doc([sec([col([w('heading', { text: 'portable' })])])]), sourceId), true)
  await assert.rejects(faultHome.copyBrowseDraft(req, current), /owned audit failure/)
  assert.deepEqual(await writes(), baseline)
  assert.equal((await templates.readThemeIndex()).revision, before.revision)
  const copy = await submit(current, 200)
  await submit(current, 409)
  const copied = await builder.getBuilderDoc(copy)
  assert.deepEqual(copied.sections, saved.doc.sections)
  assert.equal(copied.code.html, '')
  assert.equal(copied.layout.header, 'default')
  assert.deepEqual(await builder.readBuilderState(sourceId), saved)
  assert.equal((await builder.getBuilderDraft(sourceId, actor.id)).doc.sections[0].columns[0].widgets[0].props.text, 'private')
  assert.equal((await templates.listThemeTemplates()).filter(t => t.id === copy).length, 1)
  await select('browse-movie', sourceId)
  await submit(await summary(), 200)
  assert.equal((await resolveSurfaceTemplate('browse-movie', 0)).meta.id, sourceId)
  await select('browse-movie', null)
  await select('browse-games', null)
  for (const widget of [w('html', { advanced: '1' }), w('template', { templateId: 'missing-copy-target' }), w('product-hero', {})]) {
    const design = listing('unsafe')
    design.sections[0].columns[0].widgets[0] = widget
    await builder.saveBuilderDoc(sourceId, design, actor)
    const input = await summary()
    const before = await writes()
    await submit(input, 422)
    assert.deepEqual(await writes(), before)
    assert.equal((await templates.readThemeIndex()).revision, input.revision)
  }
  const specific = await surfaceDraft('browse-games-category')
  await templates.updateThemeTemplate(specific, { conditions: [{ mode: 'include', target: 'entry:7' }] })
  await summary(400, specific)
}
