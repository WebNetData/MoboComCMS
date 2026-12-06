const assert = require('node:assert/strict')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

const db = new PrismaClient()
const id = `owned-section-${Date.now()}`
const packageKey = `package.${id}.v1`
const childId = id + '-child'
const keys = ['site.config.v1', 'packages.index.v1', packageKey, `package.${id}-unified.v1`, `package.${childId}.v1`]
const captured = new Date().toISOString()
const origin = 'http://site.invalid'
let actor, viewer, editorRole
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/modules/packages/server/code-apply': {},
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  'next-auth/jwt': { getToken: async () => viewer ? { uid: viewer.id, authAt: captured } : null },
  react: { ...require('react'), cache: fn => fn },
})
const packages = load('src/modules/packages/server/http/admin.ts')
const owners = load('src/modules/packages/server/store.ts')
const themes = load('src/modules/packages/server/section-themes.ts')
const site = load('src/modules/site/server/http/admin/site/route.ts')
const history = load('src/modules/content/server/http/history.ts')
const { writeZip } = load('src/modules/packages/domain/zip.ts')
const { uploadRelease } = load('src/modules/repository/server/vendor/release-commands.ts')
const context = { params: Promise.resolve({ id }) }
const manifest = {
  id, kind: 'theme', runtime: 'declarative', name: 'رنگ‌بندی آزمایشی', version: '1.0.0',
  design: {
    sectionTarget: 'journal', radius: 11,
    colors: { background: '#101827', surface: '#1C2639', accent: '#A5C3FD', text: '#F3F7FF', muted: '#BBC8DF', border: '#59677E' },
    lightColors: { background: '#F4F7FE', surface: '#FFFFFF', accent: '#264A81', text: '#15243D', muted: '#445471', border: '#B0BCD1' },
  },
}
const request = (path, method = 'GET', body, headers = {}) => new NextRequest(origin + path, {
  method,
  headers: { origin, host: 'site.invalid', ...(body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}), ...headers },
  ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
})
const upload = (value, { extra = [], prefix = '', headers = {} } = {}) => {
  const zip = writeZip(new Map([[prefix + 'manifest.json', Buffer.from(JSON.stringify(value))], ...extra]))
  const form = new FormData()
  form.append('file', new Blob([zip], { type: 'application/zip' }), 'palette.zip')
  return packages.uploadRoute(request('/api/admin/packages', 'POST', form, headers))
}
const action = (method, body) => request(`/api/admin/packages/${id}`, method, body)
const readSite = async () => (await site.GET(request('/api/admin/site'))).json()
const saveSite = (value, revision) => site.PUT(request('/api/admin/site', 'PUT', value, revision ? { 'if-match': revision } : {}))
const restore = version => history.POST_history(request('/api/admin/history', 'POST', { type: 'settings-site', id: 1, version }))
const stored = () => db.setting.findUnique({ where: { key: packageKey } })
async function status(response, code) {
  assert.equal(response.status, code, await response.clone().text())
  return response
}

