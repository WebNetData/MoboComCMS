import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { readJsonSetting } from '@/modules/settings/server'
import { decryptPanelCredential, encryptPanelCredential } from '@/modules/providers/server/panel-credentials'
import { siteBaseUrl } from '@/modules/site/server/site-url'
import { currentVersion } from '@/modules/updater/server/service'
import { installPackage, loadPackage, setPackageEnabled, PackageAuthorityError, type PackageCommandContext } from '@/modules/packages/server/store'
import { auditAdminStrict } from '@/platform/audit/server'
import { invalidate } from '@/platform/cache/kv'
import { moduleGuard } from '@/extensions/server/modules'
import { PackageError, PackageCompatibilityError } from '@/modules/packages/domain/format'
import {
  RepoError, certificateProblem, compareVersions, coreSatisfies, isCertificate, normalizeCatalog, normalizeLicenseKey, normalizeSiteHost, safeRepositoryUrl,
  type Certificate, type CatalogProduct,
} from '@/modules/repository/domain/repository'
import { fingerprintOf, sha256, verifyPayload } from './crypto'
import { LICENSES_KEY, captureEntitlement, assertCurrentEntitlement, type InstallEntitlement } from './client/entitlement'
import { commitLicenses, unchangedLicense, type LicenseCommandContext } from './client/license-commit'
import { captureConnection, commitConnection } from './client/connection-commit'
import { CONFIG_KEY, INSTALLED_KEY } from './client/storage-keys'
import { SECTION_PALETTE_HEADER, SECTION_PALETTE_FORMAT, sectionReleaseClaim } from '@/modules/repository/domain/section-release'
import { PLATFORM_PRODUCT_SLUG } from '@/modules/repository/domain/platform-plan'

// The site side of the repository: browse a vendor's catalog, keep licenses, install and update packages.
// Everything a vendor sends is checked: the key is pinned by the administrator, releases and certificates are signed.

const MAX_CATALOG = 2 * 1024 * 1024
const MAX_PACKAGE = 4 * 1024 * 1024

const allowPrivate = () => process.env.REPOSITORY_ALLOW_PRIVATE === '1'
/** The default vendor for new sites (an installation can preset it with REPOSITORY_URL). */
export const defaultRepositoryUrl = () => { try { return safeRepositoryUrl(process.env.REPOSITORY_URL, { allowPrivate: allowPrivate() }) } catch { return '' } }

export interface ClientConfig { url: string; name: string; publicKey: string; fingerprint: string; connectedAt: string }
export interface StoredLicense { keyEnc: string; certificate: Certificate; signature: string; checkedAt: string; state: 'active' | 'revoked' | 'unreachable' }

async function readConfig(): Promise<ClientConfig | null> {
  const raw = await readJsonSetting(CONFIG_KEY)
  if (!raw || typeof raw.url !== 'string' || typeof raw.publicKey !== 'string' || !raw.url) return null
  return { url: raw.url, name: String(raw.name || ''), publicKey: raw.publicKey, fingerprint: String(raw.fingerprint || ''), connectedAt: String(raw.connectedAt || '') }
}
export const getClientConfig = readConfig

async function readMap<T>(key: string): Promise<Record<string, T>> {
  const raw = await readJsonSetting(key)
  return (raw && typeof raw === 'object' ? raw : {}) as Record<string, T>
}

// ------------------------------------------------------------------ safe HTTP

/** A hostname must resolve only to public addresses (development can allow private ones). */
async function assertPublicHost(host: string) {
  if (allowPrivate()) return
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => { throw new RepoError('نشانی مخزن پیدا نشد', 502) })
  for (const { address } of addresses) {
    if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|fe80)/i.test(address)) throw new RepoError('نشانی مخزن به یک شبکهٔ خصوصی اشاره می‌کند', 400)
  }
}

async function request(base: string, path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}, limit = MAX_CATALOG): Promise<{ status: number; buffer: Buffer; json: () => unknown }> {
  const root = safeRepositoryUrl(base, { allowPrivate: allowPrivate() })
  await assertPublicHost(new URL(root).hostname)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
  try {
    const response = await fetch(`${root}${path}`, {
      method: init.method || 'GET', signal: controller.signal, redirect: 'error', cache: 'no-store',
      headers: { Accept: 'application/json', 'User-Agent': 'MoboComCMS-repository-client', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
      body: init.body ? JSON.stringify(init.body) : undefined,
    })
    const reader = response.body?.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    while (reader) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > limit) { await reader.cancel(); throw new RepoError('پاسخ مخزن بیش از حد بزرگ است', 502) }
      chunks.push(part.value)
    }
    const buffer = Buffer.concat(chunks)
    return { status: response.status, buffer, json: () => { try { return JSON.parse(buffer.toString('utf8')) } catch { throw new RepoError('پاسخ مخزن معتبر نیست', 502) } } }
  } catch (error) {
    if (error instanceof RepoError) throw error
    throw new RepoError('اتصال به مخزن برقرار نشد', 502)
  } finally { clearTimeout(timer) }
}

