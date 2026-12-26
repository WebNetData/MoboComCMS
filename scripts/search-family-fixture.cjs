const assert = require('node:assert/strict')

// Each fixture owns one record per public Search type and one opening forum post.
// The same data drives the connected suite and the local browser rehearsal.
async function createSearchFamilies(db, stamp, userId) {
  assert.match(stamp, /^[a-z][a-z0-9]{12,50}$/)
  const refs = []
  const name = 'راهنمای یکپارچه ' + stamp
  const publishedAt = new Date(Date.now() - 1500)
  const publication = { status: 'PUBLISHED', publishedAt }
  const forumText = 'متن نمونه انتشار ' + stamp + ' بازبینیشده'
  const image = '/icons/icon-192.png'
  const row = async (tx, model, type, data, pathFor) => {
    const record = await tx[model].create({ data })
    const ref = { model, type, id: record.id, expectedPath: pathFor?.(record) }
    refs.push(ref)
    return record
  }
  await db.$transaction(async tx => {
    const studio = await row(tx, 'studio', 'studio', { name, normalizedName: stamp, logo: image }, r => '/studios/' + r.id)
    await row(tx, 'gameTitle', 'game', { slug: stamp + '-game', title: name, developerStudioId: studio.id, cover: image, ...publication }, r => '/games/' + r.slug)
    await row(tx, 'softwareTitle', 'software', { slug: stamp + '-software', title: name, developerStudioId: studio.id, icon: image, ...publication }, r => '/software/' + r.slug)
    const format = await tx.cinemaFormat.findUniqueOrThrow({ where: { slug: 'movie' }, select: { id: true } })
    const film = await row(tx, 'cinemaTitle', 'title', { slug: stamp + '-cinema', title: name, poster: image, formatId: format.id, ...publication }, r => '/cinema/' + r.slug)
    const person = await row(tx, 'cinemaPerson', 'person', { name, normalizedName: stamp, image }, r => '/cinema/people/' + r.id)
    await tx.cinemaCredit.create({ data: { titleId: film.id, personId: person.id, role: 'CAST' } })
    const artist = await row(tx, 'musicArtist', 'artist', { slug: stamp + '-artist', name, image }, r => '/music/artist/' + r.slug)
    const album = await row(tx, 'musicAlbum', 'album', { slug: stamp + '-album', title: name, artistId: artist.id, cover: image, ...publication }, r => '/music/album/' + r.slug)
    await row(tx, 'musicTrack', 'track', { slug: stamp + '-track', title: name, artistId: artist.id, albumId: album.id, ...publication }, r => '/music/track/' + r.slug)
    await row(tx, 'product', 'product', { slug: stamp + '-product', name, price: 1000, priceMinor: 1000n, active: true, approval: 'APPROVED', image }, r => '/products/' + r.slug)
    await row(tx, 'post', 'post', { slug: stamp + '-post', title: name, content: '<p>متن مقاله</p>', ...publication }, r => '/blog/' + r.slug)
    await row(tx, 'businessProfile', 'business', {
      slug: stamp + '-business', name, domain: stamp + '.example.invalid',
      website: 'https://' + stamp + '.example.invalid', status: 'PUBLISHED',
    }, r => '/businesses/' + r.slug)
    await row(tx, 'promptTemplate', 'prompt', {
      slug: stamp + '-prompt', title: name, content: 'Write a practical neighborhood guide for {{idea}} with examples and clear instructions.', ...publication,
    }, r => '/prompts/templates/' + r.slug)
    const board = await row(tx, 'forumCategory', null, { slug: stamp + '-forum', title: 'تالار آزمایشی' })
    await row(tx, 'forumThread', 'thread', {
      userId, categoryId: board.id, title: name, postCount: 1,
      posts: { create: { userId, postNumber: 1, content: forumText } },
    }, r => '/forum/t/' + r.id)
    await row(tx, 'page', 'page', { slug: stamp + '-page', title: name, content: '<p>متن برگه</p>', status: 'PUBLISHED' }, r => '/p/' + r.slug)
    await row(tx, 'siteForm', 'form', { slug: stamp + '-form', title: name, published: true }, r => '/forms/' + r.slug)
    await row(tx, 'hostingProduct', 'hosting-plan', {
      slug: stamp + '-offer', name, kind: 'CLOUD_SERVER', prices: { create: { currency: 'IRT', cycle: 'HOURLY', amountMinor: 1000n } },
    }, r => '/servers?plan=' + r.slug + '#plan-' + r.slug)
    await row(tx, 'repoProduct', 'repository-package', {
      slug: stamp + '-package', name, kind: 'PLUGIN', active: true,
      releases: { create: { version: '1.0.0', fileId: stamp + '.zip', size: 12, sha256: 'a'.repeat(64), published: true, storageState: 'READY' } },
    }, r => '/repository/' + r.slug)
  })
  return { name, refs, forumText }
}

async function clearSearchFamilies(db, fixture) {
  const refs = fixture.refs.filter(ref => ref.type)
  await db.$transaction(async tx => {
    await tx.searchDocument.deleteMany({ where: { OR: refs.map(({ type, id }) => ({ itemType: type, itemId: id })) } })
    await tx.catalogEdition.deleteMany({ where: { OR: refs.map(({ type, id }) => ({ type, itemId: id })) } })
    for (const { model, id } of [...fixture.refs].reverse()) await tx[model].deleteMany({ where: { id } })
  })
}

module.exports = { createSearchFamilies, clearSearchFamilies }
