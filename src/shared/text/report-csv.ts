/** CSV for trusted integer metrics and untrusted text opened in spreadsheets. */
export function reportCsv(headers: readonly string[], rows: readonly (readonly (number | string | null)[])[]) {
  const cell = (value: string | number | null) => {
    const text = String(value ?? '')
    if (/^-?\d+$/.test(text)) return text
    const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  return [headers, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n'
}
