const assert = require('node:assert/strict')
const { NextRequest } = require('next/server')

module.exports = async function checkCollections({
  db, stamp, perms, surfaceDraft, select, themeApi, lookupSample, resolvePreviewTarget, resolveSurfaceTemplate,
}) {
  for (const music of [false, true]) {
    const scope = music ? 'browse-music-playlist' : 'browse-games-franchise'
    const permission = music ? 'music.manage' : 'games.manage'
    const base = music ? '/music/playlist/' : '/games/franchise/'
    const slug = stamp + '-هنر'
    const items = []
    const general = await surfaceDraft(scope)
    const custom = await surfaceDraft(scope)
    const change = async (body, expected = 200) => {
      const result = await themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates', {
        method: 'PATCH', headers: { Origin: 'https://owned.test', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: custom, ...body }),
      }))
      assert.equal(result.status, expected, await result.clone().text())
    }
    const key = item => 'entry:' + item.id
    const conditions = item => [{ mode: 'include', target: key(item) }]
    try {
      for (const kind of ['public', 'draft', 'restricted']) {
        const name = kind === 'public' ? slug : stamp + '-' + kind
        const baseData = { slug: name, title: name }
        const status = kind === 'draft' ? 'DRAFT' : 'PUBLISHED'
        items.push(music
          ? await db.musicPlaylist.create({ data: {
            ...baseData, status, access: kind === 'restricted' ? 'MEMBERS' : 'PUBLIC',
          } })
          : await db.gameFranchise.create({ data: { ...baseData, games: { create: {
            ...baseData, status, publishedAt: new Date(1000),
            audienceGroups: kind === 'restricted' ? '["private"]' : '',
          } } } }))
      }
      const [visible, ...hidden] = items
      const options = [{ key: key(visible), title: slug, path: base + encodeURIComponent(slug) }]
      assert.deepEqual(await lookupSample(general, stamp.toUpperCase()), options)
      assert.equal((await resolvePreviewTarget(general, key(visible))).sample, slug)
      for (const item of hidden) {
        assert.equal((await resolvePreviewTarget(general, key(item))).sample, null)
        await change({ conditions: conditions(item) }, 400)
      }
      await change({ conditions: conditions(visible) })
      perms.delete(permission)
      await select(scope, general, 403)
      await change({ status: 'published' }, 403)
      perms.add(permission)
      await select(scope, general)
      await change({ status: 'published' })
      assert.equal((await resolveSurfaceTemplate(scope, visible.id)).meta.id, custom)
      assert.equal((await resolveSurfaceTemplate(scope, 0)).meta.id, general)
      assert.equal(await resolveSurfaceTemplate(scope + 's', visible.id), null)
      await change({ status: 'draft' })
      await select(scope, null)
      if (music) await db.musicPlaylist.update({ where: { id: visible.id }, data: { access: 'MEMBERS' } })
      else await db.gameTitle.updateMany({ where: { franchiseId: visible.id }, data: { status: 'DRAFT' } })
      assert.equal((await resolvePreviewTarget(custom, key(visible))).sample, null)
      assert.deepEqual(await lookupSample(custom, stamp), [])
      await change({ status: 'published' }, 400)
    } finally {
      perms.add(permission)
      const ids = items.map(item => item.id)
      if (music) await db.musicPlaylist.deleteMany({ where: { id: { in: ids } } })
      else {
        await db.gameTitle.deleteMany({ where: { franchiseId: { in: ids } } })
        await db.gameFranchise.deleteMany({ where: { id: { in: ids } } })
      }
    }
  }
}
