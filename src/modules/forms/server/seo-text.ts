import { db } from '@/platform/database/prisma'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { FORM_SLUG } from '../domain/embed'
import { formState, parseForm, publicForm } from '../domain/forms'
import { publicFormSeoText } from '../domain/seo-text'
import { formsAvailable } from './availability'
import { currentFormPath, formPublication } from './localization'

const windowSize = 24

/** Body inventory of indexable public forms and their current published editions. */
export async function publishedFormSeoWindow(locale: TranslationLocale | null, after: number, signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (!await formsAvailable()) return { sources: [], next: null, unavailable: [] }
  const rows = await db.siteForm.findMany({ where: { published: true, id: { gt: after } },
    select: { id: true, slug: true, title: true, description: true, fields: true, published: true, successText: true, settings: true },
    orderBy: { id: 'asc' }, take: windowSize + 1 })
  const window = rows.slice(0, windowSize)
  const unavailable: string[] = []
  const sources = await Promise.all(window.map(async row => {
    signal?.throwIfAborted()
    if (!FORM_SLUG.test(row.slug)) return null
    const path = currentFormPath(locale, row.slug)
    let original
    try { original = parseForm(row) } catch { unavailable.push(path); return null }
    const settings = original.settings
    if (!settings || settings.requireLogin) return null
    let display
    try { display = locale ? await formPublication(original, locale) : { form: publicForm(original), copy: null } }
    catch (error) {
      if (!(error instanceof TypeError)) throw error
      unavailable.push(path)
      return null
    }
    if (locale && !display.copy) return null
    const count = settings.maxSubmissions ? await db.formSubmission.count({ where: { formId: row.id, status: { not: 'SPAM' } } }) : 0
    try {
      const content = publicFormSeoText(display.form, formState(settings, count), display.copy)
      return { kind: 'form' as const, path, title: display.form.title, content }
    } catch { unavailable.push(path); return null }
  }))
  return { sources: sources.filter(row => row !== null), next: rows.length > windowSize ? window[window.length - 1].id : null, unavailable }
}
