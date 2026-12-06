export type ComparisonLine = { text: string; changed: boolean }

const MAX_EXCERPT = 20_000
const MAX_LINES = 400

function commonPrefix(previous: string, current: string) {
  let at = 0
  while (at < previous.length && at < current.length && previous[at] === current[at]) at++
  return at
}

function visibleLines(value: string | null, start: number) {
  if (value === null) return { lines: [], excerpt: false }
  const visible = value.slice(start, start + MAX_EXCERPT)
  const chunks = visible.match(/[^\n]*\n|[^\n]+$/g) ?? []
  return {
    lines: chunks.slice(0, MAX_LINES).map(text => ({ text, changed: true })),
    excerpt: start > 0 || value.length > start + MAX_EXCERPT || chunks.length > MAX_LINES,
  }
}

/** Use the longest common line sequence to keep independent changes separate. */
export function comparePackageText(previous: string | null, current: string | null) {
  const prefix = previous !== null && current !== null && previous !== current ? commonPrefix(previous, current) : 0
  const context = Math.max(0, prefix - 300)
  const lineStart = context && previous ? previous.lastIndexOf('\n', context - 1) + 1 : 0
  const start = context - lineStart < 1_000 ? lineStart : context
  const before = visibleLines(previous, start)
  const after = visibleLines(current, start)
  const left = before.lines
  const right = after.lines
  const columns = right.length + 1
  const matches = new Uint16Array((left.length + 1) * columns)

  for (let row = left.length - 1; row >= 0; row--) {
    for (let column = right.length - 1; column >= 0; column--) {
      const index = row * columns + column
      matches[index] = left[row].text === right[column].text
        ? 1 + matches[index + columns + 1]
        : Math.max(matches[index + 1], matches[index + columns])
    }
  }
  let row = 0
  let column = 0
  while (row < left.length && column < right.length) {
    if (left[row].text === right[column].text) {
      left[row].changed = false
      right[column].changed = false
      row++
      column++
    } else if (matches[row * columns + column + 1] > matches[(row + 1) * columns + column]) column++
    else row++
  }

  return { before, after }
}
