const assert = require('node:assert/strict')
const { NextRequest } = require('next/server')

module.exports = async function forumTopics({
  db, stamp, user, load, perms, surfaceDraft, select, themeApi, lookupSample, resolvePreviewTarget,
  resolveSurfaceTemplate, forumCategory, vip,
}) {
  const scope = 'browse-forum-topic'
  const { getTopic } = load('src/modules/forum/server/forum')
  const { GUEST } = load('src/modules/forum/domain/community')
  const title = stamp + ' public topic'
  const row = await db.forumThread.create({ data: {
    title, categoryId: forumCategory.id, userId: user.id, postCount: 3, views: 7,
    closeAt: new Date(1000), posts: { create: [
      { postNumber: 1, userId: user.id, content: 'Visible body' },
      { postNumber: 2, userId: user.id, content: 'Hidden answer', status: 'HIDDEN' },
      { postNumber: 3, userId: user.id, content: 'Public reply' },
    ] },
  }, include: { posts: { orderBy: { postNumber: 'asc' } } } })
  const id = row.id, key = 'entry:' + id
  try {
    const general = await surfaceDraft(scope), custom = await surfaceDraft(scope)
    const publish = async (status, expected) => {
      const res = await themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates', {
        method: 'PATCH', headers: { Origin: 'https://owned.test', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: custom, status, conditions: [{ mode: 'include', target: key }] }),
      }))
      assert.equal(res.status, expected, await res.clone().text())
    }
    await publish('published', 403)
    perms.add('forum.moderate')
    await select(scope, general)
    await publish('published', 200)
    const expected = [{ key, title, path: '/forum/t/' + id }]
    assert.deepEqual(await lookupSample(general, title.toUpperCase()), expected)
    assert.deepEqual(await lookupSample(general, String(id)), expected)
    assert.equal((await resolvePreviewTarget(custom, key)).sample, String(id))
    assert.equal((await resolveSurfaceTemplate(scope, id)).meta.id, custom)
    assert.equal((await resolveSurfaceTemplate(scope, id + 1)).meta.id, general)
    await publish('draft', 200)
    assert.equal((await resolveSurfaceTemplate(scope, id)).meta.id, general)
    await select(scope, null)

    const [opening, hidden, reply] = row.posts
    await db.forumThread.update({ where: { id }, data: { solvedPostId: hidden.id } })
    await db.forumPost.update({ where: { id: reply.id }, data: { replyToId: hidden.id } })
    const state = () => Promise.all([
      db.forumThread.findUnique({ where: { id }, select: { locked: true, closeAt: true, views: true } }),
      db.forumTopicUser.count({ where: { threadId: id } }),
      db.userProfile.count({ where: { userId: user.id } }),
      db.forumProfile.count({ where: { userId: user.id } }),
    ])
    const before = await state()
    const preview = await getTopic(id, GUEST, { trackRead: false })
    assert.equal(preview.thread.views, 7)
    assert.equal(preview.thread.locked, true)
    assert.deepEqual(preview.posts.map(p => p.number), [1, 3])
    assert.equal(preview.posts[1].replyTo, null)
    assert.equal(preview.solution, null)
    assert.deepEqual(await state(), before)
    const live = await getTopic(id, GUEST)
    assert.equal(live.thread.views, 8)
    assert.deepEqual((await state())[0], { locked: true, views: 8, closeAt: null })

    for (const data of [{ listed: false }, { status: 'HIDDEN' }, { categoryId: vip.id }, {}]) {
      await db.forumThread.update({ where: { id }, data: { listed: true, status: 'VISIBLE', categoryId: forumCategory.id, ...data } })
      if (!Object.keys(data).length) await db.forumPost.update({ where: { id: opening.id }, data: { status: 'HIDDEN' } })
      assert.deepEqual(await lookupSample(general, String(id)), [])
      assert.equal((await resolvePreviewTarget(custom, key)).sample, null)
      await publish('published', 400)
    }
    console.log('Forum topic designs passed: scope, approval, withdrawal, private records, read-only previews and live visits')
  } finally {
    perms.delete('forum.moderate')
    await db.forumThread.deleteMany({ where: { id, title, userId: user.id } })
  }
}
