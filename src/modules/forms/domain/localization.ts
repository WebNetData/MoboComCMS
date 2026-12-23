import { DEFAULT_SETTINGS, publicForm, type FormDefinition } from './forms'
import type { TranslationLocale } from '@/i18n/publication-languages'

export type FormCopy = Record<string, string>
export type CopyEntry = { key: string; source: string; limit: number; manualOnly?: boolean; validation?: boolean }
export const FORM_TRANSLATION_PREFIX = 'forms.translation.'
export const formTranslationPrefix = (id: number) => `${FORM_TRANSLATION_PREFIX}${id}.`
export const localizedFormPath = (locale: TranslationLocale, slug: string) => `/${locale}/forms/${encodeURIComponent(slug)}`

/** Public, human-authored strings only. Values of choices remain the form's canonical option strings. */
export function formCopySource(form: FormDefinition): CopyEntry[] {
  const settings = form.settings ?? DEFAULT_SETTINGS
  const entries: CopyEntry[] = []
  const add = (key: string, source: string | undefined, limit = 2000) => {
    if (source) entries.push({ key, source, limit })
  }
  add('title', form.title, 180)
  add('description', form.description)
  add('success', form.successText)
  add('submit', settings.submitLabel, 100)
  add('closed', settings.closedMessage)
  for (const step of settings.steps) {
    add(`step.${step.id}.title`, step.title, 180)
    add(`step.${step.id}.description`, step.description)
  }
  for (const field of form.fields) {
    if (field.type === 'hidden') continue
    const base = `field.${field.id}`
    if (field.type !== 'paragraph') add(`${base}.label`, field.label, 180)
    add(`${base}.placeholder`, field.placeholder, 300)
    add(`${base}.help`, field.help)
    field.options.forEach((option, index) => add(`${base}.option.${index}`, option, 300))
    field.columns?.forEach((column, index) => add(`${base}.column.${index}`, column, 180))
  }
  return entries
}

export function applyFormCopy(source: FormDefinition, values: FormCopy) {
  const form = publicForm(source)
  const settings = form.settings!
  const value = (key: string, original: string) => values[key] || original
  return {
    form: {
      ...form, title: value('title', form.title), description: value('description', form.description),
      fields: form.fields.map(field => {
        if (field.type === 'hidden') return field
        const base = `field.${field.id}`
        return {
          ...field,
          label: value(`${base}.label`, field.label),
          help: value(`${base}.help`, field.help ?? ''),
          placeholder: value(`${base}.placeholder`, field.placeholder ?? ''),
          columns: field.columns?.map((column, index) => value(`${base}.column.${index}`, column)),
        }
      }),
      settings: {
        ...settings, submitLabel: value('submit', settings.submitLabel), closedMessage: value('closed', settings.closedMessage),
        steps: settings.steps.map(step => ({
          ...step, title: value(`step.${step.id}.title`, step.title), description: value(`step.${step.id}.description`, step.description),
        })),
      },
    },
    copy: values,
  }
}
