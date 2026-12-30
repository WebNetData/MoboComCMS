const assert = require('node:assert/strict')

module.exports = async function relatedMedia({ db, stamp, load }) {
  const { getBuilderMedia } = load('src/modules/media/server/queries/page-builder-feed.ts')
  const prefix = stamp + '-related'
  const hidden = { audienceGroups: '["private"]' }
  const created = []
  async function add(model, data) {
    const row = await db[model].create({ data })
    created.unshift(() => db[model].delete({ where: { id: row.id } }))
    return row.id
  }
  const item = (model, fields) => add(model, {
    title: prefix, slug: prefix + '-' + created.length, publishedAt: new Date(Date.now() - 30000), ...fields,
  })
  const list = async (source, surface, id, relation, selection, limit = 6) => {
    const feed = await getBuilderMedia(source, limit, selection, { surface, id, relation })
    return feed.items.map(entry => entry.id)
  }
  try {
    const artistId = await add('musicArtist', { slug: prefix, name: prefix })
    // Membership gates playback. The album and its track metadata are still listed.
    const albumId = await item('musicAlbum', { artistId, access: 'MEMBERS' })
    const otherAlbum = await item('musicAlbum', { artistId })
    const restricted = await item('musicAlbum', { artistId, ...hidden })
    const track = await item('musicTrack', { artistId, albumId })
    const sibling = await item('musicTrack', { artistId, albumId })
    const single = await item('musicTrack', { artistId })
    const privateTrack = await item('musicTrack', { artistId, albumId: restricted })
    const choices = { mode: 'manual', ids: [track, privateTrack, single, sibling] }
    assert.deepEqual(await list('music-new', 'track', track, 'album', choices, 1), [sibling])
    assert.deepEqual(await list('music-top', 'track', track, 'artist', choices), [single, sibling])
    assert.deepEqual(await list('music-new', 'track', single, 'album'), [])
    assert.deepEqual(await list('music-new', 'track', privateTrack, 'artist'), [])
    assert.deepEqual(await list('music-new', 'album', restricted, 'album'), [])
    assert.deepEqual(await list('music-new', 'album', albumId, 'album', choices), [track, sibling])
    assert.deepEqual(await list('music-albums', 'album', albumId, 'artist'), [otherAlbum])
    assert.deepEqual(await list('music-albums', 'track', track, 'artist', { mode: 'exclude', ids: [otherAlbum] }), [albumId])

    const personId = await add('cinemaPerson', { name: prefix, normalizedName: prefix })
    const formatId = await add('cinemaFormat', { name: prefix, slug: prefix })
    const movie = await item('cinemaTitle', { formatId })
    const series = await item('cinemaTitle', { kind: 'SERIES' })
    const actor = await item('cinemaTitle', { formatId })
    const draft = await item('cinemaTitle', { formatId, status: 'DRAFT' })
    for (const titleId of [movie, series, actor, draft]) {
      await add('cinemaCredit', { personId, titleId, role: titleId === actor ? 'CAST' : 'DIRECTOR' })
    }
    assert.deepEqual(await list('cinema-series', 'movie', movie, 'director'), [series])
    assert.deepEqual(await list('cinema-movies', 'movie', movie, 'director'), [])
    assert.deepEqual(await list('cinema-movies', 'series', series, 'director'), [movie])
    assert.deepEqual(await list('cinema-movies', 'series', movie, 'format'), [])
    assert.deepEqual(await list('cinema-movies', 'movie', movie, 'format'), [actor])
    assert.deepEqual(await list('cinema-movies', 'movie', draft, 'format'), [])

    const developerStudioId = await add('studio', { name: prefix, normalizedName: prefix })
    const game = await item('gameTitle', { developerStudioId })
    const release = await item('gameTitle', { developerStudioId, score: 8 })
    await item('gameTitle', { developerStudioId, score: 9, ...hidden })
    assert.deepEqual(await list('games-top', 'game', game, 'studio'), [release])
    assert.deepEqual(await list('games-new', 'software', game, 'studio'), [])
    const app = await item('softwareTitle', { developerStudioId, category: prefix })
    const peer = await item('softwareTitle', { category: prefix })
    const suite = await item('softwareTitle', { developerStudioId })
    assert.deepEqual(await list('software-new', 'software', app, 'category'), [peer])
    assert.deepEqual(await list('software-top', 'software', app, 'studio'), [suite])
    assert.deepEqual(await list('software-new', 'software', suite, 'category'), [])
  } finally {
    for (const remove of created) await remove()
  }
}
