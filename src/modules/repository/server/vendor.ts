import { issueLicense } from './vendor/issue-license'
import { VENDOR_CONFIG_KEY } from './vendor/catalog-commands'
export { saveProduct, saveVendorConfig, setReleasePublished } from './vendor/catalog-commands'
export { buyProduct } from './vendor/purchase'
export { grantPlatformSubscription, renewPlatformSubscription } from './vendor/platform-plan'
export { confirmHostedDelivery } from './vendor/hosted-delivery'
import { hostedDeliveryView, hostedPurchaseProof } from './vendor/hosted-delivery'
export { previewPurchaseRecovery, recoverPurchase } from './vendor/purchase-recovery'
export { inspectRepositoryArchives } from './vendor/archive-diagnostics'
export { previewUploadRecovery, recoverUpload } from './vendor/upload-recovery'
import { commitVendorCommand, commitVendorLicense, type VendorLicenseContext } from './vendor/license-command'
import type { Prisma } from '@prisma/client'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { db } from '@/platform/database/prisma'
import { moduleGuard } from '@/extensions/server/modules'
import { readJsonSetting } from '@/modules/settings/server'
import { decryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import {
  ACTIVATION_MESSAGES, RepoError, buildCertificate, decideActivation, isRepositoryProductSlug, maskKey, normalizeLicenseKey, normalizeSiteHost, releaseAllowed,
  type Certificate,
} from '@/modules/repository/domain/repository'
import { fingerprintOf, sha256, signPayload, vendorKeys } from './crypto'
import { assertLicenseOwner } from '@/modules/repository/server/vendor/access'
import { isSectionReleaseTarget, sectionReleaseClaim } from '@/modules/repository/domain/section-release'
import { isPlatformMonths } from '@/modules/repository/domain/platform-plan'
import { PLATFORM_REFUND_WALLET_PREFIX } from '@/modules/repository/domain/platform-refund'

import { releaseDirectory } from './vendor/release-commands'
export { releaseDirectory, deleteProduct, uploadRelease } from './vendor/release-commands'
const CONFIG_KEY = VENDOR_CONFIG_KEY
const hashKey = (key: string) => sha256(`license:${key}`)
const money = (minor: bigint) => `${minor.toLocaleString('fa-IR')} تومان`

export interface VendorConfig { enabled: boolean; name: string; archiveRecoveryEnabled?: boolean }
export async function getVendorConfig(reader?: Pick<Prisma.TransactionClient, 'setting'>): Promise<VendorConfig> {
  const stored = await readJsonSetting(CONFIG_KEY, reader)
  return { enabled: stored?.enabled === true, name: String(stored?.name || '').slice(0, 80), archiveRecoveryEnabled: stored?.archiveRecoveryEnabled === true }
}

export async function publicVendorConfig() {
  if (await moduleGuard('repository')) return null
  const config = await getVendorConfig()
  return config.enabled ? config : null
}

const publicExtension = { active: true, kind: { not: 'PLATFORM' } } satisfies Prisma.RepoProductWhereInput
const readyRelease = { published: true, storageState: 'READY' } satisfies Prisma.RepoReleaseWhereInput
const publishedExtensions = { ...publicExtension, releases: { some: readyRelease } } satisfies Prisma.RepoProductWhereInput

/** Editorial projection of visible packages. Release binaries and licensing details stay in the repository. */
export async function publicRepositoryEditionSources(
  query: { id?: { in?: number[]; gt?: number }; slug?: string; text?: string; take: number; index: boolean },
  client: Prisma.TransactionClient = db,
) {
  if (await moduleGuard('repository', client) || !(await getVendorConfig(client)).enabled) return []
  const { id, slug, text, take, index } = query
  const search = (ids = id) => client.repoProduct.findMany({
    where: { ...publishedExtensions, id: ids, slug, ...(text && { OR: [
      { name: { contains: text } }, { slug: { contains: text } }, { summary: { contains: text } },
    ] }) },
    select: { id: true, slug: true, name: true, summary: true, description: true, category: true,
      icon: true, cover: true, createdAt: true, updatedAt: true, downloads: true },
    orderBy: index ? { id: 'asc' } : [{ updatedAt: 'desc' }, { id: 'desc' }],
    take,
  })
  const rows = await search()
  const visible = rows.filter(row => isRepositoryProductSlug(row.slug))
  if (!index || id?.in || rows.length < take || visible.length === take) return visible

  // Old imports with invalid public slugs must not stop id-ordered coverage scans.
  let after = rows.at(-1)!.id
  while (visible.length < take) {
    const next = await search({ gt: after })
    visible.push(...next.filter(row => isRepositoryProductSlug(row.slug)))
    if (next.length < take) break
    after = next.at(-1)!.id
  }
  return visible.slice(0, take)
}

/** Search engine sources contain the same public products as the visitor catalog. */
export async function publicRepositorySeoRows(after: number, limit: number) {
  if (!await publicVendorConfig()) return null
  const rows = await db.repoProduct.findMany({
    where: { ...publishedExtensions, id: { gt: after } },
    select: { id: true, slug: true, updatedAt: true },
    orderBy: { id: 'asc' }, take: limit,
  })
  return rows.map(({ id, slug, updatedAt }) => ({
    id, path: isRepositoryProductSlug(slug) ? '/repository/' + slug : '', updatedAt,
  }))
}
// ------------------------------------------------------------------ products and releases

const releaseView = (r: { id: number; version: string; sha256: string; size: number; changelog: string; requiresCore: string; runtime: string; published: boolean; createdAt: Date }) => ({
  id: r.id, version: r.version, sha256: r.sha256, size: r.size, changelog: r.changelog, requiresCore: r.requiresCore, runtime: r.runtime, published: r.published, createdAt: r.createdAt.toISOString(),
})

export async function listProducts() {
  const rows = await db.repoProduct.findMany({ where: { kind: { not: 'PLATFORM' } }, orderBy: [{ featured: 'desc' }, { updatedAt: 'desc' }], include: { releases: { where: { storageState: 'READY' }, orderBy: { createdAt: 'desc' } }, _count: { select: { licenses: true } } } })
  return rows.map((p) => ({
    id: p.id, slug: p.slug, kind: p.kind, name: p.name, summary: p.summary, description: p.description, icon: p.icon, cover: p.cover, author: p.author, category: p.category,
    price: p.priceMinor.toString(), priceLabel: p.priceMinor === 0n ? 'رایگان' : money(p.priceMinor), siteLimit: p.siteLimit, supportDays: p.supportDays, active: p.active, featured: p.featured,
    downloads: p.downloads, sold: p.sold, licenses: p._count.licenses, releases: p.releases.map(releaseView),
  }))
}

async function readReleaseFile(fileId: string): Promise<Buffer | null> {
  if (!/^[0-9a-f-]{36}\.zip$/.test(fileId)) return null
  try { return await readFile(join(releaseDirectory(), fileId)) } catch { return null }
}

// ------------------------------------------------------------------ licenses (vendor's view)

const licenseRelations = { product: { select: { slug: true, name: true, kind: true } }, activations: true, platformPurchases: hostedPurchaseProof } satisfies Prisma.RepoLicenseInclude
const licenseRow = (l: Prisma.RepoLicenseGetPayload<{ include: typeof licenseRelations }>, reveal: boolean) => ({
  id: l.id, key: reveal ? decryptPanelCredential(l.keyEnc) : maskKey(l.keyLast4), productId: l.productId, product: l.product?.name || '', slug: l.product?.slug || '', userId: l.userId, email: l.email, source: l.source, status: l.status,
  siteLimit: l.siteLimit, paid: l.paidMinor > 0n ? money(l.paidMinor) : '', note: l.note, createdAt: l.createdAt.toISOString(), updatesUntil: l.updatesUntil?.toISOString() || '',
  ...(l.entitlementUntil && { subscriptionMonths: l.subscriptionMonths, entitlementUntil: l.entitlementUntil.toISOString() }),
  hostedDelivery: hostedDeliveryView(l),
  sites: (l.activations || []).map((a) => ({ site: a.site, active: a.active, lastSeenAt: a.lastSeenAt.toISOString(), coreVersion: a.coreVersion })),
})

export async function listLicenses(filter: { q?: string; productId?: number; status?: string; page?: number }) {
  const page = Math.max(1, filter.page || 1)
  const q = String(filter.q || '').trim()
  const where = {
    ...(filter.productId ? { productId: filter.productId } : {}), ...(filter.status === 'ACTIVE' || filter.status === 'REVOKED' ? { status: filter.status } : {}),
    ...(q ? { OR: [{ email: { contains: q } }, { note: { contains: q } }, { keyLast4: { contains: q.slice(-5).toUpperCase() } }, { activations: { some: { site: { contains: q.toLowerCase() } } } }] } : {}),
  }
  const [rows, total] = await Promise.all([
    db.repoLicense.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 25, take: 25, include: licenseRelations }),
    db.repoLicense.count({ where }),
  ])
  return { rows: rows.map((l) => licenseRow(l, false)), total, page, pages: Math.max(1, Math.ceil(total / 25)) }
}

