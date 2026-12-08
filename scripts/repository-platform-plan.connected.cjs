// Acceptance for the private Core + Magazine subscription pilot (2026-12-08).
// Real PostgreSQL, namespaced fixtures, no provider or wallet call, everything removed at the end.
const fs = require('fs'), path = require('path'), ts = require('typescript-api'), assert = require('node:assert/strict')
const { PrismaClient } = require('@prisma/client'), { NextRequest } = require('next/server')

const prisma = new PrismaClient(), cache = new Map()
let failAudit = false
const stamp = 'owned-platform-' + Date.now(), authAt = Date.now() - 5000
const slug = 'mobocom-core-magazine'
const snapshots = new Map()
const created = { users: [], roles: [], products: [], releases: [], licenses: [] }
let actor, platformProduct, platformExisted = false

function load(relative) {
  const file = path.resolve(relative)
  if (cache.has(file)) return cache.get(file).exports
  const mod = { exports: {} }
  cache.set(file, mod)
  new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText)(name => {
    if (name === '@/platform/database/prisma') return { db: prisma }
    if (name === 'next-auth/jwt') return { getToken: async () => ({ uid: actor.id, authAt }) }
    if (name === '@/platform/config/env') return { authSecret: () => 'owned-platform-jwt' }
    if (name === '@/extensions/generated/catalog') return { extensionCatalog: [require('../src/plugins/repository/manifest.json')], extensionById: new Map([['repository', require('../src/plugins/repository/manifest.json')]]), extensionPermissionIds: ['repository.manage'] }
    if (name === '@/themes/generated/catalog') return { codeThemeCatalog: [] }
    if (name === '@/themes/registry') return { bundledThemes: [], bundledThemeCatalog: [], sectionThemes: [], isSectionThemeId: () => false }
    if (name === 'react') return { cache: fn => fn }
    if (name === '@/modules/catalog/server/storefront') return { isStoreEnabled: async () => false }
    if (name === '@/modules/public-api/server/availability') return { isPublicApiEnabled: async () => false }
    if (name === '@/modules/wallet/server/wallet') return { moveWallet: () => { throw Error('unexpected wallet mutation') }, walletBalance: () => { throw Error('unexpected wallet read') } }
    if (name === '@/modules/providers/server/panel-credentials') return { encryptPanelCredential: x => x, decryptPanelCredential: x => x }
    if (name === '@/modules/packages/server/code-apply') return {}
    if (name === '@/platform/audit/server') {
      const realAudit = load('src/platform/audit/server.ts')
      return { ...realAudit, auditAdminStrict: async (...args) => {
        if (failAudit) throw new Error('owned audit fault')
        return realAudit.auditAdminStrict(...args)
      } }
    }
    if (name === '@/platform/observability/logger') return { logEvent: () => {}, requestIdFrom: () => stamp }
    if (name === '@/platform/cache/kv') return { cached: async (k, t, work) => work(), invalidate: async () => {} }
    if (name === '@/modules/updater/server/service') return { currentVersion: () => require('../package.json').version }
    if (name.startsWith('@/') && name.endsWith('.cjs')) return require(path.resolve('src/' + name.slice(2)))
    if (name.startsWith('@/')) { const p = 'src/' + name.slice(2); return load(fs.existsSync(p + '.ts') ? p + '.ts' : p + '/index.ts') }
    if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name) + '.ts')
    return require(name)
  }, mod, mod.exports)
  return mod.exports
}

const request = () => new NextRequest('http://owned.invalid/api/admin/repository', {
  method: 'POST', headers: { origin: 'http://owned.invalid', 'content-type': 'application/json', 'user-agent': 'owned-platform-check' },
})
const context = () => ({ req: request(), actor })
const setting = (key, value) => prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
const customer = async (label) => {
  const user = await prisma.user.create({ data: { email: `${stamp}-${label}@example.invalid`, passwordHash: 'owned fixture', role: 'USER' } })
  created.users.push(user.id)
  return user
}
const dayOf = (value, months) => {
  const target = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  return Math.min(value.getUTCDate(), lastDay)
}
// Independent UTC calendar arithmetic: same instant-of-day, clamped day, N months later.
const periodEnd = (value, months) => {
  const lastOfTarget = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + months + 1, 0))
  return new Date(Date.UTC(lastOfTarget.getUTCFullYear(), lastOfTarget.getUTCMonth(),
    Math.min(value.getUTCDate(), lastOfTarget.getUTCDate()),
    value.getUTCHours(), value.getUTCMinutes(), value.getUTCSeconds(), value.getUTCMilliseconds()))
}

