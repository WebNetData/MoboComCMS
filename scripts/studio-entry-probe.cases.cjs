const assert = require('node:assert/strict')

module.exports = async ({ db, stamp, entity, type, lookup, templates, builder, sample, alternate, main, itemDesigns, forItem }) => {
  const selected = String(sample.id)
  const params = { entryProbe: type, selected }
  await lookup({ entryProbe: type }, 400)
  for (const invalid of ['0', '1.5', '1000000000']) {
    await lookup({ ...params, selected: invalid }, 400)
  }

  const post = entity === 'post'
  const categories = db[entity + 'Category']
  const owned = []
  const createCategory = async (name, parentId) => {
    const slug = stamp + '-probe-' + entity + '-' + name
    const row = await categories.create({ data: { slug, name: slug, parentId } })
    owned.push(row.id)
    return row.id
  }
  const original = await templates.getThemeTemplate(main)
  const manualKey = entity + '.template.' + selected
  const directId = entity + '-' + selected
  const directKey = builder.builderKey(directId)
  const directHistory = { entityType: builder.builderHistoryType(directId), entityId: 1 }
  assert.equal(await db.setting.findUnique({ where: { key: manualKey } }), null)
  assert.equal(await db.setting.findUnique({ where: { key: directKey } }), null)
  assert.equal(await db.contentRevision.count({ where: directHistory }), 0)

  const check = async expected => {
    const { options } = await lookup(params)
    assert.equal(options.length, 1)
    const row = options[0]
    assert.deepEqual(Object.keys(row).sort(), ['ctx', 'footer', 'header', 'layout'])
    assert.deepEqual(row.layout, expected)
    const current = await itemDesigns('frame-' + type, 'entry:' + selected)
    assert.equal(current.source, expected.source)
    assert.equal(current.active?.id, expected.id)
    assert.equal(!!current.copyRevision, current.active?.status === 'published')
    assert.ok(current.specific.some(t => t.id === forItem.id && t.status === 'draft'))
    assert.ok(!current.specific.some(t => t.id === current.active?.id || t.id === main))
    assert.equal(row.ctx.route, entity)
    assert.equal(row.ctx[entity + 'Id'], sample.id)
    const ids = row.ctx[entity + 'CategoryIds']
    assert.equal(ids.length, owned.length)
    assert.deepEqual(new Set(ids), new Set(owned))
    if (!post) assert.equal(row.ctx.productKind, sample.kind)
    if (expected.source === 'direct') {
      assert.deepEqual(row.header, { source: 'hidden' })
      assert.deepEqual(row.footer, { source: 'hidden' })
    }
  }

  try {
    const parent = await createCategory('parent')
    const child = await createCategory('child', parent)
    const primary = post ? await createCategory('primary') : child
    await db[entity].update({ where: { id: sample.id }, data: { categoryId: primary } })
    if (post) {
      await db.postCategoryAssignment.create({ data: { postId: sample.id, categoryId: child } })
    }
    await check({ source: 'default' })

    const categoryRule = { mode: 'include', target: entity + '-category:' + parent }
    await templates.updateThemeTemplate(main, { status: 'published', conditions: [categoryRule] })
    await check({ source: 'rule', id: main })
    await templates.updateThemeTemplate(alternate, { status: 'published' })
    await check({ source: 'rule', id: alternate })
    const exact = { mode: 'include', target: entity + '-id:' + selected }
    await templates.updateThemeTemplate(alternate, { conditions: [exact, { ...categoryRule, mode: 'exclude' }] })
    await check({ source: 'rule', id: main })
    await templates.updateThemeTemplate(alternate, { conditions: [exact] })
    await templates.updateThemeTemplate(main, { status: 'draft' })
    await builder.setEntityTemplateId(entity, sample.id, main)
    await check({ source: 'manual', id: main })
    const doc = await builder.getBuilderDoc(main)
    assert(doc?.sections.length)
    doc.layout = { header: 'none', footer: 'none', ...(post && { designVersion: 1 }) }
    await builder.saveBuilderDoc(directId, doc)
    await check({ source: 'direct' })
  } finally {
    await templates.updateThemeTemplate(alternate, { status: 'draft' })
    await templates.updateThemeTemplate(main, { status: original.status, conditions: original.conditions })
    await db.setting.deleteMany({ where: { key: manualKey, value: main } })
    await db.setting.deleteMany({ where: { key: directKey } })
    await db.contentRevision.deleteMany({ where: directHistory })
    if (post) {
      await db.postCategoryAssignment.deleteMany({ where: { postId: sample.id, categoryId: { in: owned } } })
    }
    await db[entity].update({ where: { id: sample.id }, data: { categoryId: sample.categoryId } })
    await categories.deleteMany({ where: { id: { in: owned } } })
  }
}