/** A license given by the administrator (a gift, a partner, a manual sale). The key is shown once in the response. */
export async function grantLicense(input: { productId: number; email?: string; userId?: number; note?: string }, context?: VendorLicenseContext) {
  return commitVendorLicense(context, async tx => {
    const { license, key } = await issueLicense({ productId: input.productId, userId: input.userId || null, email: String(input.email || ''), source: 'GRANT', paidMinor: 0n, note: String(input.note || '') }, tx)
    return { id: license.id, key }
  }, result => ({ action: 'grant', targetId: result.id }))
}

export async function setLicenseStatus(id: number, status: 'ACTIVE' | 'REVOKED', context?: VendorLicenseContext) {
  await commitVendorLicense(context, async tx => {
    const current = await tx.repoLicense.findUnique({ where: { id }, select: { status: true, hostedRefundedAt: true, subscriptionMonths: true, productId: true, userId: true } })
    if (!current) throw new RepoError('لایسنس پیدا نشد', 404)
    if (status === 'ACTIVE') {
      if (current.hostedRefundedAt)
        throw new RepoError('اشتراک بازپرداخت‌شده قابل فعال‌سازی دوباره نیست', 409)
      if (current.subscriptionMonths && await tx.repoLicense.findFirst({
        where: { id: { not: id }, productId: current.productId, userId: current.userId, status: 'ACTIVE' }, select: { id: true },
      })) throw new RepoError('این حساب اشتراک فعال دیگری دارد', 409)
    }
    const result = await tx.repoLicense.updateMany({ where: { id, status: current.status }, data: { status } })
    if (!result.count) throw new RepoError('لایسنس پیدا نشد', 404)
  }, () => ({ action: 'status', targetId: id, metadata: { status } }))
}