const problem = (r: { status: number; json: () => unknown }, fallback: string) => {
  let message = fallback
  try { const body = r.json() as { error?: string }; if (body?.error) message = String(body.error).slice(0, 300) } catch { /* keep the fallback */ }
  return new RepoError(message, r.status === 402 ? 402 : r.status >= 500 ? 502 : r.status)
}

// ------------------------------------------------------------------ connecting

/** Step one: what the repository says about itself. The administrator confirms the key fingerprint before it is pinned. */
export async function fetchRepositoryMeta(url: string) {
  const r = await request(url, '/api/repo/v1/meta')
  if (r.status !== 200) throw problem(r, 'این نشانی مخزن افزونه نیست')
  const meta = r.json() as { name?: unknown; publicKey?: unknown }
  const publicKey = String(meta.publicKey || '')
  if (!/^-----BEGIN PUBLIC KEY-----[A-Za-z0-9+/=\s]+-----END PUBLIC KEY-----\s*$/.test(publicKey) || publicKey.length > 400) throw new RepoError('کلید عمومی مخزن معتبر نیست', 502)
  return { url: safeRepositoryUrl(url, { allowPrivate: allowPrivate() }), name: String(meta.name || '').slice(0, 80), publicKey, fingerprint: fingerprintOf(publicKey) }
}

/** Step two: pin the key the administrator confirmed. A changed key is never accepted silently. */
export async function connectRepository(url: string, confirmedFingerprint: string, context?: LicenseCommandContext) {
  const expected = await captureConnection()
  const meta = await fetchRepositoryMeta(url)
  if (meta.fingerprint.replace(/-/g, '') !== String(confirmedFingerprint || '').toUpperCase().replace(/[^0-9A-F]/g, '')) throw new RepoError('اثر انگشت کلید تأیید نشد؛ دوباره «بررسی» را بزنید', 409)
  await commitConnection(expected, { ...meta, connectedAt: new Date().toISOString() }, context)
  return meta
}

export async function disconnectRepository(context?: LicenseCommandContext) { await commitConnection(await captureConnection(), null, context) }

// ------------------------------------------------------------------ catalog

async function requireConfig() {
  const config = await readConfig()
  if (!config) throw new RepoError('ابتدا به یک مخزن وصل شوید', 409)
  return config
}

export async function browseCatalog(filter: { q?: string; kind?: string } = {}) {
  const config = await requireConfig()
  const r = await request(config.url, `/api/repo/v1/catalog?${new URLSearchParams({ q: filter.q || '', kind: filter.kind || '' })}`, {
    headers: { [SECTION_PALETTE_HEADER]: SECTION_PALETTE_FORMAT },
  })
  if (r.status !== 200) throw problem(r, 'دریافت فهرست ناموفق بود')
  const raw = r.json() as { products?: { slug?: unknown; latest?: { signature?: unknown; size?: unknown } | null }[] }
  const products = normalizeCatalog(raw)
  const [licenses, installedMap, core] = [await readMap<StoredLicense>(LICENSES_KEY), await readMap<{ version: string; installedAt: string }>(INSTALLED_KEY), currentVersion()]
  const out = []
  for (const product of products) {
    // A release the pinned key did not sign is shown but cannot be installed.
    const latest = verifiedCatalogRelease(product, config.publicKey)
    const installed = installedMap[product.slug]
    const local = installed ? await loadPackage(product.slug).catch(() => null) : null
    out.push({
      ...product, latest, unverified: !!product.latest && !latest,
      compatible: latest ? coreSatisfies(latest.requiresCore, core) : true,
      installed: local ? { version: local.manifest.version, enabled: local.enabled, ...(local.manifest.design?.sectionTarget ? { sectionTarget: local.manifest.design.sectionTarget } : {}) } : null,
      update: local && latest && compareVersions(latest.version, local.manifest.version) > 0 ? latest.version : '',
      license: licenses[product.slug] ? { state: licenses[product.slug].state, last5: decryptPanelCredential(licenses[product.slug].keyEnc).slice(-5), updatesUntil: licenses[product.slug].certificate.updatesUntil, checkedAt: licenses[product.slug].checkedAt } : null,
    })
  }
  const platformSubscription = await readPlatformSubscription(config, licenses[PLATFORM_PRODUCT_SLUG])
  return { repository: { url: config.url, name: config.name, fingerprint: config.fingerprint, connectedAt: config.connectedAt }, products: out, platformSubscription }
}