async function main() {
  try {
    for (const key of ['extension.repository.state.v1', 'security.policy.v1']) snapshots.set(key, await prisma.setting.findUnique({ where: { key } }))
    await setting('extension.repository.state.v1', '{"enabled":true,"settings":{}}')
    await setting('security.policy.v1', '{"requireAdmin2fa":false}')
    platformExisted = !!(await prisma.repoProduct.findUnique({ where: { slug } }))

    const roleRow = await prisma.role.create({ data: { name: stamp, permissions: 'repository.manage' } })
    created.roles.push(roleRow.id)
    actor = await prisma.user.create({ data: { email: `${stamp}-actor@example.invalid`, passwordHash: 'owned fixture', role: 'ADMIN', roleId: roleRow.id } })
    created.users.push(actor.id)
    const monthly = await customer('monthly'), yearly = await customer('yearly'), legacyOwner = await customer('legacy')

    const vendor = load('src/modules/repository/server/vendor.ts')
    const issue = load('src/modules/repository/server/vendor/issue-license.ts')

    // ---- a monthly term is issued for the chosen account on the reserved private SKU
    const monthlyGrant = await vendor.grantPlatformSubscription({ userId: monthly.id, months: 1, note: 'owned monthly pilot' }, context())
    assert.match(monthlyGrant.key, /^MBC-/, 'the operator receives the one-time key')
    created.licenses.push(monthlyGrant.id)
    const monthlyRow = await prisma.repoLicense.findUniqueOrThrow({ where: { id: monthlyGrant.id }, include: { product: true } })
    platformProduct = monthlyRow.product
    assert.equal(platformProduct.slug, slug); assert.equal(platformProduct.kind, 'PLATFORM'); assert.equal(platformProduct.siteLimit, 1)
    assert.equal(monthlyRow.userId, monthly.id, 'owner binding: the subscription belongs to the selected account')
    assert.equal(monthlyRow.email, monthly.email); assert.equal(monthlyRow.source, 'GRANT'); assert.equal(monthlyRow.paidMinor, 0n)
    assert.equal(monthlyRow.subscriptionMonths, 1); assert.equal(monthlyRow.note, 'owned monthly pilot')
    assert.equal(monthlyRow.entitlementUntil.getTime(), monthlyRow.updatesUntil.getTime(), 'the update window starts as the paid term')
    const from = monthlyRow.createdAt, oneMonth = periodEnd(from, 1)
    assert.ok(Math.abs(monthlyRow.entitlementUntil.getTime() - oneMonth.getTime()) < 120_000, 'one calendar month keeps the clock time instead of adding 30 days')
    const grantAudits = await prisma.auditLog.findMany({ where: { actorUserId: actor.id, action: 'repository.license.platform.grant' } })
    assert.equal(grantAudits.length, 1, 'one strict audit row'); assert.equal(grantAudits[0].targetId, String(monthlyGrant.id))
    assert.ok(!JSON.stringify(grantAudits[0]).includes(monthlyGrant.key), 'the returned key never reaches the audit log')

    // ---- a yearly term is twelve calendar months
    const yearlyGrant = await vendor.grantPlatformSubscription({ userId: yearly.id, months: 12, note: 'owned yearly pilot' }, context())
    created.licenses.push(yearlyGrant.id)
    const yearlyRow = await prisma.repoLicense.findUniqueOrThrow({ where: { id: yearlyGrant.id } })
    assert.equal(yearlyRow.subscriptionMonths, 12)
    const yearLater = periodEnd(yearlyRow.createdAt, 12)
    assert.ok(Math.abs(yearlyRow.entitlementUntil.getTime() - yearLater.getTime()) < 120_000, 'a year term is twelve calendar months')

    // ---- a refused grant stores nothing
    const before = await prisma.repoLicense.count({ where: { productId: platformProduct.id } })
    for (const [input, status] of [
      [{ userId: monthly.id, months: 6, note: 'owned invalid term' }, 422],
      [{ userId: monthly.id, months: 1, note: 'x' }, 422],
      [{ userId: monthly.id, months: '12', note: 'owned string term' }, 422],
      [{ userId: monthly.id, months: 1, note: 'owned duplicate' }, 409],
      [{ userId: 999_999_999, months: 1, note: 'owned unknown account' }, 404],
    ]) {
      await assert.rejects(() => vendor.grantPlatformSubscription(input, context()), error => error.status === status, JSON.stringify(input))
    }
    await prisma.role.update({ where: { id: roleRow.id }, data: { permissions: '' } })
    await assert.rejects(() => vendor.grantPlatformSubscription({ userId: legacyOwner.id, months: 1, note: 'owned denied' }, context()), error => error.status === 403, 'scope denial')
    await prisma.role.update({ where: { id: roleRow.id }, data: { permissions: 'repository.manage' } })
    assert.equal(await prisma.repoLicense.count({ where: { productId: platformProduct.id } }), before, 'no refused grant wrote a license')
    console.log('Actual platform grant: owner binding, 1/12 calendar months, refused terms and denied scope passed')

    // ---- renewal claims the displayed end date and refuses stale or revoked claims
    const until = monthlyRow.entitlementUntil.toISOString()
    await assert.rejects(() => vendor.renewPlatformSubscription(monthlyGrant.id, new Date('2020-01-01').toISOString(), context()), error => error.status === 409, 'a stale claim refuses')
    const renewed = await vendor.renewPlatformSubscription(monthlyGrant.id, until, context())
    const afterRenew = await prisma.repoLicense.findUniqueOrThrow({ where: { id: monthlyGrant.id } })
    assert.ok(afterRenew.entitlementUntil.getTime() > Date.parse(until), 'renewal moved the paid term forward')
    const previousEnd = monthlyRow.entitlementUntil
    assert.equal(afterRenew.entitlementUntil.getTime(), periodEnd(previousEnd, 1).getTime(), 'the same key renewed by exactly one calendar month from the previous end')
    const renewAudits = await prisma.auditLog.findMany({ where: { actorUserId: actor.id, action: 'repository.license.platform.renew' } })
    assert.equal(renewAudits.length, 1, 'the renewal was audited'); assert.equal(renewAudits[0].targetId, String(monthlyGrant.id))
    await assert.rejects(() => vendor.renewPlatformSubscription(monthlyGrant.id, until, context()), error => error.status === 409, 'the old displayed date is stale after one renewal')
    assert.equal(await prisma.auditLog.count({ where: { actorUserId: actor.id, action: 'repository.license.platform.renew' } }), 1, 'a refused renewal writes no audit')

    // ---- renewal of a used-up term starts from today, not from the expired end
    const spent = new Date(Date.now() - 40 * 86_400_000)
    // The stored constraint keeps a term after its creation: the fixture is an older, used-up subscription.
    const staleLicense = await prisma.repoLicense.create({ data: { productId: platformProduct.id, userId: legacyOwner.id, keyHash: stamp + '-spent', keyEnc: 'owned secret', keyLast4: 'spent', source: 'GRANT', siteLimit: 1, subscriptionMonths: 1, entitlementUntil: spent, updatesUntil: spent, note: 'owned spent term', createdAt: new Date(spent.getTime() - 86_400_000) } })
    created.licenses.push(staleLicense.id)
    const renewedSpent = await vendor.renewPlatformSubscription(staleLicense.id, spent.toISOString(), context())
    assert.ok(new Date(renewedSpent.entitlementUntil) > new Date(Date.now() + 20 * 86_400_000), 'a used-up term restarts from the current date')
    await prisma.repoLicense.update({ where: { id: staleLicense.id }, data: { status: 'REVOKED' } })
    await assert.rejects(() => vendor.renewPlatformSubscription(staleLicense.id, renewedSpent.entitlementUntil, context()), error => error.status === 409, 'a revoked subscription does not renew')
    await assert.rejects(() => vendor.renewPlatformSubscription(999_999_999, new Date().toISOString(), context()), error => error.status === 404, 'an unknown subscription refuses')

    // ---- private operator entrypoints fail closed without canonical request context
    await assert.rejects(() => vendor.grantPlatformSubscription({ userId: monthly.id, months: 1, note: stamp + ' missing context' }, undefined), error => error.status === 403, 'grant requires operator context')
    await assert.rejects(() => vendor.renewPlatformSubscription(yearlyGrant.id, yearlyRow.entitlementUntil.toISOString(), undefined), error => error.status === 403, 'renew requires operator context')

    // ---- concurrent grants for one account: exactly one succeeds, one conflicts, one active row remains
    const grantRaceOwner = await customer('grant-race')
    const grantRaceOutcomes = await Promise.allSettled([
      vendor.grantPlatformSubscription({ userId: grantRaceOwner.id, months: 1, note: stamp + ' concurrent grant' }, context()),
      vendor.grantPlatformSubscription({ userId: grantRaceOwner.id, months: 1, note: stamp + ' concurrent grant' }, context()),
    ])
    const grantRaceSuccessIds = grantRaceOutcomes.filter(o => o.status === 'fulfilled').map(o => o.value.id)
    for (const id of grantRaceSuccessIds) created.licenses.push(id)
    const grantRaceConflicts = grantRaceOutcomes.filter(o => o.status === 'rejected' && o.reason.status === 409)
    assert.equal(grantRaceOutcomes.length, 2, 'both concurrent grants answered')
    assert.equal(grantRaceSuccessIds.length, 1, 'exactly one concurrent grant succeeds')
    assert.equal(grantRaceConflicts.length, 1, 'the losing grant gets a conflict')
    const grantRaceActive = await prisma.repoLicense.count({ where: { userId: grantRaceOwner.id, status: 'ACTIVE', product: { kind: 'PLATFORM' } } })
    assert.equal(grantRaceActive, 1, 'one active subscription remains after the grant race')

    // ---- concurrent renewals of the same displayed date: exactly one wins, one 409, no double month
    const claimDate = (await prisma.repoLicense.findUniqueOrThrow({ where: { id: yearlyGrant.id } })).entitlementUntil.toISOString()
    const outcomes = await Promise.allSettled([
      vendor.renewPlatformSubscription(yearlyGrant.id, claimDate, context()),
      vendor.renewPlatformSubscription(yearlyGrant.id, claimDate, context()),
    ])
    const fulfilled = outcomes.filter(o => o.status === 'fulfilled'), rejected = outcomes.filter(o => o.status === 'rejected')
    assert.equal(fulfilled.length, 1, 'exactly one concurrent renewal succeeds')
    assert.equal(rejected.length, 1, 'exactly one concurrent renewal conflicts')
    for (const rejection of rejected) assert.equal(rejection.reason.status, 409, 'the loser gets a conflict')
    const afterRace = await prisma.repoLicense.findUniqueOrThrow({ where: { id: yearlyGrant.id } })
    assert.ok(afterRace.entitlementUntil.getTime() > Date.parse(claimDate), 'the winner moved the term forward exactly once')
    const raceBase = yearlyRow.entitlementUntil
    assert.equal(afterRace.entitlementUntil.getTime(), periodEnd(raceBase, 12).getTime(), 'only one year was added despite the race')
    // Current role authority is re-read for renewal, not borrowed from an earlier grant.
    const renewalBefore = await prisma.repoLicense.findUniqueOrThrow({ where: { id: yearlyGrant.id } })
    const permissionsBefore = (await prisma.role.findUniqueOrThrow({ where: { id: roleRow.id } })).permissions
    try {
      await prisma.role.update({ where: { id: roleRow.id }, data: { permissions: '' } })
      await assert.rejects(() => vendor.renewPlatformSubscription(yearlyGrant.id, renewalBefore.entitlementUntil.toISOString(), context()), error => error.status === 403, 'revoked operator cannot renew')
    } finally {
      await prisma.role.update({ where: { id: roleRow.id }, data: { permissions: permissionsBefore } })
    }
    const renewalAfterDenial = await prisma.repoLicense.findUniqueOrThrow({ where: { id: yearlyGrant.id } })
    assert.equal(renewalAfterDenial.entitlementUntil.getTime(), renewalBefore.entitlementUntil.getTime())
    assert.equal(renewalAfterDenial.updatesUntil?.getTime(), renewalBefore.updatesUntil?.getTime())

    // Fault only the strict Audit boundary; ordinary cases still use the real database Audit writer.
    const auditOwner = await customer('audit-fault')
    const licensesBeforeFault = await prisma.repoLicense.count({ where: { userId: auditOwner.id } })
    const auditsBeforeFault = await prisma.auditLog.count({ where: { actorUserId: actor.id } })
    failAudit = true
    try {
      await assert.rejects(() => vendor.grantPlatformSubscription({ userId: auditOwner.id, months: 1, note: stamp + ' audit fault' }, context()), /owned audit fault/)
      await assert.rejects(() => vendor.renewPlatformSubscription(yearlyGrant.id, renewalBefore.entitlementUntil.toISOString(), context()), /owned audit fault/)
    } finally {
      failAudit = false
    }
    assert.equal(await prisma.repoLicense.count({ where: { userId: auditOwner.id } }), licensesBeforeFault, 'Audit failure rolls back issuance')
    const renewalAfterFault = await prisma.repoLicense.findUniqueOrThrow({ where: { id: yearlyGrant.id } })
    assert.equal(renewalAfterFault.entitlementUntil.getTime(), renewalBefore.entitlementUntil.getTime(), 'Audit failure rolls back renewal')
    assert.equal(renewalAfterFault.updatesUntil?.getTime(), renewalBefore.updatesUntil?.getTime())
    assert.equal(await prisma.auditLog.count({ where: { actorUserId: actor.id } }), auditsBeforeFault, 'no partial Audit commit')

    console.log('Actual platform renewal: stale claim, spent term restart, revoked refusal, strict Audit rollback and serializable races passed')

    // ---- a signed certificate carries the term; revocation and expiry stay distinct
    const { buildCertificate, certificateProblem, isCertificate } = load('src/modules/repository/domain/repository.ts')
    const { signPayload, vendorKeys, verifyPayload } = load('src/modules/repository/server/crypto.ts')
    const { publicPem } = await vendorKeys()
    const now = new Date()
    const cert = buildCertificate({ licenseId: monthlyGrant.id, product: slug, site: 'shop.example.com', status: 'ACTIVE', updatesUntil: afterRenew.entitlementUntil, now, subscription: { months: 1, until: afterRenew.entitlementUntil } })
    assert.equal(isCertificate(cert), true)
    const signature = await signPayload(cert)
    assert.equal(verifyPayload(cert, signature, publicPem), true, 'the signed certificate verifies with the vendor key')
    // A tampered term or a certificate from another SKU is never trusted.
    assert.equal(verifyPayload({ ...cert, entitlementUntil: new Date(afterRenew.entitlementUntil.getTime() + 86_400_000).toISOString() }, signature, publicPem), false, 'a changed term breaks the signature')
    const foreign = buildCertificate({ licenseId: monthlyGrant.id, product: 'site-palette', site: 'shop.example.com', status: 'ACTIVE', updatesUntil: null, now })
    assert.equal(verifyPayload(foreign, await signPayload(foreign), publicPem), true)
    assert.equal(certificateProblem(foreign, { product: slug, site: 'shop.example.com' }, now), 'product', 'another SKU certificate never counts as the platform term')
    assert.equal(certificateProblem(cert, { product: slug, site: 'shop.example.com' }, now), '')
    assert.equal(certificateProblem(cert, { product: slug, site: 'shop.example.com' }, new Date(afterRenew.entitlementUntil.getTime() + 86_400_000)), 'subscription-expired', 'a used-up term is observable, not a revocation')
    assert.equal(certificateProblem({ ...cert, status: 'REVOKED' }, { product: slug, site: 'shop.example.com' }, now), 'revoked')
    console.log('Actual platform certificate: signed term, expiry-not-revocation and legacy plain certificates passed')

    // ---- the private SKU is refused through the ordinary purchase, catalog, product and archive paths
    await assert.rejects(() => vendor.buyProduct(yearly.id, platformProduct.id, 'owned-platform-buy'), error => error.status === 404, 'the SKU is not purchasable with a wallet')
    assert.equal(await prisma.repoLicense.count({ where: { productId: platformProduct.id, source: 'PURCHASE' } }), 0, 'a refused purchase wrote no license')
    await assert.rejects(() => vendor.saveProduct({ slug: slug, name: 'owned hijack' }, undefined, context()), error => error.status === 409, 'the reserved slug cannot be published as a normal product')
    await assert.rejects(() => vendor.saveProduct({ slug: stamp + '-plugin', name: 'owned edit' }, platformProduct.id, context()), error => error.status === 404, 'the platform product cannot be edited as a package')
    const { writeZip } = load('src/modules/packages/domain/zip.ts')
    const archive = writeZip(new Map([['manifest.json', Buffer.from(JSON.stringify({ id: slug, name: 'Core and Magazine', version: '1.7.40', kind: 'plugin' }))]]))
    await assert.rejects(() => vendor.uploadRelease(platformProduct.id, archive, 'owned archive', context()), error => error.status === 409, 'an archive cannot be published for the platform product')
    assert.equal(await prisma.repoRelease.count({ where: { productId: platformProduct.id } }), 0, 'a refused archive wrote no release row')
    assert.ok(!(await prisma.repoProduct.findMany({ where: { kind: 'PLATFORM' } })).some(p => p.slug !== slug), 'no second platform product appeared')
    assert.ok(!(await vendor.listProducts()).some(p => p.slug === slug), 'the platform product stays out of the vendor package list')
    assert.ok(!(await vendor.publicListing()).some(p => p.slug === slug), 'the private SKU stays out of the public listing')
    assert.equal(await vendor.publicProduct(slug), null, 'the private SKU has no public product page')
    assert.ok(!(await vendor.publicCatalog()).products.some(p => p.slug === slug), 'the private SKU stays out of the signed catalog')
    console.log('Actual private SKU: refused purchase, reserved slug, archive and every public surface passed')

    const foreignProduct = await prisma.repoProduct.create({
      data: {
        slug: `platform-${stamp}-foreign`,
        kind: 'PLATFORM',
        name: 'Foreign platform product',
        siteLimit: 1,
      },
    })
    created.products.push(foreignProduct.id)
    const foreignCreatedAt = new Date(Date.now() - 1000)
    const foreignUntil = periodEnd(foreignCreatedAt, 1)
    const foreignLicense = await prisma.repoLicense.create({
      data: {
        productId: foreignProduct.id,
        userId: legacyOwner.id,
        status: 'ACTIVE',
        subscriptionMonths: 1,
        entitlementUntil: foreignUntil,
        updatesUntil: foreignUntil,
        source: 'GRANT',
        keyHash: `${stamp}-foreign`,
        keyEnc: 'owned secret',
        keyLast4: 'forgn',
        createdAt: foreignCreatedAt,
      },
    })
    created.licenses.push(foreignLicense.id)
    await assert.rejects(
      () => vendor.renewPlatformSubscription(foreignLicense.id, foreignUntil.toISOString(), context()),
      error => error?.status === 404,
    )
    const untouchedForeign = await prisma.repoLicense.findUniqueOrThrow({
      where: { id: foreignLicense.id },
      select: { entitlementUntil: true, updatesUntil: true },
    })
    assert.equal(untouchedForeign.entitlementUntil?.toISOString(), foreignUntil.toISOString())
    assert.equal(untouchedForeign.updatesUntil?.toISOString(), foreignUntil.toISOString())
    assert.equal(await prisma.auditLog.count({ where: { actorUserId: actor.id, action: 'repository.license.platform.renew', targetId: String(foreignLicense.id) } }), 0)

    // ---- an existing legacy license keeps working and is never turned into a subscription
    const legacyProduct = await prisma.repoProduct.create({ data: { slug: stamp + '-legacy', name: stamp + ' legacy', siteLimit: 2, supportDays: 30 } })
    created.products.push(legacyProduct.id)
    const legacy = await prisma.repoLicense.create({ data: { productId: legacyProduct.id, userId: legacyOwner.id, keyHash: stamp + '-legacy', keyEnc: 'owned secret', keyLast4: 'legac', source: 'GRANT', siteLimit: 2, note: stamp + ' legacy' } })
    created.licenses.push(legacy.id)
    await assert.rejects(() => vendor.renewPlatformSubscription(legacy.id, new Date().toISOString(), context()), error => error.status === 404, 'a legacy license is not a subscription')
    const legacyAfter = await prisma.repoLicense.findUniqueOrThrow({ where: { id: legacy.id } })
    assert.equal(legacyAfter.subscriptionMonths, null); assert.equal(legacyAfter.entitlementUntil, null); assert.equal(legacyAfter.updatesUntil, null); assert.equal(legacyAfter.email, '', 'the schema preserves a missing historical email as an empty string')
    // The operator search reads email, note, key tail and site; this legacy fixture has a blank email and is found by its unique stamped note.
    const listed = (await vendor.listLicenses({ q: stamp + ' legacy' })).rows.find(row => row.id === legacy.id)
    assert.ok(listed && !('entitlementUntil' in listed), 'the legacy license is listed without subscription fields')
    const platformListed = (await vendor.listLicenses({ q: monthly.email })).rows.find(row => row.id === monthlyGrant.id)
    assert.ok(platformListed && platformListed.email === monthly.email, 'populated subscription email remains searchable')
    assert.ok(platformListed && platformListed.subscriptionMonths === 1 && platformListed.entitlementUntil, 'the subscription is visible to the operator')
    const own = (await vendor.licensesOf(monthly.id)).find(row => row.id === monthlyGrant.id)
    assert.ok(own && own.key.startsWith('MBC-') && own.entitlementUntil, 'the owner sees the key and the paid term')
    console.log('Actual legacy license: retained as-is, refused as a subscription and listed without a term')
  } finally {
    await cleanup()
    await prisma.$disconnect()
  }
}

