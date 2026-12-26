import type { TranslationLocale } from '@/i18n/publication-languages'
import { backgroundPublicationEnabled, backgroundTranslationActor, backgroundTranslationLocales } from '@/modules/content/server/translations/background-authority'
import type { OwnsTranslationClaim } from '@/modules/content/server/translations/generation-claims'
import { auditSystemStrict } from '@/platform/audit/server'
import { db } from '@/platform/database/prisma'
import { FormsError, parseForm } from '../domain/forms'
import { formTranslationPrefix } from '../domain/localization'
import { formTranslationSource } from './localization'
import { generateFormDraft } from './localization-generation'

export const formBackgroundSetting = 'background_form_drafts'
const pageSize = 12

export async function nextFormDraft(locale: TranslationLocale, after: number) {
  const rows = await db.siteForm.findMany({ where: { id: { gt: after }, published: true }, orderBy: { id: 'asc' }, take: pageSize })
  const publicForms = rows.map(row => ({ id: row.id, form: parseForm(row) })).filter(({ form }) => !form.settings?.requireLogin)
  const keys = publicForms.map(({ id }) => formTranslationPrefix(id) + locale)
  const existing = new Set((await db.setting.findMany({ where: { key: { in: keys } }, select: { key: true } })).map(row => row.key))
  const candidate = publicForms.find(({ id }) => !existing.has(formTranslationPrefix(id) + locale))
  return {
    target: candidate ? { id: candidate.id, locale, source: formTranslationSource(candidate.form).source, version: 0 } : null,
    nextAfter: candidate?.id ?? (rows.length === pageSize ? rows[pageSize - 1].id : 0),
  }
}

export async function prepareBackgroundFormDraft(
  target: NonNullable<Awaited<ReturnType<typeof nextFormDraft>>['target']>,
  actorId: number, ownsLease: OwnsTranslationClaim,
) {
  try {
    const publish = await backgroundPublicationEnabled()
    const state = await generateFormDraft(target, {
      background: { publish, ownsLease },
      check: async reader => {
        const [actor, locales, currentMode] = await Promise.all([
          backgroundTranslationActor(reader, formBackgroundSetting), backgroundTranslationLocales(reader, formBackgroundSetting),
          backgroundPublicationEnabled(reader),
        ])
        if (actor?.id !== actorId || !locales.includes(target.locale) || currentMode !== publish) {
          throw new FormsError('مجوز ترجمهٔ پس‌زمینه تغییر کرده است.', 403)
        }
        return actor
      },
      audit: (tx, version, actor, published) => auditSystemStrict({
        actor, action: published ? 'forms.translation.background.publish' : 'forms.translation.background', targetType: 'form', targetId: target.id,
        metadata: { locale: target.locale, version },
      }, tx),
    })
    return state.live ? 'published' : 'draft-created'
  } catch (error) {
    if (error instanceof FormsError && [403, 404, 409, 422].includes(error.status)) return 'skipped'
    throw error
  }
}