async function readPlatformSubscription(config: ClientConfig, stored?: StoredLicense) {
  const certificate = stored?.certificate
  if (!stored || !isCertificate(certificate) || !certificate.entitlementUntil ||
      !verifyPayload(certificate, stored.signature, config.publicKey)) return null
  const problem = certificateProblem(certificate, { product: PLATFORM_PRODUCT_SLUG, site: await siteHost() }, new Date())
  if (problem && !['expired', 'subscription-expired', 'revoked'].includes(problem)) return null
  const status = stored.state === 'revoked' || problem === 'revoked' ? 'revoked'
    : problem === 'subscription-expired' ? 'expired' : problem === 'expired' ? 'stale' : 'active'
  return { status, entitlementUntil: certificate.entitlementUntil, updatesUntil: certificate.updatesUntil, unreachable: stored.state === 'unreachable' }
}

function verifiedCatalogRelease(product: CatalogProduct, publicKey: string) {
  const release = product.latest
  if (!release) return null
  const { version, sha256, size, requiresCore, sectionPalette } = release
  const details = { slug: product.slug, version, sha256, size }
  if (!verifyPayload(details, release.signature, publicKey)) return null
  if (sectionPalette === undefined) return release
  if (!sectionPalette || product.kind !== 'THEME' || release.runtime !== 'declarative'
      || (sectionPalette.entitlement === 'free') !== product.free) return null
  const claim = sectionReleaseClaim({ ...details, requiresCore, target: sectionPalette.target, entitlement: sectionPalette.entitlement })
  return verifyPayload(claim, sectionPalette.signature, publicKey) ? release : null
}

// ------------------------------------------------------------------ licenses

async function siteHost() { return normalizeSiteHost(await siteBaseUrl()) }

export async function activateRepositoryLicense(slug: string, rawKey: unknown, context?: LicenseCommandContext, requirePlatformTerm = false) {
  const config = await requireConfig()
  const key = normalizeLicenseKey(rawKey)
  if (!key) throw new RepoError('کلید لایسنس معتبر نیست (مثل MBC-XXXXX-XXXXX-XXXXX-XXXXX)')
  const site = await siteHost()
  const expected = (await readMap<StoredLicense>(LICENSES_KEY))[slug]
  const r = await request(config.url, '/api/repo/v1/licenses/activate', { method: 'POST', body: { key, slug, site, coreVersion: currentVersion() } })
  if (r.status !== 200) throw problem(r, 'فعال‌سازی لایسنس ناموفق بود')
  const answer = r.json() as { certificate?: unknown; signature?: unknown }
  if (!isCertificate(answer.certificate) || typeof answer.signature !== 'string' || !verifyPayload(answer.certificate, answer.signature, config.publicKey)) throw new RepoError('گواهی لایسنس با کلید مخزن تأیید نشد', 502)
  if (requirePlatformTerm && !answer.certificate.entitlementUntil) throw new RepoError('گواهی دورهٔ اشتراک را ندارد', 502)
  const bad = certificateProblem(answer.certificate, { product: slug, site }, new Date())
  if (bad) throw new RepoError('گواهی لایسنس برای این سایت معتبر نیست', 502)
  const stored: StoredLicense = { keyEnc: encryptPanelCredential(key), certificate: answer.certificate, signature: answer.signature, checkedAt: new Date().toISOString(), state: 'active' }
  await commitLicenses(config, site, context, 'activate', slug, async licenses => {
    unchangedLicense(licenses[slug], expected)
    licenses[slug] = stored
  })
  return { updatesUntil: answer.certificate.updatesUntil }
}

export async function deactivateRepositoryLicense(slug: string, context?: LicenseCommandContext) {
  const config = await requireConfig()
  const licenses = await readMap<StoredLicense>(LICENSES_KEY)
  const stored = licenses[slug]
  const site = await siteHost()
  if (!stored) return commitLicenses(config, site, context, 'deactivate', slug, async current => {
    unchangedLicense(current[slug], undefined)
  })
  // Freeing the place is best effort: the license is removed here even when the repository cannot be reached.
  await request(config.url, '/api/repo/v1/licenses/deactivate', { method: 'POST', body: { key: decryptPanelCredential(stored.keyEnc), slug, site } }).catch(() => undefined)
  await commitLicenses(config, site, context, 'deactivate', slug, async current => {
    unchangedLicense(current[slug], stored)
    delete current[slug]
  })
}