export async function extendLicense(id: number, days: number, context?: VendorLicenseContext) {
  const n = Math.trunc(days)
  await commitVendorLicense(context, async tx => {
    const license = await tx.repoLicense.findUnique({ where: { id } })
    if (!license) throw new RepoError('لایسنس پیدا نشد', 404)
    if (!Number.isFinite(n) || n < 1 || n > 3650) throw new RepoError('تعداد روز معتبر نیست')
    const now = new Date(), from = license.updatesUntil && license.updatesUntil > now ? license.updatesUntil : now
    await tx.repoLicense.update({ where: { id }, data: { updatesUntil: new Date(from.getTime() + n * 86_400_000) } })
  }, () => ({ action: 'extend', targetId: id, metadata: { days: n } }))
}

export async function releaseSite(licenseId: number, site: string, owner?: { userId: number }, context?: VendorLicenseContext) {
  await commitVendorLicense(context, async tx => {
    const license = await tx.repoLicense.findUnique({ where: { id: licenseId } })
    if (!license || (owner && license.userId !== owner.userId)) throw new RepoError('لایسنس پیدا نشد', 404)
    await tx.repoActivation.updateMany({ where: { licenseId, site: normalizeSiteHost(site) }, data: { active: false } })
  }, () => ({ action: 'site', targetId: licenseId, metadata: { site } }))
}

export async function repositoryStats() {
  const [products, licenses, active, revenue, renewals, refunds] = await Promise.all([
    db.repoProduct.count(), db.repoLicense.count(), db.repoLicense.count({ where: { status: 'ACTIVE' } }), db.repoLicense.aggregate({ _sum: { paidMinor: true } }),
    db.repoPlatformPurchase.aggregate({ where: { operation: 'RENEW' }, _sum: { priceMinor: true } }),
    db.walletTx.aggregate({
      where: { idempotencyKey: { startsWith: PLATFORM_REFUND_WALLET_PREFIX }, status: 'DONE', type: 'REFUND', currency: 'IRR' },
      _sum: { amountMinor: true },
    }),
  ])
  return { products, licenses, active, revenue: money((revenue._sum.paidMinor || 0n) + (renewals._sum.priceMinor || 0n)),
    subscriptionRefunds: money((refunds._sum.amountMinor || 0n) / 10n), downloads: (await db.repoProduct.aggregate({ _sum: { downloads: true } }))._sum.downloads || 0 }
}