// The platform product may belong to an older install: only revoke what this run created.
async function cleanup() {
  try {
    if (actor) await prisma.auditLog.deleteMany({ where: { actorUserId: actor.id } })
    if (created.licenses.length) await prisma.repoActivation.deleteMany({ where: { licenseId: { in: created.licenses } } })
    if (created.licenses.length) await prisma.repoLicense.deleteMany({ where: { id: { in: created.licenses } } })
    if (created.releases.length) await prisma.repoRelease.deleteMany({ where: { id: { in: created.releases } } })
    if (created.products.length) await prisma.repoProduct.deleteMany({ where: { id: { in: created.products } } })
    if (platformProduct && !platformExisted) {
      const remaining = await prisma.repoLicense.count({ where: { productId: platformProduct.id, NOT: { id: { in: created.licenses } } } })
      const ours = await prisma.repoProduct.findUniqueOrThrow({ where: { id: platformProduct.id } })
      if (!remaining && ours.slug === slug) await prisma.repoProduct.deleteMany({ where: { id: platformProduct.id } })
    }
    for (const [key, row] of snapshots) {
      if (row) await prisma.setting.upsert({ where: { key }, create: { key, value: row.value }, update: { value: row.value } })
      else await prisma.setting.deleteMany({ where: { key } })
    }
    // users hold the role foreign key: remove the people before the role
    if (created.users.length) await prisma.user.deleteMany({ where: { id: { in: created.users } } })
    if (created.roles.length) await prisma.role.deleteMany({ where: { id: { in: created.roles } } })
  } catch (error) {
    console.error('cleanup failed', error)
    process.exitCode = 1
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
