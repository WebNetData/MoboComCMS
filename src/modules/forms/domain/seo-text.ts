import { DEFAULT_SETTINGS, visibleFields, type FormDefinition, type FormState } from './forms'
import type { FormCopy } from './localization'
import { publicFormPages } from './public-pages'

/** Authored text visible on first render, with literal markup kept as text. */
export function publicFormSeoText(form: FormDefinition, state: FormState, copy?: FormCopy | null) {
  const settings = form.settings ?? DEFAULT_SETTINGS
  const parts: (string | undefined)[] = [form.description]
  if (state !== 'open') {
    parts.push(settings.closedMessage)
  } else {
    const conversational = settings.style.layout === 'conversational'
    const pages = publicFormPages(visibleFields(form.fields, {}), settings.steps, conversational)
    if (!conversational) {
      if (settings.steps.length > 1) parts.push(...settings.steps.map(step => step.title))
      parts.push(settings.steps[0]?.description)
    }
    for (const field of pages[0]) {
      if (field.type === 'hidden') continue
      if (field.type !== 'paragraph') parts.push(field.type === 'checkbox' ? field.placeholder || field.label : field.label)
      if (field.type !== 'heading' && field.type !== 'total') parts.push(field.help)
      if (['select', 'radio', 'checkboxes'].includes(field.type)) {
        parts.push(...field.options.map((option, index) => copy?.[`field.${field.id}.option.${index}`] ?? option))
      }
    }
    if (pages.length === 1) parts.push(settings.submitLabel)
  }
  return parts.filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
    .map(value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')).join(' ')
}