// ------------------------------------------------------------------ buying (wallet)

/** The buyer's own licenses, with the full keys. */
export async function licensesOf(userId: number) {
  const rows = await db.repoLicense.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, include: licenseRelations })
  return rows.map((l) => licenseRow(l, true))
}

// ------------------------------------------------------------------ public repository API

const signedRelease = async (slug: string, r: { version: string; sha256: string; size: number }) => ({ slug, version: r.version, sha256: r.sha256, size: r.size })

/** The catalog: every active product with its newest published release, each release signed so sites can verify it. */
export async function publicCatalog(filter: { kind?: string; q?: string; sectionPalettes?: boolean } = {}) {
  const q = String(filter.q || '').trim().toLowerCase()
  const rows = await db.repoProduct.findMany({
    where: { active: true, kind: filter.kind === 'PLUGIN' || filter.kind === 'THEME' ? filter.kind : { not: 'PLATFORM' } },
    orderBy: [{ featured: 'desc' }, { downloads: 'desc' }, { updatedAt: 'desc' }], take: 300,
    include: { releases: { where: { published: true, storageState: 'READY', ...(filter.sectionPalettes ? {} : { sectionTarget: null }) }, orderBy: { createdAt: 'desc' }, take: 1 } },
  })
  const products = []
  for (const p of rows) {
    if (q && !`${p.name} ${p.summary} ${p.slug} ${p.category}`.toLowerCase().includes(q)) continue
    const r = p.releases[0]
    const target = r?.sectionTarget
    const entitlement = p.priceMinor === 0n ? 'free' : 'paid'
    const sectionPalette = r && isSectionReleaseTarget(target) && p.kind === 'THEME' && r.runtime === 'declarative'
      ? { target, entitlement, signature: await signPayload(sectionReleaseClaim({ ...(await signedRelease(p.slug, r)), requiresCore: r.requiresCore, target, entitlement })) }
      : undefined
    products.push({
      slug: p.slug, kind: p.kind, name: p.name, summary: p.summary, icon: p.icon, author: p.author, category: p.category, price: p.priceMinor.toString(), currency: p.currency, siteLimit: p.siteLimit, supportDays: p.supportDays, featured: p.featured,
      latest: r && (!target || sectionPalette) ? { version: r.version, size: r.size, sha256: r.sha256, requiresCore: r.requiresCore, runtime: r.runtime, changelog: r.changelog, publishedAt: r.createdAt.toISOString(), signature: await signPayload(await signedRelease(p.slug, r)), ...(sectionPalette ? { sectionPalette } : {}) } : null,
    })
  }
  return { products }
}

export async function publicMeta() {
  const { publicPem } = await vendorKeys()
  const config = await getVendorConfig()
  return { name: config.name, publicKey: publicPem, fingerprint: fingerprintOf(publicPem), version: 1 }
}

export async function publicProduct(slug: string, sectionPalettes = false) {
  const p = await db.repoProduct.findFirst({ where: { ...publicExtension, slug }, include: { releases: { where: { ...readyRelease, ...(sectionPalettes ? {} : { sectionTarget: null }) }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 10 } } })
  if (!p) return null
  return {
    id: p.id, slug: p.slug, kind: p.kind, name: p.name, summary: p.summary, description: p.description, icon: p.icon, cover: p.cover, author: p.author, category: p.category,
    price: p.priceMinor.toString(), priceLabel: p.priceMinor === 0n ? 'رایگان' : money(p.priceMinor), siteLimit: p.siteLimit, supportDays: p.supportDays, downloads: p.downloads,
    releases: p.releases.map((r) => ({ version: r.version, size: r.size, changelog: r.changelog, requiresCore: r.requiresCore, publishedAt: r.createdAt.toISOString(), ...(r.sectionTarget ? { sectionTarget: r.sectionTarget } : {}) })),
  }
}

