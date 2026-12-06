const assert = require('node:assert/strict')
const { generateKeyPairSync, sign } = require('node:crypto')
const { unlink } = require('node:fs/promises')
const { join } = require('node:path')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

const db = new PrismaClient()
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
})
const vendor = load('src/modules/repository/server/vendor.ts')
const http = load('src/modules/repository/server/http/public.ts')
const client = load('src/modules/repository/server/client.ts')
const packages = load('src/modules/packages/server/store.ts')
const themes = load('src/modules/packages/server/section-themes.ts')
const { collectManagement } = load('src/modules/ai/server/management.ts')
const { defaultSite } = load('src/modules/site/config/defaults.ts')
const { issueLicense } = load('src/modules/repository/server/vendor/issue-license.ts')
const { writeZip } = load('src/modules/packages/domain/zip.ts')
const { canonicalJson, buildCertificate } = load('src/modules/repository/domain/repository.ts')
const { SECTION_PALETTE_HEADER, SECTION_PALETTE_FORMAT, sectionReleaseClaim } = load('src/modules/repository/domain/section-release.ts')
const { verifyPayload } = load('src/modules/repository/server/crypto.ts')
const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString()

const root = 'https://repository-fixture.example.invalid'
const site = 'section-fixture.example.invalid'
const stem = `owned-commercial-${Date.now()}`
const freeSlug = stem + '-free'
const paidSlug = stem + '-paid'
const legacySlug = stem + '-legacy'
const childSlug = stem + '-child'
const keys = [
  'repository.licenses.v1', 'repository.client.v1', 'repository.vendor.v1', 'repository.installed.v1',
  'extension.repository.state.v1', 'packages.index.v1', 'site.config.v1', 'siteUrl',
  ...[freeSlug, paidSlug, legacySlug, childSlug].map(id => `package.${id}.v1`),
]
const support = { [SECTION_PALETTE_HEADER]: SECTION_PALETTE_FORMAT }
const manifest = {
  name: 'پالت انتشار آزمایشی', kind: 'theme', runtime: 'declarative', version: '1.0.0', requiresCore: '^1.0.0',
  design: {
    sectionTarget: 'music', distribution: 'repository', radius: 11,
    colors: { background: '#101827', surface: '#1C2639', accent: '#A5C3FD', text: '#F3F7FF', muted: '#BBC8DF', border: '#59677E' },
    lightColors: { background: '#F4F7FE', surface: '#FFFFFF', accent: '#264A81', text: '#15243D', muted: '#445471', border: '#B0BCD1' },
  },
}
const archive = (slug, extras = {}) => writeZip(new Map([['manifest.json', Buffer.from(JSON.stringify({ id: slug, ...manifest, ...extras }))]]))
const req = (path, init = {}) => new NextRequest(root + path, init)
const setting = (key, value) => db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
const parseSetting = async key => JSON.parse((await db.setting.findUniqueOrThrow({ where: { key } })).value)
const lookup = (slug) => themes.resolveAvailableSectionTheme({ sectionThemes: { music: slug } }, 'music')
const themeHealth = actor => collectManagement(actor, 'appearance')
const products = []

