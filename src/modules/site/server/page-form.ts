import type { TranslationLocale } from '@/i18n/publication-languages'
import { publicForm } from '@/modules/forms/domain/forms'
import { formPublication } from '@/modules/forms/server/localization'
import { publicFormBySlug } from '@/modules/forms/server/service'
import type { PageLayout } from './page-layout'

export async function attachedPageForm(layout: PageLayout, locale?: TranslationLocale) {
  if (!layout.formSlug || (layout.companyPanel !== 'none' && layout.companyPanel !== 'contact')) return null
  const published = await publicFormBySlug(layout.formSlug)
  if (!published) return null
  const edition = locale ? await formPublication(published.form, locale) : null
  return {
    form: edition?.form ?? publicForm(published.form),
    state: published.state,
    translatedCopy: edition?.copy ?? undefined,
    translationLocale: edition?.copy ? locale : undefined,
  }
}

export type AttachedPageForm = NonNullable<Awaited<ReturnType<typeof attachedPageForm>>>
