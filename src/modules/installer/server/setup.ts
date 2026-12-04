import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync, chmodSync } from 'node:fs'
import { join } from 'node:path'
import bcrypt from 'bcryptjs'
import { db } from '@/platform/database/prisma'
import { probeDatabase } from '@/platform/database/probe'
import { applyMigrations, buildProvider } from '@/platform/database/migrate'
import { extensionCatalog } from '@/extensions/generated/catalog'
import { getPublicExtensionRuntime, saveExtensionState } from '@/extensions/server/state'
import { invalidateSettingsCache, setSetting } from '@/modules/settings/server'
import roles from '../../../../prisma/system-roles.json'
import {
  InstallError, buildPostgresUrl, describeDatabaseUrl, moduleOrder, normalizePostgres, normalizeSiteInput, normalizeSiteUrl, scrubMessage, serializeRuntimeEnv, toHex, weakSecret, worst,
  type Check, type InstallMode,
} from '@/modules/installer/domain/installer'
import { configDirectory, installMode, isSetupMode, lastErrorFile, markInstalled, runtimeEnvFile } from './state'
import { exclusive } from './operation'
import { finishHostSetup, hostSetupEnabled, requireConfiguredNetwork } from './network'

const production = () => process.env.NODE_ENV === 'production'

// ------------------------------------------------------------------ checks

function writable(dir: string): boolean {
  try {
    mkdirSync(dir, { recursive: true })
    const probe = join(dir, `.write-test-${process.pid}`)
    writeFileSync(probe, 'x')
    unlinkSync(probe)
    return true
  } catch { return false }
}

export function environmentChecks(context: { https: boolean }, mode: InstallMode): Check[] {
  const checks: Check[] = []
  const major = Number(process.versions.node.split('.')[0])
  checks.push({ id: 'node', label: 'نسخهٔ Node.js', status: major >= 20 ? 'ok' : 'fail', detail: `Node ${process.versions.node}${major >= 20 ? '' : ' — نسخهٔ ۲۰ یا بالاتر لازم است'}` })
  const provider = buildProvider()
  checks.push({
    id: 'engine', label: 'موتور پایگاه داده',
    status: provider === 'postgresql' || !production() ? (provider === 'unknown' ? 'warn' : 'ok') : 'fail',
    detail: provider === 'postgresql' ? 'PostgreSQL' : provider === 'sqlite' ? (production() ? 'این نسخه با SQLite ساخته شده؛ برای سرور واقعی نسخهٔ PostgreSQL را بسازید (npm run build:postgres)' : 'SQLite (مناسب توسعه و آزمایش)') : 'تشخیص داده نشد',
  })
  const dir = configDirectory()
  checks.push({ id: 'storage', label: 'پوشهٔ ذخیره‌سازی', status: writable(dir) ? 'ok' : 'fail', detail: writable(dir) ? `${dir} قابل نوشتن است` : `${dir} قابل نوشتن نیست؛ دسترسی پوشهٔ storage را برای کاربر برنامه باز کنید` })
  const setup = isSetupMode()
  checks.push({
    id: 'database', label: 'اتصال پایگاه داده',
    status: mode === 'unknown' ? 'fail' : setup ? 'warn' : 'ok',
    detail: mode === 'unknown' ? 'پایگاه داده تنظیم شده اما پاسخ نمی‌دهد؛ آدرس و اجرای سرویس پایگاه داده را بررسی کنید' : setup ? 'هنوز تنظیم نشده؛ در مرحلهٔ بعد وارد می‌کنید' : `متصل${describeDatabaseUrl(process.env.DATABASE_URL || '').where ? ` (${describeDatabaseUrl(process.env.DATABASE_URL || '').where})` : ''}`,
  })
  if (production() && !setup) {
    const weak = ['NEXTAUTH_SECRET', 'INTERNAL_JOBS_SECRET'].filter((key) => weakSecret(process.env[key]))
    if (!/^[0-9a-f]{64}$/i.test(process.env.PANEL_CREDENTIAL_KEY || '')) weak.push('PANEL_CREDENTIAL_KEY')
    checks.push({ id: 'secrets', label: 'کلیدهای امنیتی', status: weak.length ? 'fail' : 'ok', detail: weak.length ? `تنظیم قوی نیست: ${weak.join('، ')}` : 'قوی و تنظیم‌شده' })
  } else if (setup) {
    checks.push({ id: 'secrets', label: 'کلیدهای امنیتی', status: 'ok', detail: 'به‌صورت خودکار و تصادفی ساخته می‌شوند' })
  }
  checks.push({ id: 'https', label: 'اتصال امن (HTTPS)', status: context.https || !production() ? 'ok' : 'warn', detail: context.https ? 'صفحه با HTTPS باز شده است' : production() ? 'برای سرور واقعی باید سایت با HTTPS (گواهی SSL) در دسترس باشد؛ بدون آن ورود کاربران کار نمی‌کند' : 'در حالت توسعه لازم نیست' })
  if (existsSync(lastErrorFile())) {
    let text = ''
    try { text = readFileSync(lastErrorFile(), 'utf8').trim().slice(0, 400) } catch { /* ignore */ }
    if (text) checks.push({ id: 'last-error', label: 'خطای راه‌اندازی قبلی', status: 'warn', detail: text })
  }
  return checks
}