async function main() {
  const saved = await db.setting.findMany({ where: { key: { in: keys } } })
  const originalFetch = global.fetch
  const oldOverrides = { signing: process.env.REPOSITORY_SIGNING_KEY, private: process.env.REPOSITORY_ALLOW_PRIVATE }
  process.env.REPOSITORY_SIGNING_KEY = Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64')
  process.env.REPOSITORY_ALLOW_PRIVATE = '1'
  try {
    await vendor.saveVendorConfig({ enabled: true, name: 'owned fixture' })
    await setting('extension.repository.state.v1', '{"enabled":true,"settings":{}}')
    await setting('siteUrl', 'https://' + site)
    const make = async (slug, priceMinor) => {
      const row = await db.repoProduct.create({ data: { slug, name: slug, kind: 'THEME', active: true, priceMinor } })
      products.push(row.id)
      return row
    }
    const free = await make(freeSlug, 0n)
    const paid = await make(paidSlug, 100n)
    const legacy = await make(legacySlug, 0n)
    const legacyDesign = { ...manifest.design, sectionTarget: undefined, distribution: undefined }
    const freeZip = archive(freeSlug), paidZip = archive(paidSlug), legacyZip = archive(legacySlug, { design: legacyDesign })
    const release = await vendor.uploadRelease(free.id, freeZip, 'Synthetic palette')
    assert.equal(release.sectionTarget, 'music')
    await vendor.uploadRelease(paid.id, paidZip, '')
    await vendor.uploadRelease(legacy.id, legacyZip, '')
    await assert.rejects(vendor.uploadRelease(free.id, archive(freeSlug, { version: '2.0.0', design: { ...manifest.design, sectionTarget: 'journal' } }), ''), e => e.status === 409)
    await assert.rejects(vendor.uploadRelease(free.id, archive(freeSlug, { version: '2.0.0', design: legacyDesign }), ''), e => e.status === 409)
    await assert.rejects(vendor.uploadRelease(legacy.id, archive(legacySlug, { version: '2.0.0' }), ''), e => e.status === 409)
    const checkCatalog = (headers) => http.GET_catalog(req('/api/repo/v1/catalog', { headers }))
    const old = await checkCatalog()
    assert.ok(old.headers.get('vary').includes(SECTION_PALETTE_HEADER))
    const oldProducts = (await old.json()).products
    assert.equal(oldProducts.find(item => item.slug === freeSlug).latest, null)
    assert.equal(oldProducts.find(item => item.slug === legacySlug).latest.version, '1.0.0')
    assert.equal((await http.GET_download(req('/api/repo/v1/download/example/1.0.0'), freeSlug, '1.0.0')).status, 404)
    assert.equal((await http.GET_download(req('/api/repo/v1/download/example/1.0.0'), legacySlug, '1.0.0')).status, 200)
    assert.equal((await (await http.GET_product(req('/api/repo/v1/products/example'), freeSlug)).json()).releases.length, 0)
    const product = (await (await checkCatalog(support)).json()).products.find(item => item.slug === freeSlug)
    const { version, sha256, size, requiresCore, sectionPalette: policy } = product.latest
    assert.deepEqual({ target: policy.target, entitlement: policy.entitlement }, { target: 'music', entitlement: 'free' })
    assert.ok(verifyPayload(sectionReleaseClaim({ slug: freeSlug, version, sha256, size, requiresCore, ...policy }), policy.signature, publicPem))
    assert.deepEqual(Buffer.from(await (await http.GET_download(req('/api/repo/v1/download/example/1.0.0', { headers: support }), freeSlug, '1.0.0')).arrayBuffer()), freeZip)

    let updateCatalog, downloads = 0, transportOnline = true
    global.fetch = async (input, init) => {
      assert.equal(new URL(input).origin, root)
      if (!transportOnline) throw Error('owned temporary outage')
      const parts = new URL(input).pathname.split('/').filter(Boolean)
      const request = new NextRequest(input, init)
      const kind = parts[3], action = parts[4]
      if (kind === 'meta') return http.GET_meta(request)
      if (kind === 'catalog') {
        const response = await http.GET_catalog(request)
        if (!updateCatalog) return response
        const catalog = await response.json()
        updateCatalog(catalog.products.find(item => item.slug === freeSlug))
        return Response.json(catalog)
      }
      if (kind === 'licenses') return http.POST_license(request, action)
      if (kind === 'download') { downloads++; return http.GET_download(request, action, parts[5]) }
      throw Error('unexpected fixture route')
    }
    const metadata = await client.fetchRepositoryMeta(root)
    await client.connectRepository(root, metadata.fingerprint)
    await assert.rejects(packages.installPackage(freeZip, 'synthetic'), /مخزن/)
    for (const edit of [
      item => { item.latest.sectionPalette.target = 'journal' },
      item => { item.latest.requiresCore = '^2.0.0' },
      item => { item.price = '100' },
    ]) {
      updateCatalog = edit
      await assert.rejects(client.installFromRepository(freeSlug, 'synthetic'), error => error.status === 502)
    }
    assert.equal(downloads, 0, 'a mismatched release signature is rejected before pulling bytes')
    updateCatalog = undefined
    await client.installFromRepository(freeSlug, 'synthetic')
    const freeInstalled = await packages.loadPackage(freeSlug)
    assert.equal(freeInstalled.sectionThemeSource.claim.entitlement, 'free')
    assert.equal((await lookup(freeSlug)).radius, 11)
    await assert.rejects(packages.writePackageFile(freeSlug, 'manifest.json', JSON.stringify(manifest), 'synthetic'), /نسخهٔ تازه/)
    await assert.rejects(packages.installPackage(archive(freeSlug, { design: { ...manifest.design, distribution: undefined } }), 'synthetic'), /دامنه/)

    await assert.rejects(client.installFromRepository(paidSlug, 'synthetic'), error => error.status === 402)
    const { license, key } = await issueLicense({ productId: paid.id, userId: null, email: '', source: 'GRANT', paidMinor: 0n, note: 'owned fixture' })
    await client.activateRepositoryLicense(paidSlug, key)
    await client.installFromRepository(paidSlug, 'synthetic')
    const paidInstalled = await packages.loadPackage(paidSlug)
    assert.equal(paidInstalled.sectionThemeSource.licenseId, license.id)
    assert.equal((await lookup(paidSlug)).radius, 11)
    assert.ok((await themes.getSectionThemeCatalog()).music.some(item => item.id === paidSlug))
    const manager = { id: 1, role: 'ADMIN', roleId: 2, email: 'settings-fixture@example.invalid', permissions: ['settings.manage'] }
    await setting('site.config.v1', JSON.stringify({ ...defaultSite, sectionThemes: { music: paidSlug, journal: 'journal-amber' } }))
    const assignedMusic = async () => (await themes.sectionThemeHealth(db)).find(row => row.target === 'music')
    assert.equal((await assignedMusic()).state, 'available')
    const healthy = await themeHealth(manager)
    assert.equal(healthy.sections[0].state, 'clear')
    assert.equal(healthy.sections[0].signals[0].count, 0)
    assert.deepEqual((await themeHealth({ ...manager, permissions: ['cms.posts'] })).sections, [])

    transportOnline = false
    await client.refreshRepositoryLicenses()
    assert.equal((await parseSetting('repository.licenses.v1'))[paidSlug].state, 'unreachable')
    assert.equal((await lookup(paidSlug)).radius, 11, 'temporary outage honors valid local proof')
    const childManifest = { id: childSlug, name: 'قالب فرزند آزمایشی', kind: 'theme', version: '1.0.0', design: { sectionTarget: 'music', sectionParent: paidSlug, overrides: { radius: 15 } } }
    const childArchive = writeZip(new Map([['manifest.json', Buffer.from(JSON.stringify(childManifest))]]))
    await packages.installPackage(childArchive, 'synthetic')
    assert.equal((await lookup(childSlug)).radius, 15)
    assert.equal((await lookup(childSlug)).colors.accent, manifest.design.colors.accent)
    const licenses = await parseSetting('repository.licenses.v1')
    const expired = buildCertificate({ licenseId: license.id, product: paidSlug, site, status: 'ACTIVE', updatesUntil: license.updatesUntil, now: new Date(Date.now() - 15 * 86400000) })
    const signature = sign(null, Buffer.from(canonicalJson(expired)), privateKey).toString('base64url')
    await setting('repository.licenses.v1', JSON.stringify({ ...licenses, [paidSlug]: { ...licenses[paidSlug], certificate: expired, signature } }))
    assert.equal(await lookup(paidSlug), undefined)
    assert.deepEqual(await assignedMusic(), { target: 'music', state: 'fallback', id: paidSlug })
    assert.equal(await lookup(childSlug), undefined, 'child follows expiration of its commercial parent')
    assert.ok((await packages.loadPackage(childSlug)).files['manifest.json'])
    assert.equal((await lookup(freeSlug)).id, freeSlug)
    const expiredAppearance = await themeHealth(manager)
    assert.equal(expiredAppearance.sections[0].state, 'attention')
    assert.equal(expiredAppearance.sections[0].signals[0].count, 1)
    assert.equal(expiredAppearance.sections[0].href, '/admin/studio?tab=themes')
    assert.ok(!JSON.stringify(expiredAppearance).includes(paidSlug))

    transportOnline = true
    await client.refreshRepositoryLicenses()
    assert.equal((await lookup(paidSlug)).id, paidSlug, 'renewed certificate restores eligibility')
    assert.equal((await lookup(childSlug)).radius, 15, 'child recovers after parent renewal')
    assert.equal((await assignedMusic()).state, 'available')
    assert.equal((await themeHealth(manager)).sections[0].signals[0].count, 0)
    await db.repoLicense.update({ where: { id: license.id }, data: { status: 'REVOKED' } })
    assert.deepEqual((await client.refreshRepositoryLicenses()).revoked, [paidSlug])
    assert.equal(await lookup(paidSlug), undefined)
    assert.equal(await lookup(childSlug), undefined, 'child follows revocation of its commercial parent')
    assert.equal((await assignedMusic()).state, 'fallback')
    assert.ok((await packages.loadPackage(paidSlug)).files['manifest.json'])
    await setting('extension.repository.state.v1', '{"enabled":false,"settings":{}}')
    assert.equal(await lookup(freeSlug), undefined)
    await setting('extension.repository.state.v1', '{"enabled":true,"settings":{}}')
    assert.equal((await lookup(freeSlug)).id, freeSlug)
    await client.disconnectRepository()
    assert.equal(await lookup(freeSlug), undefined)
    assert.ok((await packages.loadPackage(freeSlug)).files['manifest.json'])
    console.log('Commercial Section palettes passed: vendor negotiation, metadata signature, local-only rejection, signed acquisition and offline entitlement fallback.')
  } finally {
    global.fetch = originalFetch
    if (oldOverrides.signing === undefined) delete process.env.REPOSITORY_SIGNING_KEY
    else process.env.REPOSITORY_SIGNING_KEY = oldOverrides.signing
    if (oldOverrides.private === undefined) delete process.env.REPOSITORY_ALLOW_PRIVATE
    else process.env.REPOSITORY_ALLOW_PRIVATE = oldOverrides.private
    const files = await db.repoRelease.findMany({ where: { productId: { in: products } }, select: { fileId: true } })
    await db.repoLicense.deleteMany({ where: { productId: { in: products } } })
    await db.repoProduct.deleteMany({ where: { id: { in: products } } })
    for (const { fileId } of files) {
      if (/^[a-f0-9-]{36}\.zip$/.test(fileId)) await unlink(join(vendor.releaseDirectory(), fileId))
    }
    for (const key of keys) {
      const original = saved.find(row => row.key === key)
      if (original) await setting(key, original.value)
      else await db.setting.deleteMany({ where: { key } })
    }
    await db.$disconnect()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
