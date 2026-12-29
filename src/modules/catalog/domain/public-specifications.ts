type SpecificationField = { key: string; label: string; labelEn: string; variant: boolean }

/** Only populated public specifications from the current category group.
 * Legacy keys, variant axes and malformed stored values stay out of page templates.
 */
export function publicSpecifications(fields: readonly SpecificationField[], source: unknown, isFa: boolean) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return []
  const values = source as Record<string, unknown>
  return fields.flatMap(field => {
    if (field.variant || !Object.hasOwn(values, field.key)) return []
    const value = values[field.key]
    if (typeof value !== 'string' || !value.trim()) return []
    return [{ key: field.key, label: isFa ? field.label : field.labelEn || field.label, value: value.trim() }]
  })
}