/** Daily: asks the repository about every stored license; a revoked one switches its package off. */
export async function refreshRepositoryLicenses(context?: LicenseCommandContext): Promise<{ checked: number; revoked: string[] }> {
  const config = await readConfig()
  if (!config) return { checked: 0, revoked: [] }
  const licenses = await readMap<StoredLicense>(LICENSES_KEY)
  const site = await siteHost()
  const checks: Array<{ slug: string; expected: StoredLicense; stored: StoredLicense }> = []
  for (const [slug, expected] of Object.entries(licenses)) {
    const stored = { ...expected }
    try {
      const r = await request(config.url, '/api/repo/v1/licenses/check', { method: 'POST', body: { key: decryptPanelCredential(stored.keyEnc), slug, site } })
      if (r.status !== 200) { if (r.status === 403 || r.status === 404) stored.state = 'revoked'; else stored.state = 'unreachable' } else {
        const answer = r.json() as { certificate?: unknown; signature?: unknown }
        if (isCertificate(answer.certificate) && typeof answer.signature === 'string' && verifyPayload(answer.certificate, answer.signature, config.publicKey)
          && (!stored.certificate.entitlementUntil || answer.certificate.entitlementUntil)
          && ['', 'expired', 'subscription-expired', 'revoked'].includes(certificateProblem(answer.certificate, { product: slug, site }, new Date()))) {
          stored.certificate = answer.certificate; stored.signature = answer.signature
          stored.state = answer.certificate.status === 'ACTIVE' ? 'active' : 'revoked'
        } else stored.state = 'unreachable'
      }
    } catch { stored.state = 'unreachable' }
    stored.checkedAt = new Date().toISOString()
    checks.push({ slug, expected, stored })
  }
  return commitLicenses(config, site, context, 'refresh', 'client', async (current, tx) => {
    const revoked: string[] = []
    for (const { slug, expected, stored } of checks) {
      // A check of the old key must never overwrite a later activation/deactivation.
      if (JSON.stringify(current[slug]) !== JSON.stringify(expected)) continue
      current[slug] = stored
      if (stored.state === 'revoked') {
        if (!stored.certificate.entitlementUntil) {
          const pkg = await loadPackage(slug, tx)
          if (pkg) await setPackageEnabled(slug, false, tx)
        }
        revoked.push(slug)
      }
    }
    return { checked: checks.length, revoked }
  })
}

// ------------------------------------------------------------------ installing

