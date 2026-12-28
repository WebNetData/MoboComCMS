/** A colour advanced style may hold: a hex code or a kit colour. */
export const KIT_REF = /^kit:c[1-8]$/
/** The CSS for a stored colour: a kit colour falls back to the accent when its slot is empty. */
export const colorValue = (value: string) => (KIT_REF.test(value) ? `var(--bk-${value.slice(4)}, var(--primary))` : value)
