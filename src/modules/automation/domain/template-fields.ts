/** Edited templates must retain each replacement, including repeated placeholders. */
export function sameTemplateFields(source: string, translation: string) {
  const keys = (value: string) => (value.match(/\{[a-z_]{2,30}\}/g) ?? []).sort().join('')
  return Boolean(source) === Boolean(translation) && keys(source) === keys(translation)
}
