const assert = require('node:assert/strict')
const { NextRequest } = require('next/server')

module.exports = async function businessDesigns({
  db, stamp, actor, perms, surfaceDraft, select, themeApi, lookupSample, resolvePreviewTarget, resolveSurfaceTemplate,
}) {
  const surface = 'business-profile', activity = 'business-activity'
  const general = await surfaceDraft(surface), exact = await surfaceDraft(surface), personal = await surfaceDraft(activity)
  const moduleKey = 'extension.businesses.state.v1'
  const enable = async enabled => {
    const value = JSON.stringify({ enabled, settings: {} })
    await db.setting.upsert({ where: { key: moduleKey }, create: { key: moduleKey, value }, update: { value } })
  }
  const patch = async (id, target, expected, status = 'published') => {
    const response = await themeApi.PATCH(new NextRequest('https://owned.test/api/admin/theme-templates', {
      method: 'PATCH', headers: { Origin: 'https://owned.test', 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status, ...(target && { conditions: [{ mode: 'include', target }] }) }),
    }))
    assert.equal(response.status, expected, await response.clone().text())
  }
  const ids = []
  let seller
  try {
    const domain = stamp + '.example.invalid'
    const company = await db.businessProfile.create({ data: {
      name: stamp, slug: stamp, status: 'PUBLISHED', domain, website: 'https://' + domain,
    } })
    ids.push(company.id)
    const key = 'entry:' + company.id
    perms.add('businesses.manage')
    await enable(false)
    await select(surface, general, 409)
    await patch(personal, 'all', 409)
    assert.deepEqual(await lookupSample(general, domain), [])
    await enable(true)
    perms.delete('businesses.manage')
    await patch(exact, key, 403)
    perms.add('businesses.manage')
    await patch(personal, key, 400)
    await select(activity, personal)
    assert.equal((await resolvePreviewTarget(personal, key)).sample, null)
    await select(surface, general)
    await patch(exact, key, 200)
    assert.deepEqual(await lookupSample(general, domain), [{ key, title: stamp, path: '/businesses/' + stamp }])
    assert.equal((await resolvePreviewTarget(exact, key)).businessId, company.id)
    // A legacy slug cannot stand in for the independent, private activity route.
    if (!await db.businessProfile.findUnique({ where: { slug: 'activity' } })) {
      const reserved = await db.businessProfile.create({ data: {
        name: stamp + '-reserved', slug: 'activity', status: 'PUBLISHED',
        domain: 'reserved.' + domain, website: 'https://reserved.' + domain,
      } })
      ids.push(reserved.id)
      assert.deepEqual(await lookupSample(general, reserved.name), [])
      assert.equal((await resolvePreviewTarget(general, 'entry:' + reserved.id)).sample, null)
    }
    assert.equal((await resolveSurfaceTemplate(surface, company.id)).meta.id, exact)
    assert.equal((await resolveSurfaceTemplate(activity, 0)).meta.id, personal)
    seller = await db.seller.create({ data: { userId: actor.id, shopName: stamp, slug: stamp, status: 'ACTIVE' } })
    const shop = await db.businessProfile.create({ data: {
      kind: 'SELLER', name: stamp + '-seller', slug: stamp + '-seller', status: 'PUBLISHED', sellerId: seller.id,
    } })
    ids.push(shop.id)
    const shopKey = 'entry:' + shop.id
    assert.equal((await resolveSurfaceTemplate(surface, shop.id)).meta.id, general)
    assert.equal((await resolvePreviewTarget(general, shopKey)).sample, shop.slug)
    await db.seller.update({ where: { id: seller.id }, data: { status: 'SUSPENDED' } })
    assert.equal((await resolvePreviewTarget(general, shopKey)).sample, null)
    await db.businessProfile.update({ where: { id: company.id }, data: { status: 'DRAFT' } })
    assert.equal((await resolvePreviewTarget(exact, key)).sample, null)
    await patch(exact, key, 400)
    await enable(false)
    await patch(exact, null, 200, 'draft')
    await select(surface, null)
    await select(activity, null)
    await enable(true)
    console.log('Business designs passed for default, exact, seller status, private activity, disabled module and withdrawal')
  } finally {
    perms.delete('businesses.manage')
    await db.businessProfile.deleteMany({ where: { id: { in: ids } } })
    if (seller) await db.seller.delete({ where: { id: seller.id } })
  }
}