async function findLicense(rawKey: unknown, slug: string, reader: Pick<Prisma.TransactionClient, 'repoLicense'> = db) {
  const key = normalizeLicenseKey(rawKey)
  if (!key) throw new RepoError('کلید لایسنس معتبر نیست', 400)
  const license = await reader.repoLicense.findUnique({ where: { keyHash: hashKey(key) }, include: { product: true, activations: true } })
  // The same message for "no such key" and "another product's key": a key is never confirmed to belong to something else.
  if (!license || license.product.slug !== slug) throw new RepoError('این کلید برای این محصول معتبر نیست', 404)
  return license
}

async function certificateFor(license: Awaited<ReturnType<typeof findLicense>>, site: string) {
  const certificate: Certificate = buildCertificate({
    licenseId: license.id, product: license.product.slug, site, status: license.status === 'ACTIVE' ? 'ACTIVE' : 'REVOKED',
    updatesUntil: license.updatesUntil, now: new Date(),
    ...(license.entitlementUntil && isPlatformMonths(license.subscriptionMonths) && {
      subscription: { months: license.subscriptionMonths, until: license.entitlementUntil },
    }),
  })
  return { certificate, signature: await signPayload(certificate) }
}

/** A site asks to run a license: a new site takes one of the license's places; the answer is a signed certificate. */
export async function activateLicense(input: { key: unknown; slug: string; site: unknown; coreVersion?: unknown; ipHash: string }) {
  const site = normalizeSiteHost(input.site)
  const license = await findLicense(input.key, input.slug)
  if (license.product.kind === 'PLATFORM') {
    const admitted = await commitVendorCommand(undefined, async tx => {
      const current = await findLicense(input.key, input.slug, tx)
      await assertLicenseOwner(current, tx)
      if (current.status !== 'ACTIVE') throw new RepoError(ACTIVATION_MESSAGES.revoked, 403, { reason: 'revoked' })
      if (!current.entitlementUntil || !isPlatformMonths(current.subscriptionMonths) || current.entitlementUntil <= new Date())
        throw new RepoError('دورهٔ اشتراک پایان یافته است', 409, { reason: 'subscription-expired' })
      await bindSite(current, site, input, tx)
      return current
    }, () => ({ action: 'license.activate', targetId: license.id }))
    return certificateFor(admitted, site)
  }
  await assertLicenseOwner(license)
  await bindSite(license, site, input)
  return certificateFor(license, site)
}

async function bindSite(license: Awaited<ReturnType<typeof findLicense>>, site: string,
  input: { coreVersion?: unknown; ipHash: string }, reader: Pick<Prisma.TransactionClient, 'repoActivation'> = db) {
  const activations = license.product.kind === 'PLATFORM' ? license.activations.filter(item => item.active) : license.activations
  const decision = decideActivation(license, activations, site)
  if (!decision.ok) throw new RepoError(ACTIVATION_MESSAGES[decision.reason], decision.reason === 'revoked' ? 403 : 409, { reason: decision.reason })
  await reader.repoActivation.upsert({
    where: { licenseId_site: { licenseId: license.id, site } },
    create: { licenseId: license.id, site, coreVersion: String(input.coreVersion || '').slice(0, 20), ipHash: input.ipHash },
    update: { active: true, lastSeenAt: new Date(), coreVersion: String(input.coreVersion || '').slice(0, 20), ipHash: input.ipHash },
  })
}

/** Refreshes a certificate (the site's daily check). A revoked license answers with a revoked certificate, so the site can react. */
export async function checkLicense(input: { key: unknown; slug: string; site: unknown }) {
  const site = normalizeSiteHost(input.site)
  const license = await findLicense(input.key, input.slug)
  const activation = license.activations.find((a) => a.site === site && a.active)
  if (!activation) throw new RepoError('این سایت با این لایسنس فعال نشده است', 404, { reason: 'not-activated' })
  // A revoked certificate is a bounded existing invalidation signal, never an access grant.
  if (license.status === 'ACTIVE') await assertLicenseOwner(license)
  await db.repoActivation.update({ where: { id: activation.id }, data: { lastSeenAt: new Date() } })
  return certificateFor(license, site)
}

