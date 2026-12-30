const assert = require('node:assert/strict')

module.exports = async function studioDesigns({ db, stamp, load, call, templateIds, role, owner, editor, setViewer, disabledModules }) {
  const themes = load('src/modules/site/server/http/theme/templates.ts')
  const surface = load('src/modules/site/server/builder-surfaces.ts')
  const builder = load('src/modules/site/server/http/admin/page-builder/route.ts')
  const { resolvePreviewTarget } = load('src/modules/site/server/builder-preview-admin.ts')
  const { publicStudioSamples } = load('src/modules/studios/server/queries.ts')
  const api = '/api/admin/theme-templates'
  const prefix = stamp + '-maker-'
  const add = async (surface, name) => {
    const response = await call(themes.POST, 'POST', api, { type: 'surface', surface, name: prefix + name })
    assert.equal(response.status, 200)
    templateIds.push(response.body.template.id)
    return response.body.template.id
  }
  const patch = (id, data) => call(themes.PATCH, 'PATCH', api, { id, ...data })
  const created = []
  async function insert(key, data) {
    const row = await db[key].create({ data })
    created.unshift(() => db[key].delete({ where: { id: row.id } }))
    return row.id
  }
  const work = name => ({ status: 'PUBLISHED', title: name, slug: prefix + name, publishedAt: new Date(Date.now() - 15000) })
  try {
    const make = suffix => insert('studio', { name: prefix + suffix, normalizedName: prefix + suffix })
    const developer = await make('A'), publisher = await make('B'), hidden = await make('Hidden')
    const game = await insert('gameTitle', { ...work('game'), developerStudioId: developer })
    const app = await insert('softwareTitle', { ...work('app'), publisherStudioId: publisher })
    await insert('gameTitle', { ...work('future'), publisherStudioId: hidden, publishedAt: new Date(Date.now() + 600000) })
    await insert('softwareTitle', { ...work('private'), developerStudioId: hidden, audienceGroups: '[1]' })
    const query = { games: true, software: true, query: prefix, limit: 40 }
    const ids = async filter => (await publicStudioSamples({ ...query, ...filter })).map(row => row.id)
    assert.deepEqual(await ids({ games: false }), [publisher])
    assert.deepEqual(await ids({ software: false }), [developer])
    assert.deepEqual(await ids({ query: prefix + '%' }), [])
    assert.deepEqual(await ids({ exclude: [developer], limit: 1 }), [publisher])
    assert.deepEqual(await ids({ query: '#' + developer.toString().replace(/\d/g, c => '۰۱۲۳۴۵۶۷۸۹'[c]) }), [developer])
    const { getBuilderMedia } = load('src/modules/media/server/queries/page-builder-feed.ts')
    await insert('softwareTitle', { ...work('restricted'), publisherStudioId: publisher, audienceGroups: '[1]' })
    const works = async (source, surface, id, relation) =>
      (await getBuilderMedia(source, 12, undefined, { surface, id, relation })).items.map(item => item.id)
    assert.deepEqual(await works('games-new', 'studio', developer, 'studio'), [game])
    assert.deepEqual(await works('games-new', 'studio', developer, 'publisher'), [])
    assert.deepEqual(await works('software-new', 'studio-reviews', publisher, 'publisher'), [app])
    assert.deepEqual(await works('software-new', 'studio', hidden, 'studio'), [])
    const sibling = await insert('softwareTitle', { ...work('sibling'), publisherStudioId: publisher })
    assert.deepEqual(await works('software-new', 'software', app, 'publisher'), [sibling])
    assert.deepEqual(await works('games-new', 'game', game, 'publisher'), [])
    const siblingGame = await insert('gameTitle', { ...work('sibling-game'), publisherStudioId: publisher })
    const published = await insert('gameTitle', { ...work('published'), publisherStudioId: publisher })
    assert.deepEqual(await works('games-new', 'game', published, 'publisher'), [siblingGame])
    const key = 'entry:' + developer, conditions = [{ mode: 'include', target: key }]
    const profile = await add('studio', 'default')
    const archive = await add('studio-reviews', 'reviews')
    const exact = await add('studio', 'developer')
    disabledModules.add('reviews')
    const disabledArchive = await patch(archive, { status: 'published' })
    assert.equal(disabledArchive.status, 409)
    assert.match(JSON.stringify(disabledArchive.body), /بخش سازندگان یا دیدگاه‌ها در دسترس نیست/)
    assert.equal(await surface.exactSurfaceExample('studio-reviews', developer), null)
    assert.deepEqual(await works('software-new', 'studio-reviews', publisher, 'publisher'), [])
    assert.equal((await surface.exactSurfaceExample('studio', developer)).id, developer)
    disabledModules.clear()
    disabledModules.add('games')
    assert.equal((await patch(exact, { conditions })).status, 400)
    assert.deepEqual(await works('games-new', 'studio', developer, 'studio'), [])
    disabledModules.clear()
    for (const [id, suffix] of [[exact, ''], [archive, '/reviews']]) {
      assert.equal((await patch(id, { conditions })).status, 200)
      const lookup = await call(builder.GET, 'GET', '/api/admin/page-builder?pageId=' + id + '&sampleQuery=' + prefix)
      assert.deepEqual(lookup.body.options, [{ key, title: prefix + 'A', path: '/studios/' + developer + suffix }])
      assert.equal((await resolvePreviewTarget(id, key)).sample, String(developer))
      assert.equal((await resolvePreviewTarget(id, 'entry:' + publisher)).sample, null)
    }
    await db.role.update({ where: { id: role.id }, data: { permissions: 'dashboard.view,cms.pages,settings.manage,games.manage,software.manage' } })
    setViewer(editor)
    assert.equal((await patch(archive, { status: 'published' })).status, 403)
    assert.equal((await patch(exact, { status: 'published' })).status, 200)
    setViewer(owner)
    for (const id of [profile, archive]) assert.equal((await patch(id, { status: 'published' })).status, 200)
    assert.equal((await surface.resolveSurfaceTemplate('studio', developer)).meta.id, exact)
    assert.equal((await surface.resolveSurfaceTemplate('studio', publisher)).meta.id, profile)
    assert.equal((await surface.resolveSurfaceTemplate('studio-reviews', developer)).meta.id, archive)
    assert.equal(await surface.resolveSurfaceTemplate('studio-reviews', publisher), null)
    setViewer(editor)
    assert.equal((await call(themes.DELETE, 'DELETE', api + '?id=' + archive)).status, 403)
    setViewer(owner)
    await db.gameTitle.update({ where: { id: game }, data: { status: 'DRAFT' } })
    for (const id of [exact, archive]) {
      assert.equal((await resolvePreviewTarget(id, key)).sample, null)
      assert.equal((await patch(id, { conditions })).status, 400)
    }
  } finally {
    disabledModules.clear()
    setViewer(owner)
    await db.role.update({ where: { id: role.id }, data: { permissions: role.permissions } })
    for (const remove of created) await remove()
  }
}