export async function installFromRepository(slug: string, actor: string, context?: PackageCommandContext) {
  const config = await requireConfig()
  const catalog = await browseCatalog()
  const product: (typeof catalog.products)[number] | undefined = catalog.products.find((p) => p.slug === slug)
  if (!product) throw new RepoError('این محصول در مخزن نیست', 404)
  const latest = verifiedCatalogRelease(product, config.publicKey)
  if (!latest) throw new RepoError(product.unverified ? 'امضای نسخه با کلید مخزن تأیید نشد؛ نصب انجام نمی‌شود' : 'این محصول نسخهٔ منتشرشده ندارد', product.unverified ? 502 : 404)
  if (!product.compatible) throw new RepoError(`این نسخه به هستهٔ ${latest.requiresCore || '؟'} نیاز دارد و با نسخهٔ فعلی سایت (${currentVersion()}) سازگار نیست`, 409)

  const headers: Record<string, string> = {}
  const policy = latest.sectionPalette
  if (policy) headers[SECTION_PALETTE_HEADER] = SECTION_PALETTE_FORMAT
  const scopedSite = policy ? await siteHost() : undefined
  let entitlement: InstallEntitlement | undefined
  if (!product.free) {
    const licenses = await readMap<StoredLicense>(LICENSES_KEY)
    const stored = licenses[slug]
    if (!stored) throw new RepoError('این محصول پولی است؛ ابتدا کلید لایسنس را وارد کنید', 402)
    const site = scopedSite ?? await siteHost()
    entitlement = captureEntitlement(stored, slug, site, config.publicKey)
    headers['x-license-key'] = entitlement.key
    headers['x-license-site'] = site
  }
  const r = await request(config.url, `/api/repo/v1/download/${encodeURIComponent(slug)}/${encodeURIComponent(latest.version)}`, { headers: { ...headers, Accept: 'application/zip' } }, MAX_PACKAGE)
  if (r.status !== 200) throw problem(r, 'دریافت بسته ناموفق بود')
  // The bytes must be exactly what the pinned key signed.
  if (sha256(r.buffer) !== latest.sha256 || r.buffer.length !== latest.size) throw new RepoError('بستهٔ دریافتی با امضای مخزن نمی‌خواند؛ نصب لغو شد', 502)
  try {
    const { pkg, upgraded } = await installPackage(r.buffer, actor, context, async (tx, pkg, _upgraded, current) => {
      if (await moduleGuard('repository', tx)) throw new RepoError('ماژول مخزن غیرفعال شده است', 404, { module: 'repository' })
      const connection = await tx.setting.findUnique({ where: { key: CONFIG_KEY } })
      try {
        const latestConfig = connection ? JSON.parse(connection.value) : null
        if (!latestConfig || latestConfig.url !== config.url || latestConfig.publicKey !== config.publicKey || String(latestConfig.connectedAt || '') !== config.connectedAt) throw new Error('connection changed')
      } catch { throw new RepoError('اتصال مخزن هنگام دریافت بسته تغییر کرده است؛ دوباره تلاش کنید', 409) }
      if (entitlement) await assertCurrentEntitlement(tx, entitlement, slug, config.publicKey)
      // Signed bytes, rather than editable catalog metadata, decide the installed identity and core requirement.
      if (pkg.manifest.id !== slug || pkg.manifest.version !== latest.version || pkg.manifest.runtime !== latest.runtime || (pkg.manifest.kind === 'theme') !== (product.kind === 'THEME')) throw new RepoError('بستهٔ امضاشده با محصول و نسخهٔ انتخاب‌شده مطابقت ندارد', 502)
      const design = pkg.manifest.design
      if (design?.sectionTarget && design.distribution !== 'repository') throw new RepoError('این قالب بخش برای نصب از ZIP محلی منتشر شده است.', 409)
      if (design?.sectionTarget !== policy?.target || policy && (pkg.manifest.requiresCore || '') !== latest.requiresCore) {
        throw new RepoError('بخش مقصد یا سازگاری بسته با قرارداد امضاشدهٔ مخزن مطابقت ندارد.', 502)
      }
      if (policy && scopedSite !== normalizeSiteHost(await siteBaseUrl(tx))) throw new RepoError('نشانی سایت هنگام دریافت بسته تغییر کرده است؛ دوباره تلاش کنید', 409)
      if (!coreSatisfies(pkg.manifest.requiresCore || '', currentVersion())) throw new RepoError('بستهٔ امضاشده با نسخهٔ فعلی هسته سازگار نیست', 409)
      const row = await tx.setting.findUnique({ where: { key: INSTALLED_KEY } })
      let installed: Record<string, { version: string; installedAt: string }>
      try {
        installed = row ? JSON.parse(row.value) : {}
        if (!installed || typeof installed !== 'object' || Array.isArray(installed) || Object.values(installed).some(value => !value || typeof value !== 'object' || typeof value.version !== 'string' || typeof value.installedAt !== 'string')) throw new Error('invalid receipt')
      } catch { throw new RepoError('سابقهٔ نصب مخزن نامعتبر است؛ پیش از نصب آن را بازیابی کنید', 409) }
      installed[slug] = { version: pkg.manifest.version, installedAt: new Date().toISOString() }
      const value = JSON.stringify(installed)
      await tx.setting.upsert({ where: { key: INSTALLED_KEY }, create: { key: INSTALLED_KEY, value }, update: { value } })
      if (context) {
        if (!current) throw new PackageAuthorityError()
        await auditAdminStrict({ req: context.req, actor: current, action: 'repository.client.install', targetType: 'repository', targetId: slug, metadata: { version: pkg.manifest.version } }, tx)
      }
      if (policy && scopedSite) {
        return {
          claim: sectionReleaseClaim({ slug, version: latest.version, sha256: latest.sha256, size: latest.size, requiresCore: latest.requiresCore, target: policy.target, entitlement: policy.entitlement }),
          signature: policy.signature,
          repository: config.url,
          fingerprint: fingerprintOf(config.publicKey),
          site: scopedSite,
          ...(entitlement ? { licenseId: entitlement.certificate.license } : {}),
        }
      }
    })
    await invalidate('settings:').catch(() => undefined)
    return { version: pkg.manifest.version, upgraded, runtime: pkg.manifest.runtime, kind: pkg.manifest.kind }
  } catch (error) {
    if (error instanceof PackageCompatibilityError) throw new RepoError(error.message, 409)
    if (error instanceof PackageError) throw new RepoError(error.message)
    throw error
  }
}

export type CatalogItem = CatalogProduct
