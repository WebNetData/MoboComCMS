import { siteEditions } from '@/modules/content/server/translations/editions'
import { FORM_SLUG } from '@/modules/forms/domain/embed'
import { parseForm, parseStoredFormSettings } from '@/modules/forms/domain/forms'
import { formTranslationPrefix, localizedFormPath } from '@/modules/forms/domain/localization'
import { validationTemplateMatches } from '@/modules/forms/domain/validation-copy'
import { db } from '@/platform/database/prisma'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { formsAvailable } from './availability'
import { currentFormPath, formCopyHash, formTranslationSource, readFormTranslation } from './localization'

const batchSize = 250
const publicForms = { published: true } as const
const select = { id: true, slug: true, title: true, description: true, fields: true, published: true, successText: true, settings: true, updatedAt: true } as const
type SitemapForm = Awaited<ReturnType<typeof findForms>>[number]

const findForms = (after: number, through?: number, take = batchSize) => db.siteForm.findMany({
  where: { ...publicForms, id: { gt: after, lte: through } }, select,
  orderBy: { id: 'asc' }, take,
})

async function publicFormTranslations(rows: SitemapForm[], codes: readonly TranslationLocale[]) {
  const publicRows = rows.flatMap(row => {
    if (!FORM_SLUG.test(row.slug)) return []
    const form = parseForm(row)
    return form.settings?.requireLogin ? [] : [{ row, form, source: formCopyHash(form) }]
  })
  if (!publicRows.length) return []
  const keys = publicRows.flatMap(({ row }) => codes.map(code => formTranslationPrefix(row.id) + code))
  const snapshots = new Map(
    (await db.setting.findMany({ where: { key: { in: keys } }, select: { key: true, value: true } }))
      .map(row => [row.key, readFormTranslation(row.value)]),
  )
  return publicRows.map(entry => ({ ...entry, snapshots }))
}

async function indexedForms(rows: SitemapForm[], codes: readonly TranslationLocale[]) {
  return (await publicFormTranslations(rows, codes)).flatMap(({ row, source, snapshots }) => {
    const prefix = formTranslationPrefix(row.id)
    const entries = codes.flatMap(code => {
      const live = snapshots.get(prefix + code)?.live
      if (!live || live.source !== source) return []
      const published = live.publishedAt ? Date.parse(live.publishedAt) : NaN
      return [{
        locale: code, path: localizedFormPath(code, row.slug),
        title: live.values?.title || row.title, summary: live.values?.description || row.description,
        updatedAt: Number.isFinite(published) ? new Date(Math.max(published, row.updatedAt.getTime())) : row.updatedAt,
      }]
    })
    const links = Object.fromEntries(entries.map(entry => [entry.locale, entry.path]))
    return entries.map(entry => ({ ...entry, id: row.id, defaultPath: currentFormPath(null, row.slug), links }))
  })
}

export async function formTranslationCoverage(after: number, codes: readonly TranslationLocale[], scope: 'forms' | 'validation' = 'forms') {
  const limit = 100
  const rows = await findForms(after, undefined, limit + 1)
  const forms = await publicFormTranslations(rows.slice(0, limit), codes)
  const nextAfter = rows.length > limit ? rows[limit - 1].id : null
  if (scope === 'validation') {
    const sources = forms.map(entry => ({ ...entry, messages: formTranslationSource(entry.form).entries.filter(item => item.validation) }))
    const total = sources.reduce((sum, entry) => sum + entry.messages.length, 0)
    const counts = codes.map(code => {
      const count = { code, live: 0, stale: 0, unpublished: 0, missing: 0, incomplete: 0 }
      for (const { row, source, snapshots, messages } of sources) {
        const state = snapshots.get(formTranslationPrefix(row.id) + code)
        for (const entry of messages) {
          const live = state?.live?.values[entry.key]
          const draft = state?.draft?.values[entry.key]
          if (live?.trim() && validationTemplateMatches(entry.source, live)) {
            if (state?.live?.source === source) count.live++
            else count.stale++
          } else if (draft?.trim() && validationTemplateMatches(entry.source, draft)) count.unpublished++
          else count.missing++
        }
      }
      return count
    })
    return { counts, total, nextAfter }
  }
  const counts = codes.map(code => {
    const count = { code, live: 0, stale: 0, unpublished: 0, missing: 0, incomplete: 0 }
    for (const { row, source, snapshots } of forms) {
      const state = snapshots.get(formTranslationPrefix(row.id) + code)
      if (state?.live) {
        if (state.live.source === source) count.live++
        else count.stale++
      } else if (state?.draft) count.unpublished++
      else count.missing++
    }
    return count
  })
  return { counts, total: forms.length, nextAfter }
}

