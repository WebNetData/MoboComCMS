import { NextRequest } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { requirePerm } from '@/modules/identity/server/access'
import { actorHasFullAccess } from '@/modules/identity/server/staff-guard'
import { backgroundDraftSettings, bindBackgroundTranslation } from '@/modules/content/server/translations/background-authority'
import { editionLanguages } from '@/i18n/publication-languages'
import { getExtensionState } from '@/extensions/server/state'
import { listExtensionAdminState, saveExtensionState } from '@/extensions/server/state'
import { saveBusinessSettings } from '@/modules/businesses/server/businesses'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { auditAdminStrict } from '@/platform/audit/server'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'

export async function GET(req: NextRequest) {
  if (!await requirePerm(req, 'settings.manage')) return err('forbidden', 403)
  return ok({ extensions: await listExtensionAdminState() })
}

export async function PATCH(req: NextRequest) {
  if (!req.headers.get('origin') || !originIsThisSite(req.headers.get('origin'), req.headers.get('host') || req.nextUrl.host)) return err('forbidden', 403)
  const admin = await requirePerm(req, 'settings.manage')
  if (!admin) return err('forbidden', 403)
  try {
    const body = await readJsonObject(req, 64000)
    const id = String(body.id || '')
    if (!id) return err('extension id is required')
    const input = { enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined, settings: body.settings && typeof body.settings === 'object' && !Array.isArray(body.settings) ? body.settings as Record<string, unknown> : undefined }
    const draftSettings = id === 'publication-languages' ? backgroundDraftSettings : []
    if (draftSettings.some(setting => input.settings?.[setting] === true) && !actorHasFullAccess(admin)) return err('فعال‌سازی ترجمهٔ پس‌زمینه به دسترسی مدیر کامل نیاز دارد.', 403)
    if (id === 'publication-languages' && input.settings?.background_publish === true) {
      const current = await getExtensionState(id)
      const languages = input.settings.languages ?? current.settings.languages
      const previous = languages === 'inherit' || languages == null ? (await getExtensionState('google-translate')).settings.languages : undefined
      input.settings.languages = editionLanguages(languages, previous).join(',')
    }
    const state = id === 'businesses' ? await saveBusinessSettings(req, admin, input) : await saveExtensionState(id, input, { beforeCommit: async (tx, before, after) => {
      const current = await requirePerm(req, 'settings.manage', tx)
      if (!current || current.id !== admin.id) throw new Error('دسترسی مدیریت تغییر کرده است')
      if (id === 'publication-languages' && after.enabled && after.settings.background_publish === true) {
        if (!actorHasFullAccess(current)) throw new Error('مدیریت انتشار خودکار فقط برای مدیر کامل مجاز است.')
        if (after.settings.languages === 'inherit' || !after.settings.languages) throw new Error('ابتدا زبان‌های مستقل سایت را انتخاب کنید.')
      }
      for (const setting of draftSettings) {
        const requested = input.settings?.[setting]
        if (typeof requested !== 'boolean' && input.enabled !== false && !(after.enabled && !before.enabled && after.settings[setting] === true)) continue
        const bound = await bindBackgroundTranslation(tx, req, current, after.settings[setting] === true && after.enabled, setting)
        if (bound === false) throw new Error('برای فعال‌سازی، با حساب مدیر کامل دوباره وارد شوید.')
      }
      await auditAdminStrict({ req, actor: current, action: 'extensions.configure', targetType: 'extension', targetId: id, metadata: { beforeEnabled: before.enabled, requestedEnabled: after.enabled, settingKeys: Object.keys(input.settings || {}) } }, tx)
    } })
    return ok({ saved: true, state })
  } catch (error) { return err(error instanceof Error ? error.message : 'invalid extension state', error instanceof JsonBodyError ? error.status : 400) }
}