export const checksVerdict = worst

// ------------------------------------------------------------------ database step

export async function testDatabase(input: Record<string, unknown>) {
  if (buildProvider() === 'sqlite' && production()) throw new InstallError('این نسخه با SQLite ساخته شده است؛ برای PostgreSQL نسخهٔ تولید را بسازید')
  const pg = normalizePostgres(input)
  const url = buildPostgresUrl(pg)
  const result = await probeDatabase(url)
  if (!result.ok) throw new InstallError(`اتصال برقرار نشد: ${scrubMessage(result.message, [pg.password, url])}`)
  return { url, pg }
}

function runPreflight(env: Record<string, string>): Promise<string> {
  return new Promise((resolveMessage) => {
    execFile(process.execPath, [join(process.cwd(), 'scripts', 'production-preflight.cjs')], { env: { ...process.env, ...env, NODE_ENV: 'production' }, timeout: 15_000 }, (error, stdout, stderr) => {
      resolveMessage(error ? `${stderr || stdout || 'بررسی تنظیمات ناموفق بود'}`.split('\n').filter((line) => line.includes('[preflight]')).map((line) => line.replace('[preflight]', '').trim()).join('؛ ') || 'بررسی تنظیمات ناموفق بود' : '')
    })
  })
}

/** Saves the connection and generated secrets, then restarts the service so it boots normally (migrations run on start). */
export async function saveDatabase(input: Record<string, unknown>, origin: string) {
  return exclusive(async () => {
    if (!isSetupMode()) throw new InstallError('پایگاه داده از محیط سرور تنظیم شده است و از اینجا تغییر نمی‌کند', 409)
    const { url, pg } = await testDatabase(input)
    const siteUrl = normalizeSiteUrl(input.siteUrl || origin, production())
    if (production() && !siteUrl) throw new InstallError('نشانی عمومی سایت را وارد کنید (با https)')
    const values = {
      DATABASE_URL: url,
      NEXTAUTH_SECRET: toHex(randomBytes(32)),
      INTERNAL_JOBS_SECRET: toHex(randomBytes(32)),
      PANEL_CREDENTIAL_KEY: toHex(randomBytes(32)),
      ...(siteUrl ? { NEXTAUTH_URL: siteUrl } : {}),
    }
    const text = serializeRuntimeEnv(values)
    if (production()) {
      const problem = await runPreflight(values)
      if (problem) throw new InstallError(`تنظیمات برای راه‌اندازی تولید کافی نیست: ${scrubMessage(problem, [pg.password, url])}`)
    }
    mkdirSync(configDirectory(), { recursive: true })
    const temp = `${runtimeEnvFile()}.${process.pid}.tmp`
    writeFileSync(temp, text, { mode: 0o600 })
    renameSync(temp, runtimeEnvFile())
    try { chmodSync(runtimeEnvFile(), 0o600) } catch { /* best effort */ }
    try { unlinkSync(lastErrorFile()) } catch { /* none */ }
    const restart = production() ? 'auto' : 'manual'
    // The response is sent first; the supervisor (Docker or systemd) starts the process again with the saved settings.
    if (restart === 'auto') setTimeout(() => process.exit(0), 1500).unref()
    return { restart, siteUrl }
  })
}

