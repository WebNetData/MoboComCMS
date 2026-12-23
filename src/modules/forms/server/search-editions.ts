import { Prisma, type SiteForm } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { FORM_SLUG } from '../domain/embed'
import { parseForm } from '../domain/forms'
import { FORM_TRANSLATION_PREFIX } from '../domain/localization'
import { formsAvailable } from './availability'
import { currentFormPath, formCopyHash, readFormTranslation } from './localization'
import { publiclySearchableForm } from './search-forms'

/** Source rows for the edition search. Stored settings from older installs can be malformed. */
export function formEditionCandidates(locale: TranslationLocale, now: Date) {
  const suffix = '.' + locale
  const key = Prisma.sql`${FORM_TRANSLATION_PREFIX} || form.id::text || ${suffix}`
  return Prisma.sql`
    SELECT 'form' AS source, 'form' AS type, form.id,
      coalesce(nullif(copy.live #>> '{values,title}', ''), form.title) AS title,
      coalesce(nullif(copy.live #>> '{values,description}', ''), form.description) AS summary,
      '' AS body, published.at AS published
    FROM "SiteForm" AS form
    JOIN "Setting" AS translation ON translation.key = ${key}
    CROSS JOIN LATERAL (
      SELECT CASE WHEN pg_input_is_valid(translation.value, 'jsonb') THEN (translation.value::jsonb) -> 'live' END AS live,
        CASE WHEN pg_input_is_valid(form.settings, 'jsonb') THEN form.settings::jsonb END AS settings
    ) AS copy
    CROSS JOIN LATERAL (
      SELECT CASE WHEN copy.live ->> 'publishedAt' IS NULL THEN form."updatedAt"
        WHEN pg_input_is_valid(copy.live ->> 'publishedAt', 'timestamptz')
        THEN timezone('UTC', (copy.live ->> 'publishedAt')::timestamptz) END AS at
    ) AS published
    WHERE form.published = true AND jsonb_typeof(copy.live -> 'values') = 'object'
      AND jsonb_typeof(copy.settings) = 'object'
      AND copy.settings -> 'requireLogin' IS DISTINCT FROM 'true'::jsonb
      AND copy.settings #> '{payment,enabled}' IS DISTINCT FROM 'true'::jsonb
      AND published.at <= ${now.toISOString()}::timestamp
  `
}

/** Recheck the live snapshot and all public access rules before returning any result text. */
export async function formEditionSearchCards(locale: TranslationLocale, ids: number[]) {
  if (!ids.length || !await formsAvailable()) return []
  const rows = await db.$queryRaw<(Pick<SiteForm,
    'id' | 'slug' | 'title' | 'description' | 'settings' | 'fields' | 'successText' | 'published' | 'updatedAt'
  > & { translation: string })[]>`
    SELECT form.id, form.slug, form.title, form.description, form.settings, form.fields,
      form."successText", form.published, form."updatedAt", translation.value AS translation
    FROM "SiteForm" AS form
    JOIN "Setting" AS translation ON translation.key = ${FORM_TRANSLATION_PREFIX} || form.id::text || ${'.' + locale}
    WHERE form.published = true AND form.id IN (${Prisma.join(ids)})
  `
  return rows.flatMap(row => {
    if (!FORM_SLUG.test(row.slug) || !publiclySearchableForm(row.settings)) return []
    const live = readFormTranslation(row.translation).live
    if (!live || !live.values || typeof live.values !== 'object' || Array.isArray(live.values)) return []
    try {
      if (live.source !== formCopyHash(parseForm(row))) return []
    } catch { return [] }
    const publishedAt = live.publishedAt == null ? row.updatedAt : new Date(live.publishedAt)
    if (!Number.isFinite(publishedAt.getTime())) return []
    const title = typeof live.values.title === 'string' && live.values.title ? live.values.title : row.title
    const summary = typeof live.values.description === 'string' && live.values.description ? live.values.description : row.description
    return [{ type: 'form' as const, sourceId: row.id, title, summary, body: '', cover: '', path: currentFormPath(locale, row.slug), publishedAt }]
  })
}
