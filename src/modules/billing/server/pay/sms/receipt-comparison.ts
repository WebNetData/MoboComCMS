import { createHash } from 'node:crypto'
import { forwardedSmsIdentity } from '@/modules/billing/domain/pay-sms-source'

// Rejected Forwarder rows retain the legacy normalized digest. Check a bounded
// set of encodings of the supplied sample. Never pass a candidate to intake.
export function compareRejectedSms(sourceId: string, bank: string, sample: string, digest: string) {
  const same = (text: string) => text.length <= 4096 &&
    createHash('sha256').update(forwardedSmsIdentity(sourceId, bank, text)).digest('hex') === digest
  if (same(sample)) return 'WIRE_SAME'
  if (same('{msg}')) return 'WIRE_PLACEHOLDER'
  const lines = sample.trim().split(/\r\n?|\n/)
  if (lines.length > 1 && lines.length <= 16) {
    if (same(lines.join(''))) return 'WIRE_JOINED'
    for (const sep of ['\\n', '\\r\\n', '\\\\n', '\\\\r\\\\n', '\\u000a', '\\u000A', '\\ ', '<br>', '<br/>', '<br />', '\u200c', '\u200f', '\u200e',
      '%0A', '%0D%0A', '%0a', '%0d%0a', '&#10;', '&#13;&#10;', '\\u2028', '\\u2029', '\\u200e', '\\u200f']) {
      if (same(lines.join(sep))) return 'WIRE_BREAKS'
    }
    for (const sep of [' | ', '|', ' - ', ' + ', '+', '/', ' / ', ', ', ',', ';', '،']) {
      if (same(lines.join(sep))) return 'WIRE_SEPARATOR'
    }
  }
  if (same(JSON.stringify(sample)) || same('"' + sample + '"') || same("'" + sample + "'")) return 'WIRE_QUOTES'
  if (same(encodeURIComponent(sample.toWellFormed()))) return 'WIRE_ENCODED'
  return 'WIRE_DIFFERENT'
}
