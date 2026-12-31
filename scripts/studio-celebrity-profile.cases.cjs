const assert = require('node:assert/strict')

module.exports = async function celebrityDesigns({ db, stamp, load, call, templateIds, role, owner, editor, disabledModules, setViewer }) {
  const themes = load('src/modules/site/server/http/theme/templates.ts')
  const surface = load('src/modules/site/server/builder-surfaces.ts')
  const builder = load('src/modules/site/server/http/admin/page-builder/route.ts')
  const { resolvePreviewTarget } = load('src/modules/site/server/builder-preview-admin.ts')
  const { publicCelebritySamples, celebrityBySlug, celebrityCollaborators } = load('src/modules/celebrities/server/celebrities.ts')
  const api = '/api/admin/theme-templates'
  const prefix = stamp + '-profile-'
  const add = async name => {
    const response = await call(themes.POST, 'POST', api, { type: 'surface', surface: 'celebrity', name: prefix + name })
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
  const work = name => ({ title: name, slug: prefix + name, publishedAt: new Date(Date.now() - 15000) })
  try {
    const musicArtistId = await insert('musicArtist', { name: prefix, slug: prefix + 'music' })
    const cinemaPersonId = await insert('cinemaPerson', { name: prefix, normalizedName: prefix })
    const singer = await insert('celebrity', { musicArtistId, name: prefix + 'A', slug: prefix + 'singer' })
    const actor = await insert('celebrity', { cinemaPersonId, name: prefix + 'B', slug: prefix + 'actor' })
    const titleId = await insert('cinemaTitle', work('movie'))
    await insert('cinemaCredit', { titleId, personId: cinemaPersonId, role: 'CAST' })
    const albumId = await insert('musicAlbum', { ...work('private'), artistId: musicArtistId, audienceGroups: '[1]' })
    const restricted = await insert('musicTrack', { ...work('inside'), artistId: musicArtistId, albumId })
    const collaborator = await insert('musicArtist', { name: prefix + 'Other', slug: prefix + 'other' })
    await insert('celebrity', { musicArtistId: collaborator, name: prefix + 'C', slug: prefix + 'other' })
    await insert('musicCredit', { trackId: restricted, artistId: collaborator, role: 'FEATURED' })
    const pick = (cinema, music) => publicCelebritySamples({ cinema, music, query: prefix, limit: 40 })
    assert.deepEqual(await pick(false, true), [])
    assert.equal(await celebrityBySlug(prefix + 'singer', {}), null, 'a restricted album cannot qualify a public profile')
    assert.equal(await celebrityBySlug(prefix + 'other', {}), null, 'a restricted credit cannot qualify a profile')
    const song = await insert('musicTrack', { ...work('song'), artistId: musicArtistId })
    assert.equal((await celebrityBySlug(prefix + 'singer', {})).card.songs, 1, 'count only tracks outside restricted albums')
    assert.deepEqual(await celebrityCollaborators({ cinemaPersonId: null, musicArtistId: collaborator }, {}), [])
    assert.deepEqual((await pick(true, false)).map(row => row.id), [actor])
    assert.deepEqual((await pick(false, true)).map(row => row.id), [singer])
    assert.deepEqual(await pick(false, false), [])
    const rules = await call(themes.GET, 'GET', api + '?browseScope=celebrity&q=' + prefix.toUpperCase())
    assert.equal(rules.status, 200)
    assert.deepEqual(rules.body.options, [
      { id: singer, title: prefix + 'A', slug: prefix + 'singer' },
      { id: actor, title: prefix + 'B', slug: prefix + 'actor' },
    ])
    const fallback = await add('general'), exact = await add('singer')
    const key = 'entry:' + singer, conditions = [{ mode: 'include', target: key }]
    assert.equal((await patch(exact, { conditions })).status, 200)
    const result = await call(builder.GET, 'GET', '/api/admin/page-builder?pageId=' + exact + '&sampleQuery=' + prefix)
    assert.deepEqual(result.body.options, [{ key, title: prefix + 'A', path: '/celebrities/' + prefix + 'singer' }])
    assert.equal((await resolvePreviewTarget(exact, key)).sample, prefix + 'singer')
    assert.equal((await resolvePreviewTarget(exact, 'entry:' + actor)).sample, null)
    await db.role.update({ where: { id: role.id }, data: { permissions: 'dashboard.view,cms.pages,settings.manage,music.manage' } })
    setViewer(editor)
    assert.equal((await patch(exact, { status: 'published' })).status, 403)
    setViewer(owner)
    for (const id of [fallback, exact]) assert.equal((await patch(id, { status: 'published' })).status, 200)
    assert.equal((await surface.resolveSurfaceTemplate('celebrity', singer)).meta.id, exact)
    assert.equal((await surface.resolveSurfaceTemplate('celebrity', actor)).meta.id, fallback)
    setViewer(editor)
    assert.equal((await patch(exact, { status: 'draft' })).status, 403)
    assert.equal((await call(themes.DELETE, 'DELETE', api + '?id=' + exact)).status, 403)
    setViewer(owner)
    await db.musicTrack.update({ where: { id: song }, data: { status: 'DRAFT' } })
    assert.equal((await resolvePreviewTarget(exact, key)).sample, null)
    assert.equal((await surface.exactSurfaceExample('celebrity', singer)), null)
    assert.equal((await patch(exact, { conditions })).status, 400)
    assert.equal((await patch(exact, { status: 'draft' })).status, 200)
    assert.equal((await patch(exact, { status: 'published' })).status, 400)

    const { getBuilderMedia } = load('src/modules/media/server/queries/page-builder-feed.ts')
    const works = async (source, id, relation, surface = 'celebrity', selection) =>
      (await getBuilderMedia(source, 12, selection, { surface, id, relation })).items.map(item => item.id)
    const credit = async (name, role, kind = 'MOVIE') => {
      const id = await insert('cinemaTitle', { ...work(name), kind })
      await insert('cinemaCredit', { titleId: id, personId: cinemaPersonId, role })
      return id
    }
    const second = await credit('second', 'CAST')
    const directed = await credit('directed', 'DIRECTOR')
    const produced = await credit('produced', 'PRODUCER')
    const series = await credit('series', 'PRODUCER', 'SERIES')
    const films = 'cinema-movies'
    assert.deepEqual(await works(films, actor, 'actor', 'celebrity', { mode: 'manual', ids: [second, produced, titleId] }), [second, titleId])
    assert.deepEqual(await works(films, actor, 'director'), [directed])
    assert.deepEqual(await works(films, actor, 'producer'), [produced])
    assert.deepEqual(await works(films, titleId, 'actor', 'movie'), [second])
    assert.deepEqual(await works(films, series, 'producer', 'series'), [produced])
    assert.deepEqual(await works(films, singer, 'actor'), [])
    const guest = await insert('musicArtist', { name: prefix + 'Guest', slug: prefix + 'guest' })
    const featured = await insert('musicTrack', { ...work('featured'), artistId: guest })
    const album = await insert('musicAlbum', { ...work('released'), artistId: musicArtistId })
    await insert('musicCredit', { trackId: featured, artistId: musicArtistId, role: 'FEATURED' })
    await insert('musicCredit', { trackId: song, artistId: musicArtistId, role: 'VOCAL' })
    const tracks = 'music-new'
    assert.deepEqual(await works(tracks, singer, 'artist'), [])
    assert.deepEqual(await works(tracks, singer, 'credit'), [featured])
    assert.deepEqual(await works('music-albums', singer, 'artist'), [album])
    assert.deepEqual(await works(tracks, album, 'credit', 'album'), [featured])
    await db.musicTrack.update({ where: { id: song }, data: { status: 'PUBLISHED' } })
    assert.deepEqual(await works(tracks, song, 'credit', 'track'), [featured])
    assert.deepEqual(await works(tracks, singer, 'artist'), [song])
    disabledModules.add('cinema')
    disabledModules.add('music')
    assert.deepEqual(await works(tracks, singer, 'artist'), [])
    assert.deepEqual(await works(films, actor, 'producer'), [])
    disabledModules.clear()
    await db.musicArtist.update({ where: { id: musicArtistId }, data: { mergedIntoId: guest } })
    assert.deepEqual(await works(tracks, singer, 'credit'), [])
    await db.musicArtist.update({ where: { id: musicArtistId }, data: { mergedIntoId: null } })
  } finally {
    disabledModules.clear()
    setViewer(owner)
    await db.role.update({ where: { id: role.id }, data: { permissions: role.permissions } })
    for (const remove of created) await remove()
  }
}