export async function deactivateLicense(input: { key: unknown; slug: string; site: unknown }) {
  const site = normalizeSiteHost(input.site)
  const license = await findLicense(input.key, input.slug)
  await assertLicenseOwner(license)
  await db.repoActivation.updateMany({ where: { licenseId: license.id, site }, data: { active: false } })
  return { ok: true }
}

/** A release file. Free products need nothing; paid ones need a license that is active on this site and covers the release date. */
export async function downloadRelease(input: { slug: string; version: string; key?: unknown; site?: unknown; sectionPalettes?: boolean }) {
  const product = await db.repoProduct.findFirst({ where: { slug: input.slug, active: true, kind: { not: 'PLATFORM' } } })
  if (!product) throw new RepoError('محصول پیدا نشد', 404)
  const release = await db.repoRelease.findFirst({ where: { productId: product.id, version: input.version, published: true, storageState: 'READY', ...(input.sectionPalettes ? {} : { sectionTarget: null }) } })
  if (!release) throw new RepoError('نسخه پیدا نشد', 404)
  if (product.priceMinor > 0n) {
    const site = normalizeSiteHost(input.site)
    const license = await findLicense(input.key, product.slug)
    if (license.status !== 'ACTIVE') throw new RepoError('این لایسنس باطل شده است', 403)
    await assertLicenseOwner(license)
    if (!license.activations.some((a) => a.site === site && a.active)) throw new RepoError('ابتدا لایسنس را برای این سایت فعال کنید', 403)
    if (!releaseAllowed(release.createdAt, license)) throw new RepoError('این نسخه بعد از پایان دورهٔ به‌روزرسانی لایسنس شما منتشر شده است؛ لایسنس را تمدید کنید', 403)
  }
  const buffer = await readReleaseFile(release.fileId)
  if (!buffer || sha256(buffer) !== release.sha256) throw new RepoError('فایل نسخه در دسترس نیست', 500)
  await db.repoProduct.update({ where: { id: product.id }, data: { downloads: { increment: 1 } } })
  return { buffer, version: release.version, sha256: release.sha256 }
}

/** A buyer downloads a release for another (non-MoboCom-connected) site, from their dashboard. */
export async function downloadForOwner(userId: number, licenseId: number, version?: string) {
  const license = await db.repoLicense.findFirst({ where: { id: licenseId, userId }, include: { product: true } })
  if (!license || license.status !== 'ACTIVE' || license.product.kind === 'PLATFORM') throw new RepoError('لایسنس پیدا نشد یا باطل است', 404)
  const release = await db.repoRelease.findFirst({ where: { productId: license.productId, published: true, storageState: 'READY', ...(version ? { version } : {}) }, orderBy: { createdAt: 'desc' } })
  if (!release || !releaseAllowed(release.createdAt, license)) throw new RepoError('نسخه‌ای در دورهٔ لایسنس شما موجود نیست', 404)
  const buffer = await readReleaseFile(release.fileId)
  if (!buffer || sha256(buffer) !== release.sha256) throw new RepoError('فایل نسخه در دسترس نیست', 500)
  await db.repoProduct.update({ where: { id: license.productId }, data: { downloads: { increment: 1 } } })
  return { buffer, filename: `${license.product.slug}-${release.version}.zip` }
}

/** The public catalog page: products without signatures (those are for sites, not visitors). */
export async function publicListing(filter: { kind?: string; q?: string } = {}) {
  const q = String(filter.q || '').trim().toLowerCase()
  const rows = await db.repoProduct.findMany({
    where: { ...publicExtension, ...(filter.kind === 'PLUGIN' || filter.kind === 'THEME' ? { kind: filter.kind } : {}), releases: { some: readyRelease } },
    orderBy: [{ featured: 'desc' }, { downloads: 'desc' }, { updatedAt: 'desc' }], take: 200,
    include: { releases: { where: readyRelease, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1, select: { version: true } } },
  })
  return rows.filter((p) => p.releases.length && (!q || `${p.name} ${p.summary} ${p.slug} ${p.category}`.toLowerCase().includes(q))).map((p) => ({
    slug: p.slug, kind: p.kind, name: p.name, summary: p.summary, icon: p.icon, author: p.author, category: p.category, free: p.priceMinor === 0n, priceLabel: p.priceMinor === 0n ? 'رایگان' : money(p.priceMinor), version: p.releases[0].version, featured: p.featured,
  }))
}