async function main() {
  const before = await db.setting.findMany({ where: { key: { in: keys } } })
  assert.ok(!before.some(row => row.key === packageKey), 'fixture package ID is unused')
  let product
  try {
    actor = await db.user.create({ data: { email: `${id}@example.invalid`, passwordHash: 'unused', role: 'ADMIN' } })
    editorRole = await db.role.create({ data: { name: id, permissions: JSON.stringify(['cms.posts']) } })
    viewer = await db.user.create({ data: { email: `${id}-staff@example.invalid`, passwordHash: 'unused', role: 'ADMIN', roleId: editorRole.id } })
    const unprivileged = viewer
    await status(await upload(manifest), 403)
    await status(await site.GET(request('/api/admin/site')), 403)
    viewer = actor
    await status(await upload({ ...manifest, requiresCore: '>=999.0.0' }), 400)
    await status(await upload(manifest, { extra: [['.hidden.txt', Buffer.from('unused')]] }), 400)
    await status(await upload(manifest, { prefix: 'wrapped/', extra: [['outside.css', Buffer.from('p {}')]] }), 400)
    assert.equal(await stored(), null)
    product = await db.repoProduct.create({ data: { slug: id, name: manifest.name, kind: 'THEME', active: true } })
    const repositoryZip = writeZip(new Map([['manifest.json', Buffer.from(JSON.stringify(manifest))]]))
    await assert.rejects(uploadRelease(product.id, repositoryZip, ''), error => error.status === 409)
    assert.equal(await db.repoRelease.count({ where: { productId: product.id } }), 0, 'local-only palette cannot reserve a repository release')

    const original = await readSite()
    const globalDefinition = { id, name: manifest.name, description: '', version: manifest.version, ...manifest.design }
    delete globalDefinition.sectionTarget
    await status(await saveSite({ ...original.config, themes: [...original.config.themes, globalDefinition] }, original.revision), 200)
    await status(await upload(manifest), 400)
    const withGlobal = await readSite()
    await status(await saveSite(original.config, withGlobal.revision), 200)

    const installed = await status(await upload(manifest, { prefix: 'wrapped/', extra: [['wrapped/README.md', Buffer.from('synthetic palette')]] }), 200)
    assert.equal((await installed.json()).upgraded, false)
    assert.equal(JSON.parse((await stored()).value).sectionThemeSource, 'local-zip')
    const opened = await readSite()
    assert.deepEqual(opened.config, original.config, 'installation changes no presentation')
    assert.deepEqual(opened.sectionThemeTargets.journal.at(-1), globalDefinition)
    assert.ok(!Object.entries(opened.sectionThemeTargets).some(([target, choices]) => target !== 'journal' && choices.some(choice => choice.id === id)))
    assert.ok(!opened.sectionThemes.some(choice => choice.id === id), 'legacy Business choices stay intact')
    const childInput = { id: childId, name: 'قالب فرزند تحریریه', target: 'journal', parentId: id, overrides: { lightColors: { accent: '#285767' }, radius: 16 } }
    const createChild = (input) => packages.sectionChildRoute(request(`/api/admin/packages/${id}/section-child`, 'POST', input), context)
    viewer = unprivileged
    await status(await createChild(childInput), 403)
    viewer = actor
    await status(await createChild({ ...childInput, target: 'music' }), 400)
    await status(await createChild({ ...childInput, overrides: { colors: { text: '#101827' } } }), 400)
    const childResponse = await status(await createChild(childInput), 200)
    const { theme: child, target: childTarget } = await childResponse.json()
    assert.equal(childTarget, 'journal')
    assert.equal(child.extends, id)
    assert.equal(child.radius, 16)
    assert.equal(child.lightColors.accent, '#285767')
    assert.deepEqual(child.colors, manifest.design.colors)
    assert.equal((await readSite()).config.sectionThemes?.journal, opened.config.sectionThemes?.journal)
    await status(await createChild({ ...childInput, name: 'شناسه تکراری' }), 409)
    const childOnly = { sectionThemes: { journal: childId } }
    assert.equal(await themes.resolveAvailableSectionTheme({ sectionThemes: { music: childId } }, 'music'), undefined)
    assert.deepEqual(await themes.resolveAvailableSectionTheme(childOnly, 'journal'), child)
    const childPackage = await owners.loadPackage(childId)
    assert.deepEqual(childPackage.manifest.design, { sectionTarget: 'journal', sectionParent: id, overrides: childInput.overrides })
    const nested = { ...childPackage.manifest, id: childId + '-nested', design: { ...childPackage.manifest.design, sectionParent: childId } }
    await status(await upload(nested), 400)
    const moved = { ...childPackage.manifest, design: { ...childPackage.manifest.design, sectionParent: 'journal-amber' } }
    await status(await upload(moved), 400)
    const childAssignment = { ...opened.config, sectionThemes: { ...opened.config.sectionThemes, journal: childId } }
    await status(await saveSite(childAssignment, (await readSite()).revision), 200)
    await status(await packages.deleteRoute(action('DELETE'), context), 200)
    assert.equal(await themes.resolveAvailableSectionTheme(childOnly, 'journal'), undefined)
    assert.equal((await readSite()).config.sectionThemes.journal, childId)
    await status(await upload({ ...manifest, design: { ...manifest.design, colors: { ...manifest.design.colors, accent: '#F9CF90' } } }), 200)
    const recovered = await themes.resolveAvailableSectionTheme(childOnly, 'journal')
    assert.equal(recovered.colors.accent, '#F9CF90')
    assert.equal(recovered.lightColors.accent, '#285767')
    await status(await upload(manifest), 200)
    const childSettings = await readSite()
    await status(await saveSite({ ...childSettings.config, sectionThemes: opened.config.sectionThemes ?? {} }, childSettings.revision), 200)
    opened.revision = (await readSite()).revision
    console.log('Section child: same-target permission, valid overrides, private install, inherited parent update, retained withdrawal and recovery passed.')
    await status(await packages.patchRoute(action('PATCH', { activate: true }), context), 400)
    await status(await packages.patchRoute(action('PATCH', { enabled: true }), context), 400)
    await status(await saveSite({ ...opened.config, themeId: id, themes: [...opened.config.themes, globalDefinition] }, opened.revision), 400)
    const extended = { ...globalDefinition, id: id + '-unified', extends: id }
    await status(await saveSite({ ...opened.config, themes: [...opened.config.themes, extended] }, opened.revision), 400)
    await status(await upload({ ...manifest, id: extended.id, design: { ...extended, sectionTarget: undefined } }), 400)
    await status(await saveSite({ ...opened.config, sectionThemes: { ...opened.config.sectionThemes, music: id } }, opened.revision), 400)

    const assignment = { ...opened.config, sectionThemes: { ...opened.config.sectionThemes, journal: id } }
    const clearAssignment = { ...opened.config, sectionThemes: { ...opened.config.sectionThemes } }
    await status(await saveSite(assignment), 428)
    await status(await saveSite(assignment, opened.revision), 200)
    const revision = await db.contentRevision.findFirstOrThrow({
      where: { entityType: 'settings-site', actorId: actor.id }, orderBy: { version: 'desc' },
    })
    assert.equal((await themes.resolveAvailableSectionTheme(assignment, 'journal')).colors.accent, manifest.design.colors.accent)
    assert.equal((await owners.listPackages()).find(pkg => pkg.id === id).active, true)
    await status(await packages.deleteRoute(action('DELETE'), context), 400)
    const changedTarget = { ...manifest, version: '1.1.0', design: { ...manifest.design, sectionTarget: 'music' } }
    const draftPath = `/api/admin/packages/${id}/manifest-preview`
    const openedFile = await (await status(await packages.getRoute(request(`/api/admin/packages/${id}?file=manifest.json`), context), 200)).json()
    const expected = openedFile.file.token
    const draft = { ...manifest, name: 'پیش‌نویس پالت', design: { ...manifest.design, radius: 18 } }
    const bytes = JSON.stringify(draft)
    const preview = (content, headers, token = expected) => packages.previewManifestRoute(request(draftPath, 'POST', { content, expected: token }, headers), context)
    const beforePreview = await db.setting.findMany({ where: { key: { in: keys } }, orderBy: { key: 'asc' } })
    const audits = await db.auditLog.count({ where: { actorUserId: actor.id } })
    viewer = unprivileged
    await status(await preview(bytes), 403)
    viewer = actor
    await status(await preview('{'), 400)
    await status(await preview(JSON.stringify(changedTarget)), 400)
    await status(await preview(bytes, { 'content-length': '3000000' }), 413)
    await status(await preview(bytes, undefined, '0'.repeat(64)), 409)
    const checked = await (await status(await preview(bytes), 200)).json()
    assert.deepEqual(checked.palette, { ...globalDefinition, name: draft.name, radius: 18 })
    assert.deepEqual(await db.setting.findMany({ where: { key: { in: keys } }, orderBy: { key: 'asc' } }), beforePreview)
    assert.equal(await db.auditLog.count({ where: { actorUserId: actor.id } }), audits)
    assert.equal((await themes.resolveAvailableSectionTheme(assignment, 'journal')).radius, 11)
    console.log('Manifest preview validates the draft against the current installation without a package, audit or active-theme write.')
    await status(await upload(changedTarget), 400)
    const edit = (value) => packages.putFileRoute(action('PUT', { path: 'manifest.json', content: JSON.stringify(value) }), context)
    await status(await edit(changedTarget), 400)
    await status(await edit({ ...manifest, design: { ...manifest.design, radius: 18 } }), 200)
    assert.equal((await themes.resolveAvailableSectionTheme(assignment, 'journal')).radius, 18)
    await status(await packages.restoreRoute(action('POST', { index: 0 }), context), 200)
    assert.equal((await themes.resolveAvailableSectionTheme(assignment, 'journal')).radius, 11)
    const upgraded = await status(await upload({ ...manifest, version: '1.1.0', design: { ...manifest.design, radius: 20 } }), 200)
    assert.equal((await upgraded.json()).upgraded, true)
    assert.equal((await themes.resolveAvailableSectionTheme(assignment, 'journal')).radius, 20)
    assert.equal((await readSite()).config.sectionThemes.journal, id)
    await status(await packages.restoreRoute(action('POST', { index: 0 }), context), 200)
    assert.equal((await themes.resolveAvailableSectionTheme(assignment, 'journal')).radius, 11)
    assert.equal((await owners.listPackages()).find(pkg => pkg.id === id).manifest.version, '1.0.0')

    // Unknown/corrupt admission falls back and can still be cleared by Studio.
    const validRow = await stored()
    const invalid = JSON.parse(validRow.value)
    delete invalid.sectionThemeSource
    await db.setting.update({ where: { key: packageKey }, data: { value: JSON.stringify(invalid) } })
    assert.equal(await themes.resolveAvailableSectionTheme(assignment, 'journal'), undefined)
    const unavailable = await readSite()
    assert.ok(!unavailable.sectionThemeTargets.journal.some(choice => choice.id === id))
    await status(await saveSite(clearAssignment, unavailable.revision), 200)
    await status(await restore(revision.version), 422)
    await db.setting.update({ where: { key: packageKey }, data: { value: validRow.value } })
    await status(await restore(revision.version), 200)
    const restored = await readSite()
    assert.equal(restored.config.sectionThemes.journal, id)
    await status(await saveSite(clearAssignment, restored.revision), 200)

    // Serializable package withdrawal and Studio assignment cannot both commit.
    const cleared = await readSite()
    const [set, uninstall] = await Promise.all([saveSite(assignment, cleared.revision), packages.deleteRoute(action('DELETE'), context)])
    assert.deepEqual([set.status, uninstall.status].sort(), [200, 400])
    if (set.ok) {
      await status(await saveSite(clearAssignment, (await readSite()).revision), 200)
      await status(await packages.deleteRoute(action('DELETE'), context), 200)
    }
    const retained = JSON.parse((await stored()).value)
    assert.ok(retained.uninstalledAt && retained.files['manifest.json'] && retained.revisions.length > 1)
    await status(await restore(revision.version), 422)
    await status(await saveSite({ ...opened.config, themes: [...opened.config.themes, globalDefinition] }), 400)
    const reinstalled = await status(await upload(manifest), 200)
    assert.equal((await reinstalled.json()).package.active, false)
    assert.deepEqual((await readSite()).config, clearAssignment)
    console.log('Section ZIP: guarded upload, scope and provenance, legacy facade, editor/upgrade, concurrent assignment/uninstall, history and retention passed.')
  } finally {
    for (const key of keys) {
      const old = before.find(row => row.key === key)
      if (old) await db.setting.upsert({ where: { key }, create: { key, value: old.value }, update: { value: old.value } })
      else await db.setting.deleteMany({ where: { key } })
    }
    if (actor) {
      await db.contentRevision.deleteMany({ where: { actorId: actor.id } })
      await db.auditLog.deleteMany({ where: { actorUserId: actor.id } })
    }
    await db.user.deleteMany({ where: { email: { in: [`${id}@example.invalid`, `${id}-staff@example.invalid`] } } })
    if (editorRole) await db.role.delete({ where: { id: editorRole.id } })
    if (product) await db.repoProduct.delete({ where: { id: product.id } })
    await db.$disconnect()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