async function eligibleLocales(locale: TranslationLocale) {
  if (!await formsAvailable()) return []
  const { codes } = await siteEditions()
  return codes.includes(locale) ? codes : []
}

export async function formSitemapRows(locale: TranslationLocale, after: number, through: number) {
  const codes = await eligibleLocales(locale)
  if (!codes.length) return []
  return (await indexedForms(await findForms(after, through), codes)).filter(entry => entry.locale === locale)
}

export async function originalFormSitemapRows(limit: number) {
  if (!await formsAvailable()) return []
  const rows = await db.siteForm.findMany({
    where: publicForms, select: { slug: true, settings: true, updatedAt: true },
    orderBy: { id: 'asc' }, take: limit,
  })
  return rows.flatMap(({ slug, settings, updatedAt }) =>
    FORM_SLUG.test(slug) && !parseStoredFormSettings(settings).requireLogin
      ? [{ path: currentFormPath(null, slug), updatedAt }] : [],
  )
}

/** Advance over stored public forms, including forms outside the sitemap export limit. */
export async function nextOriginalFormSitemapRow(after: number) {
  if (!await formsAvailable()) return null
  let cursor = after
  for (;;) {
    const rows = await db.siteForm.findMany({ where: { ...publicForms, id: { gt: cursor } },
      select: { id: true, slug: true, settings: true }, orderBy: { id: 'asc' }, take: batchSize })
    const row = rows.find(row => FORM_SLUG.test(row.slug) && !parseStoredFormSettings(row.settings).requireLogin)
    if (row) return { id: row.id, path: currentFormPath(null, row.slug) }
    if (rows.length < batchSize) return null
    cursor = rows[rows.length - 1].id
  }
}

export async function sampleFormSitemapRows(locale: TranslationLocale, limit: number, after = 0) {
  const codes = await eligibleLocales(locale)
  if (!codes.length) return { entries: [], next: null }
  const take = Math.max(1, Math.min(batchSize - 1, limit))
  const rows = await findForms(after, undefined, take + 1)
  const entries = (await indexedForms(rows.slice(0, take), codes)).filter(entry => entry.locale === locale)
  return { entries, next: rows.length > take ? rows[take - 1].id : null }
}

export async function nextFormSitemapId(locale: TranslationLocale, after: number) {
  const codes = await eligibleLocales(locale)
  if (!codes.length) return null
  let cursor = after
  for (;;) {
    const rows = await findForms(cursor)
    const [first] = await indexedForms(rows, [locale])
    if (first) return first.id
    if (rows.length < batchSize) return null
    cursor = rows[rows.length - 1].id
  }
}

export async function formSitemapLocales() {
  if (!await formsAvailable()) return []
  const { codes } = await siteEditions()
  const pending = new Set(codes)
  let cursor = 0
  while (pending.size) {
    const rows = await findForms(cursor)
    for (const entry of await indexedForms(rows, [...pending])) pending.delete(entry.locale)
    if (rows.length < batchSize) break
    cursor = rows[rows.length - 1].id
  }
  return codes.filter(code => !pending.has(code))
}
