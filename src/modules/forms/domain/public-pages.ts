import type { FormField, FormSettings } from './forms'

/** Group visible fields exactly as the public renderer does. */
export function publicFormPages(shown: FormField[], steps: FormSettings['steps'], conversational: boolean) {
  if (conversational) {
    const pages: FormField[][] = []
    let waiting: FormField[] = []
    for (const field of shown) {
      if (field.type === 'hidden') continue
      waiting.push(field)
      if (field.type !== 'heading' && field.type !== 'paragraph') {
        pages.push(waiting)
        waiting = []
      }
    }
    if (waiting.length) {
      if (pages.length) pages[pages.length - 1].push(...waiting)
      else pages.push(waiting)
    }
    return pages.length ? pages : [[]]
  }
  return steps.length ? steps.map(step => shown.filter(field => (field.step || steps[0].id) === step.id)) : [shown]
}
