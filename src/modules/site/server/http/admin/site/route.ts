import { patchSiteIdentity } from '@/modules/site/server/identity-settings'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import { getSiteConfig } from '@/modules/site/config/store'
import { validateSite } from '@/modules/site/config/validation'
import { bundledThemes, sectionThemeTargets, themeSectionTargets, isSectionThemeId } from '@/themes/registry'
import { getSectionThemeCatalog, resolveAvailableSectionTheme, usesPackagedSectionTheme } from '@/modules/packages/server/section-themes'
import { extensionCatalog } from '@/extensions/generated/catalog'
import { JsonSettingMutationError } from '@/modules/settings/server'
import { siteMenuRevision as revision, updateSiteConfiguration } from '@/modules/navigation/server/assistant-menu'
import { originIsThisSite } from '@/platform/http/origin-policy'
export async function GET(req: NextRequest) {
  if (!await requirePerm(req, 'settings.manage')) return err('دسترسی مجاز نیست', 403)
  const [config, catalog] = await Promise.all([getSiteConfig(), getSectionThemeCatalog()])
  return ok({ config, revision: revision(config), themes: bundledThemes, sectionThemes: sectionThemeTargets.businesses, sectionThemeTargets: catalog })
}
export async function PUT(req: NextRequest) {
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return err('forbidden', 403)
  if (!await requirePerm(req, 'settings.manage')) return err('دسترسی مجاز نیست', 403)
  const raw = await req.text()
  if (raw.length > 250000) return err('حجم تنظیمات بیش از حد مجاز است', 413)
  let value: unknown
  try { value = JSON.parse(raw) } catch { return err('ساختار تنظیمات معتبر نیست') }
  if (!validateSite(value)) return err('تنظیمات، لینک‌ها یا قالب معتبر نیستند')
  const explicitSectionThemes = Object.hasOwn(value, 'sectionThemes')
  const expectedRevision = req.headers.get('if-match') ?? undefined
  if (isSectionThemeId(value.themeId) || value.themes.some(t => isSectionThemeId(t.id) || isSectionThemeId(t.extends))) return err('قالب بخش برای قالب عمومی معتبر نیست')
  if (![...bundledThemes, ...value.themes].some(t => t.id === value.themeId)) return err('قالب انتخابی نصب نشده است')
  if (value.themes.some(t => bundledThemes.some(b => b.id === t.id))) return err('شناسه قالب با قالب داخلی تداخل دارد')
  // Legacy keys are retained for old site documents, but runtime activation is
  // exclusively owned by the extension manager.
  try {
    const saved = await updateSiteConfiguration(req, expectedRevision, current => {
      if (explicitSectionThemes) for (const target of themeSectionTargets) {
        if (value.sectionThemes?.[target] === current.sectionThemes?.[target]) continue
        if (!expectedRevision) throw new JsonSettingMutationError('section revision required')
      }
      // A retired legacy key must not block an unrelated menu edit. Only the
      // exact value already stored may survive; new/changed unknown keys fail.
      if (Object.entries(value.plugins).some(([id, enabled]) => !extensionCatalog.some(p => p.id === id) && (!Object.hasOwn(current.plugins, id) || current.plugins[id] !== enabled))) throw new JsonSettingMutationError('invalid plugin')
      if (explicitSectionThemes && expectedRevision) return value
      const { sectionThemes: _assignment, ...legacyConfig } = value
      return current.sectionThemes === undefined ? legacyConfig : { ...legacyConfig, sectionThemes: current.sectionThemes }
    }, async (tx, next, current) => {
      if (await usesPackagedSectionTheme(next, tx)) throw new JsonSettingMutationError('section theme is not unified')
      if (!explicitSectionThemes) return
      for (const target of themeSectionTargets) {
        if (next.sectionThemes?.[target] && next.sectionThemes[target] !== current.sectionThemes?.[target]
            && !await resolveAvailableSectionTheme(next, target, tx)) throw new JsonSettingMutationError('invalid section theme')
      }
    })
    return ok({ saved: true, revision: revision(saved) })
  } catch (error) {
    if (error instanceof JsonSettingMutationError && error.message === 'section revision required') return err('نسخهٔ تنظیمات لازم است', 428)
    if (error instanceof JsonSettingMutationError && error.message === 'invalid section theme') return err('قالب بخش معتبر نیست')
    if (error instanceof JsonSettingMutationError && error.message === 'section theme is not unified') return err('قالب بخش برای قالب عمومی معتبر نیست')
    if (error instanceof JsonSettingMutationError && error.message === 'invalid plugin') return err('افزونه در پروژه ثبت نشده است')
    if (error instanceof JsonSettingMutationError && error.message === 'forbidden') return err('دسترسی مجاز نیست', 403)
    if (error instanceof JsonSettingMutationError || (error instanceof Error && error.message.includes('invalid stored'))) return err('تنظیمات تغییر کرده یا نیاز به بررسی دارد؛ صفحه را تازه‌سازی کنید و دوباره ذخیره کنید', 409)
    console.error('[site.update]', error)
    return err('ذخیره نشد؛ دوباره تلاش کنید', 500)
  }
}

export async function PATCH(req: NextRequest) {
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return err('forbidden', 403)
  if (!await requirePerm(req, 'settings.manage')) return err('دسترسی مجاز نیست', 403)
  try { const input = await readJsonObject(req, 25000); return ok(await patchSiteIdentity(req, input.changes)) }
  catch (e) { if (e instanceof JsonBodyError) return err(e.message, e.status); if (e instanceof JsonSettingMutationError && e.message.startsWith('invalid identity')) return err('نشانی آیکون، نام یا کد رنگ معتبر نیست؛ اطلاعات واردشده را بررسی کنید', 422); if (e instanceof JsonSettingMutationError) return err(e.message === 'forbidden' ? 'دسترسی مجاز نیست' : 'تنظیمات تغییر کرده یا معتبر نیست؛ صفحه را تازه کنید و داده‌ها را بررسی کنید', e.message === 'forbidden' ? 403 : 409); return err('هویت ذخیره نشد؛ تنظیمات قبلی حفظ شد', 503) }
}
