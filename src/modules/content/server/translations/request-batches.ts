type TranslationFragment = { id: number; context: string; text: string; apply: (text: string) => boolean }

const batchCharacters = 8_000
const graphemes = new Intl.Segmenter('fa', { granularity: 'grapheme' })
const literalToken = /⟦\d+⟧/g

function splitLongFragment<T extends TranslationFragment>(fragment: T, nextId: () => number): T[] {
  const parts: { text: string; separator: string }[] = []
  let rest = fragment.text
  while (JSON.stringify(rest).length > 7_000) {
    let cut = 3_500
    while (JSON.stringify(rest.slice(0, cut)).length > 7_000) cut = Math.floor(cut * .75)
    cut = graphemes.segment(rest).containing(cut)?.index || cut
    const wordBoundary = rest.slice(0, cut).search(/\s+\S*$/u)
    if (wordBoundary > cut / 2) cut = wordBoundary
    // Keep the entire protected number, link or shortcode token in one segment.
    const open = rest.lastIndexOf('⟦', cut - 1)
    if (open > 0 && rest.indexOf('⟧', open) >= cut) cut = open
    const text = rest.slice(0, cut).trimEnd()
    rest = rest.slice(text.length)
    const remainder = rest.trimStart()
    parts.push({ text, separator: rest.slice(0, rest.length - remainder.length) })
    rest = remainder
  }
  parts.push({ text: rest, separator: '' })
  const applied = new Map<number, string>()
  return parts.map(({ text }, index) => {
    const original = text.match(literalToken) ?? []
    return {
      ...fragment, id: index === 0 ? fragment.id : nextId(), text,
      apply(candidate) {
        const output = candidate.trim()
        const tokens: readonly string[] = output.match(literalToken) ?? []
        if (!output || output.includes('\u0000') || tokens.length !== original.length
          || original.some(value => !tokens.includes(value))) return false
        applied.set(index, output)
        if (applied.size < parts.length) return true
        return fragment.apply(parts.map((part, at) => applied.get(at)! + part.separator).join(''))
      },
    }
  })
}

export function translationBatches<T extends TranslationFragment>(fragments: T[], nextId: number): T[][] | null {
  const batches: T[][] = []
  let batch: T[] = [], size = 0
  const sizeOf = ({ id, context, text }: T) => JSON.stringify({ id, context, text }).length + 1
  const parts = fragments.flatMap(fragment => sizeOf(fragment) >= batchCharacters ? splitLongFragment(fragment, () => nextId++) : [fragment])
  for (const fragment of parts) {
    const length = sizeOf(fragment)
    if (length + 1 > batchCharacters) return null
    if (size + length + 1 > batchCharacters || batch.length >= 100) {
      batches.push(batch)
      batch = []
      size = 0
    }
    batch.push(fragment)
    size += length
  }
  if (batch.length) batches.push(batch)
  if (batches.length > 6) return null
  return batches
}
