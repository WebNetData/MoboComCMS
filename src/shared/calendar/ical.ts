export const compact = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z')
export const escapeText = (value: string) => value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[\\,;]/g, '\\$&')
export function fold(line: string) {
  let out = '',
    bytes = 0
  const encoder = new TextEncoder()
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > 75) {
      out += '\r\n '
      bytes = 1
    }
    out += char
    bytes += size
  }
  return out
}