// ------------------------------------------------------------------ schema step

export async function applySchema() {
  return exclusive(async () => {
    if ((await installMode(true)) !== 'needs-schema') throw new InstallError('جدول‌ها از قبل ساخته شده‌اند یا پایگاه داده در دسترس نیست', 409)
    let output = ''
    try { output = await applyMigrations() } catch (error) {
      throw new InstallError(`ساخت جدول‌ها ناموفق بود:\n${scrubMessage(error instanceof Error ? error.message : '', [process.env.DATABASE_URL || ''])}`, 500)
    }
    const mode = await installMode(true)
    return { log: scrubMessage(output, [process.env.DATABASE_URL || '']), mode }
  })
}

// ------------------------------------------------------------------ site and administrator

const installModules = extensionCatalog.filter(module => module.kind === 'module')

export async function moduleCatalog() {
  const runtime = await getPublicExtensionRuntime()
  return installModules.map(module => ({ id: module.id, name: module.name, description: module.description, defaultEnabled: runtime[module.id]?.enabled === true, requires: [...(module.requires || [])] }))
}

export async function installSite(input: Record<string, unknown>) {
  return exclusive(async () => {
    if ((await installMode(true)) !== 'needs-admin') throw new InstallError('نصب قبلاً انجام شده یا هنوز جدول‌ها ساخته نشده‌اند', 409)
    const site = normalizeSiteInput(input, { production: production(), knownModules: installModules.map(module => module.id) })
    await requireConfiguredNetwork(site.siteUrl)
    const warnings: string[] = []

    await db.$transaction(async (tx) => {
      // The database claim also serializes first-owner creation across app instances.
      if (buildProvider() === 'postgresql') await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(18704, 1)')
      if (await tx.user.count({ where: { role: 'ADMIN' } })) throw new InstallError('مدیر سایت قبلاً ساخته شده است', 409)

      await setSetting('brandName', site.siteName, tx)
      if (site.tagline) await setSetting('brandTagline', site.tagline, tx)
      if (site.siteUrl) await setSetting('siteUrl', site.siteUrl, tx)
      const byId = new Map(installModules.map(module => [module.id, module]))
      const requires = Object.fromEntries(installModules.map(module => [module.id, [...(module.requires || [])]]))
      for (const id of moduleOrder(site.modules, requires)) {
        try {
          await saveExtensionState(id, { enabled: site.modules[id] }, { transaction: tx })
        } catch (error) {
          if (error instanceof Error && !('code' in error)) throw new InstallError(`انتخاب «${byId.get(id)?.name || id}» اعمال نشد. وابستگی‌های این امکان را بررسی کنید.`, 409)
          throw error
        }
      }

      for (const role of roles) await tx.role.upsert({ where: { name: role.name }, update: { permissions: role.permissions }, create: role })
      const adminRole = await tx.role.findUnique({ where: { name: 'admin' } })
      const passwordHash = await bcrypt.hash(site.adminPassword, 12)
      const existing = await tx.user.findUnique({ where: { email: site.adminEmail } })
      const data = { passwordHash, name: site.adminName, role: 'ADMIN', roleId: adminRole?.id ?? null, status: 'ACTIVE', profileCompletedAt: new Date() }
      if (existing) await tx.user.update({ where: { id: existing.id }, data })
      else await tx.user.create({ data: { email: site.adminEmail, ...data } })
    }, { timeout: 60_000 })
    markInstalled()
    await invalidateSettingsCache()
    try { await finishHostSetup() } catch { warnings.push('بستن پورت موقت نصب انجام نشد؛ از پنل سرور بررسی کنید. ویزارد نصب بسته شده است.') }
    return { ok: true, warnings, loginUrl: hostSetupEnabled() ? `${site.siteUrl}/login?next=/admin` : '/login?next=/admin' }
  })
}
