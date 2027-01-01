const assert = require('node:assert/strict')
const { NextRequest } = require('next/server')

module.exports = async function forumArchives({
  db, stamp, perms, surfaceDraft, select, themeApi, lookupSample, resolvePreviewTarget, resolveSurfaceTemplate,
}) {
  const live = { status: 'PUBLISHED', access: 'PUBLIC', publishedAt: new Date(Date.now() - 60000) }
  const studio = await db.studio.create({ data: { name: stamp, normalizedName: stamp } })
  const created = []
  try {
    for (const [type, model] of [['game', db.gameTitle], ['software', db.softwareTitle], ['studio', db.studio]]) {
      const title = type === 'studio' ? studio.name : stamp + '-' + type
      const row = type === 'studio' ? studio : await model.create({ data: {
        ...live, title, slug: title, developerStudioId: studio.id,
      } })
      if (type !== 'studio') created.push([model, row.id])
      const surface = 'browse-forum-' + type
      const general = await surfaceDraft(surface), exact = await surfaceDraft(surface)
      const key = 'entry:' + row.id
      const publish = async expected => {
        const response = await themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates', {
          method: 'PATCH', headers: { Origin: 'https://owned.test', 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: exact, status: 'published', conditions: [{ mode: 'include', target: key }] }),
        }))
        assert.equal(response.status, expected, await response.clone().text())
      }
      await publish(403)
      perms.add('forum.moderate')
      await select(surface, general)
      await publish(200)
      assert.deepEqual(await lookupSample(general, title), [{ key, title, path: '/forum/related/' + type + '/' + row.id }])
      assert.equal((await resolvePreviewTarget(exact, key)).sample, String(row.id))
      assert.equal((await resolveSurfaceTemplate(surface, row.id)).meta.id, exact)
      assert.equal((await resolveSurfaceTemplate(surface, row.id + 1)).meta.id, general)
      await select(surface, null)
      if (type === 'studio') {
        for (const [owner, id] of created) await owner.update({ where: { id }, data: { status: 'DRAFT' } })
      } else {
        for (const change of [{ access: 'MEMBERS' }, { audienceGroups: '[1]' }, { publishedAt: new Date(Date.now() + 600000) }]) {
          await model.update({ where: { id: row.id }, data: { ...live, audienceGroups: '', ...change } })
          assert.deepEqual(await lookupSample(general, title), [])
          assert.equal((await resolvePreviewTarget(exact, key)).sample, null)
        }
      }
      await publish(400)
      assert.equal((await resolvePreviewTarget(exact, key)).sample, null)
      if (type !== 'studio') await model.update({ where: { id: row.id }, data: live })
      perms.delete('forum.moderate')
    }
    console.log('Forum archives passed for games, software and studios including permissions, exact rules and withdrawal')
  } finally {
    perms.delete('forum.moderate')
    for (const [model, id] of created) await model.delete({ where: { id } })
    await db.studio.delete({ where: { id: studio.id } })
  }
}
