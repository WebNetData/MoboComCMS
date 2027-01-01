const assert = require('node:assert/strict')
const { NextRequest } = require('next/server')

module.exports = async function softwareReleaseLayouts({
  db, stamp, load, perms, surfaceDraft, select, themeApi, lookupSample, resolvePreviewTarget, resolveSurfaceTemplate,
}) {
  const scope = 'browse-software-release'
  const { publicSoftwareReleasePreview, getSoftwareRelease } = load('src/modules/media/server/queries')
  const app = await db.softwareTitle.create({ data: {
    title: 'Release ' + stamp, slug: stamp, status: 'PUBLISHED', publishedAt: new Date(1000),
  } })
  const permission = 'software.manage'
  const allowed = perms.has(permission)
  const media = []
  try {
    const release = (version, extra = {}) => db.softwareRelease.create({ data: {
      softwareId: app.id, version, status: 'PUBLISHED', releasedAt: new Date(2000), ...extra,
    } })
    const future = new Date(Date.now() + 86_400_000)
    const first = await release('1.0'), second = await release('1.1')
    const draft = await release('1.2', { status: 'DRAFT' }), later = await release('2.0', { releasedAt: future })
    const asset = await db.mediaLink.create({ data: {
      ownerType: 'softwarerelease', ownerId: first.id, label: stamp, url: 'https://example.invalid/' + stamp, access: 'MEMBERS',
    } })
    media.push(asset.id)
    const general = await surfaceDraft(scope), specific = await surfaceDraft(scope)
    const key = row => 'entry:' + row.id
    const change = async (row, status, expected) => {
      const res = await themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates', {
        method: 'PATCH', headers: { Origin: 'https://owned.test', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: specific, status, conditions: [{ mode: 'include', target: key(row) }] }),
      }))
      assert.equal(res.status, expected, await res.clone().text())
    }
    perms.delete(permission)
    await select(scope, general, 403)
    await change(first, 'published', 403)
    perms.add(permission)
    await select(scope, general)
    await change(first, 'published', 200)
    const options = await lookupSample(general, stamp.toUpperCase())
    assert.deepEqual(options, [second, first].map(row => ({
      key: key(row), title: app.title + ' · ' + row.version, path: '/software/' + stamp + '/releases/' + row.id,
    })))
    assert.equal((await resolvePreviewTarget(specific, key(first))).sample, String(first.id))
    assert.equal((await resolvePreviewTarget(specific, key(second))).sample, null)
    assert.equal((await resolveSurfaceTemplate(scope, first.id)).meta.id, specific)
    assert.equal((await resolveSurfaceTemplate(scope, second.id)).meta.id, general)
    assert.equal(await resolveSurfaceTemplate('browse-software-releases', first.id), null)
    const preview = await publicSoftwareReleasePreview(first.id)
    assert.equal(preview.software.slug, stamp)
    assert(!Object.hasOwn(preview, 'links'))
    const live = await getSoftwareRelease(stamp, first.id)
    assert.equal(live.links[0].id, asset.id)
    assert.equal(live.links[0].access, 'MEMBERS')
    assert(!JSON.stringify(live).includes(asset.url))
    assert.equal(await getSoftwareRelease(stamp + '-other', first.id), null)
    await change(first, 'draft', 200)
    assert.equal((await resolveSurfaceTemplate(scope, first.id)).meta.id, general)
    await select(scope, null)
    for (const row of [draft, later]) {
      assert.equal(await publicSoftwareReleasePreview(row.id), null)
      await change(row, 'published', 400)
    }
    for (const hidden of [{ status: 'DRAFT' }, { access: 'MEMBERS' }, { audienceGroups: '999' }, { publishedAt: future }]) {
      await db.softwareTitle.update({ where: { id: app.id }, data: {
        status: 'PUBLISHED', access: 'PUBLIC', audienceGroups: '', publishedAt: app.publishedAt, ...hidden,
      } })
      assert.deepEqual(await lookupSample(general, stamp), [])
      assert.equal((await resolvePreviewTarget(specific, key(first))).sample, null)
      assert.equal(await publicSoftwareReleasePreview(first.id), null)
      await change(first, 'published', 400)
    }
    assert.equal((await db.mediaLink.findUnique({ where: { id: asset.id } })).clicks, 0)
    console.log('Software release design checks passed for draft, future, restricted, exact, default, withdrawal and file isolation')
  } finally {
    if (allowed) perms.add(permission)
    else perms.delete(permission)
    await db.mediaLink.deleteMany({ where: { id: { in: media }, label: stamp } })
    await db.softwareTitle.deleteMany({ where: { id: app.id, slug: stamp } })
  }
}
