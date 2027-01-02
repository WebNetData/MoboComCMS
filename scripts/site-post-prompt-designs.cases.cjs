const assert = require('node:assert/strict')
const { NextRequest } = require('next/server')

module.exports = async function postAndPromptDesigns({
  db, stamp, load, perms, surfaceDraft, select, themeApi, lookupSample, resolvePreviewTarget, resolveSurfaceTemplate,
}) {
  const community = load('src/modules/community/server/community.ts')
  const prompts = load('src/modules/prompts/server/queries.ts')
  const users = []
  let prompt
  async function member(suffix) {
    const row = await db.user.create({ data: { name: stamp + suffix, email: stamp + suffix + '@invalid.test', passwordHash: 'unused' } })
    users.push(row.id)
    return row.id
  }
  async function check(surface, permission, id, title, path, query, withdraw) {
    const general = await surfaceDraft(surface), exact = await surfaceDraft(surface)
    const key = 'entry:' + id
    const publish = async expected => {
      const response = await themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates', {
        method: 'PATCH', headers: { Origin: 'https://owned.test', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: exact, status: 'published', conditions: [{ mode: 'include', target: key }] }),
      }))
      assert.equal(response.status, expected, await response.clone().text())
    }
    await publish(403)
    perms.add(permission)
    await select(surface, general)
    await publish(200)
    assert.deepEqual(await lookupSample(general, query), [{ key, title, path }])
    assert.equal((await resolvePreviewTarget(exact, key)).entryId, id)
    assert.equal((await resolveSurfaceTemplate(surface, id)).meta.id, exact)
    assert.equal((await resolveSurfaceTemplate(surface, id + 1)).meta.id, general)
    await select(surface, null)
    await withdraw(async () => {
      assert.deepEqual(await lookupSample(general, query), [])
      assert.equal((await resolvePreviewTarget(exact, key)).sample, null)
      await publish(400)
    })
    perms.delete(permission)
  }
  try {
    const owner = await member('writer'), other = await member('other')
    const post = await db.communityPost.create({ data: { authorId: owner, content: stamp } })
    const id = post.id
    assert.equal(await community.publicPostPreview(id), null)
    await db.userProfile.create({ data: { userId: owner, username: 'writer' + Date.now() } })
    await db.communityComment.createMany({ data: [
      { authorId: owner, postId: id, content: 'visible-comment' },
      { authorId: owner, postId: id, content: 'removed-comment', status: 'HIDDEN' },
      { authorId: other, postId: id, content: 'missing-profile' },
    ] })
    const example = await community.publicPostPreview(id)
    assert.equal(example.all.length, 1)
    assert.match(example.all[0].html, /visible-comment/)
    assert.equal(await db.userProfile.count({ where: { userId: other } }), 0)
    assert.equal((await community.publicPostSamples({ query: '#' + id, ids: [id], limit: 1 }))[0].id, id)
    await check('community-post', 'community.moderate', id, '#' + id + ' · ' + stamp, '/feed/p/' + id, stamp, async unavailable => {
      for (const data of [{ visibility: 'FOLLOWERS' }, { visibility: 'PUBLIC', status: 'HIDDEN' }]) {
        await db.communityPost.update({ where: { id }, data })
        await unavailable()
        assert.equal(await community.publicPostPreview(id), null)
      }
      await db.communityPost.update({ where: { id }, data: { status: 'VISIBLE' } })
      for (const privacy of ['{"profile":"PRIVATE"}', 'invalid']) {
        await db.userProfile.update({ where: { userId: owner }, data: { privacy } })
        await unavailable()
      }
      await db.userProfile.update({ where: { userId: owner }, data: { privacy: '{}' } })
      await db.user.update({ where: { id: owner }, data: { status: 'BANNED' } })
      await unavailable()
    })
    const publishedAt = new Date(Date.now() - 60000)
    prompt = await db.promptTemplate.create({ data: { title: stamp, slug: stamp, content: 'Test fixture prompt for {{idea}}', status: 'PUBLISHED', publishedAt } })
    perms.add('prompts.author')
    await check('prompt-template', 'prompts.manage', prompt.id, stamp, '/prompts/templates/' + stamp, stamp, async unavailable => {
      for (const data of [{ audienceGroups: '[1]' }, { audienceGroups: '', publishedAt: new Date(Date.now() + 600000) }, { publishedAt, status: 'DRAFT' }]) {
        await db.promptTemplate.update({ where: { id: prompt.id }, data })
        await unavailable()
        assert.equal(await prompts.publicPromptPreview(prompt.slug, prompt.id), null)
      }
    })
    console.log('Public post and prompt designs passed for permissions, read-only preview, exclusions and loss of eligibility')
  } finally {
    for (const key of ['prompts.manage', 'prompts.author', 'community.moderate']) perms.delete(key)
    if (prompt) await db.promptTemplate.delete({ where: { id: prompt.id } })
    await db.user.deleteMany({ where: { id: { in: users } } })
  }
}
