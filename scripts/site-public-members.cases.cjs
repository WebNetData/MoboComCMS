const assert = require('node:assert/strict')
const { NextRequest } = require('next/server')

module.exports = async function publicMembers({
  db, stamp, perms, surfaceDraft, select, themeApi, lookupSample, resolvePreviewTarget, resolveSurfaceTemplate,
}) {
  const surface = 'member-profile'
  const username = 'member' + Date.now(), title = stamp + '-member'
  const ids = []
  async function createMember(name) {
    const user = await db.user.create({ data: { name, email: name + '@invalid.test', passwordHash: 'unused', status: 'ACTIVE' } })
    ids.push(user.id)
    await db.userProfile.create({ data: { userId: user.id, username } })
    return user.id
  }
  try {
    const userId = await createMember(title)
    const general = await surfaceDraft(surface), exact = await surfaceDraft(surface)
    const key = 'entry:' + userId
    async function publish(expected) {
      const response = await themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates', {
        method: 'PATCH', headers: { Origin: 'https://owned.test', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: exact, status: 'published', conditions: [{ mode: 'include', target: key }] }),
      }))
      assert.equal(response.status, expected, await response.clone().text())
    }
    await publish(403)
    perms.add('community.moderate')
    await select(surface, general)
    await publish(200)
    assert.deepEqual(await lookupSample(general, '@' + username), [{ key, title, path: '/u/' + username }])
    const update = data => db.userProfile.update({ where: { userId }, data })
    await update({ username: username + 'a' })
    const replacement = await createMember(stamp + '-other')
    const target = await resolvePreviewTarget(exact, key)
    assert.equal(target.memberId, userId)
    assert.equal(target.sample, username + 'a')
    assert.equal((await resolveSurfaceTemplate(surface, userId)).meta.id, exact)
    assert.equal((await resolveSurfaceTemplate(surface, replacement)).meta.id, general)
    await select(surface, null)
    for (const privacy of ['{"profile":"PRIVATE"}', '{"profile":"MEMBERS"}', '{"profile":"FOLLOWERS"}', '{"profile":"unknown"}', 'bad', '[]']) {
      await update({ privacy })
      assert.deepEqual(await lookupSample(general, title), [])
      assert.equal((await resolvePreviewTarget(exact, key)).sample, null)
      await publish(400)
    }
    await update({ privacy: '{}' })
    await db.user.update({ where: { id: userId }, data: { status: 'BANNED' } })
    assert.equal((await resolvePreviewTarget(exact, key)).sample, null)
    console.log('Public member samples passed for permissions, privacy, suspended accounts and username reassignment')
  } finally {
    perms.delete('community.moderate')
    await db.userProfile.deleteMany({ where: { userId: { in: ids } } })
    await db.user.deleteMany({ where: { id: { in: ids } } })
  }
}
