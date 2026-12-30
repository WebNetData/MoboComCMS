const assert = require('node:assert/strict')

module.exports = async function mediaEntries({ db, stamp, call, load }) {
  const api = load('src/modules/site/server/http/builder/templates.ts')
  const { getBuilderMedia } = load('src/modules/media/server/queries/page-builder-feed.ts')
  const movies = 'cinema-movies'
  const prefix = stamp + '-item-'
  const choose = (source = movies, selected = '', after = '', q = prefix.toUpperCase()) =>
    call(api.GET, 'GET', '/api/admin/builder/templates?' + new URLSearchParams({
      pageId: 'blog', options: 'feed-entries', type: 'media', source, q, selected, after,
    }))
  const ids = async (mode, ids, limit = 4, source = movies) =>
    (await getBuilderMedia(source, limit, { mode, ids })).items.map(row => row.id)
  try {
    const now = Date.now()
    const rows = await db.cinemaTitle.createManyAndReturn({
      data: [
        ...Array.from({ length: 18 }, (_, i) => ({ dubbed: i === 0 })),
        { kind: 'SERIES' }, { audienceGroups: '["private"]' }, { status: 'DRAFT' },
        { publishedAt: new Date(now + 600000) },
      ].map((extra, i) => ({
        title: stamp + ' ' + i, slug: prefix + i, status: 'PUBLISHED',
        publishedAt: new Date(now - 30000 + 1000 * i), ...extra,
      })),
      select: { id: true, title: true },
    })
    rows.sort((a, b) => Number(a.title.split(' ')[1]) - Number(b.title.split(' ')[1]))
    const [old, newest] = [rows[0].id, rows[17].id]
    const hidden = rows.slice(18).map(row => row.id)
    const page = rows.slice(0, 18).sort((a, b) => b.id - a.id)
    assert.equal((await choose('bogus')).status, 400)
    const result = await choose(movies, [old, ...hidden, newest].join(','))
    assert.equal(result.status, 200)
    assert.deepEqual(result.body, { entries: page.slice(0, 16), selected: [rows[0], rows[17]], next: page[15].id })
    assert.deepEqual((await choose(movies, '', result.body.next)).body, { entries: page.slice(16), selected: [], next: null })
    assert.deepEqual((await choose('cinema-dubbed')).body.entries, [rows[0]])
    assert.deepEqual((await choose('cinema-series')).body.entries, [rows[18]])
    assert.deepEqual((await choose(movies, '', '', prefix + '%')).body.entries, [])
    assert.deepEqual(await ids('manual', [...hidden, old, newest], 1), [old])
    assert.deepEqual(await ids('include', [old, ...hidden, newest]), [newest, old])
    assert.deepEqual(await ids('exclude', [newest], 1), [rows[16].id])
    assert.deepEqual(await ids('manual', [newest, old], 2, 'cinema-dubbed'), [old])
    await db.cinemaTitle.update({ where: { id: old }, data: { status: 'DRAFT' } })
    assert.deepEqual(await ids('manual', [old, ...hidden]), [])
    assert.deepEqual((await choose(movies, String(old))).body.selected, [])
  } finally {
    await db.cinemaTitle.deleteMany({ where: { slug: { startsWith: prefix } } })
  }
}
