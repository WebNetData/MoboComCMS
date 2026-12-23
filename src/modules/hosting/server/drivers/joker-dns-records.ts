import { isIP } from 'node:net'
import { domainToASCII } from 'node:url'
import { DNS_RECORD_TYPES, type DnsRecordChange, type DnsRecordObservation, type DnsValue } from '../../domain/dns-records'

const ownerLabel = /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/
const hostLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const regularTypes = new Set<string>([...DNS_RECORD_TYPES, 'NS', 'SOA', 'SRV', 'CAA', 'NAPTR', 'PTR'])
const specialTypes = new Set(['DYNA', 'DYNAAAA', 'DNAME', 'URL', 'FRAME', 'MAILFW', 'SVC', 'SVCB', 'HTTPS'])

type ObservedRecord = DnsValue & { ttl: number }

function zoneOwner(label: string, name: string): string | null {
  const owner = label.toLowerCase()
  if (owner === '@') return name
  if (owner.endsWith('.') || owner === name || owner.endsWith(`.${name}`)) return null
  const labels = owner.split('.')
  if (labels[0] === '*') labels.shift()
  if (owner.length + name.length + 1 > 253 || labels.some(part => !ownerLabel.test(part))) return null
  return `${owner}.${name}`
}

function observedRecord(fields: string, type: DnsRecordChange['type']): ObservedRecord | null {
  // With defaults requested, Joker includes the TTL. The optional time window must be unrestricted.
  const match = /^(\d{1,5})[ \t]+(?:"([^"\\]*)"|([^\s"\\]+))[ \t]+(\d{1,10})(?:[ \t]+(\d+)[ \t]+(\d+))?$/.exec(fields)
  if (!match) return null
  const [, priorityField, quoted, bare, ttlField, from, to] = match
  const priority = Number(priorityField)
  const ttl = Number(ttlField)
  if (priority > 65535 || (type !== 'MX' && priority !== 0) || ttl < 60 || ttl > 2147483647) return null
  if (from !== undefined && (!/^0+$/.test(from) || !/^0+$/.test(to))) return null

  // Joker requires TXT quoting. Escapes are undocumented for TXT and are rejected above.
  if (type === 'TXT') return quoted === undefined || /[\p{Cc}\p{Cf}]/u.test(quoted) || Buffer.byteLength(quoted) > 255
    ? null : { value: quoted, ttl }
  const target = quoted ?? bare
  if (type === 'A' || type === 'AAAA') {
    // Node accepts IPv6 scope IDs, which cannot appear in an AAAA record.
    if (target.includes('%') || isIP(target) !== (type === 'A' ? 4 : 6)) return null
    const value = type === 'AAAA' ? new URL(`http://[${target}]`).hostname.slice(1, -1) : target
    return { value, ttl }
  }

  if (type === 'MX' && target === '.' && priority === 0) return { value: '.', priority, ttl }
  // Use the same IDNA and fully-qualified target representation as the request validator.
  if (/[\s/:@?#%]/.test(target)) return null
  const host = domainToASCII(target.replace(/\.$/, '')).toLowerCase()
  const labels = host.split('.')
  if (host.length > 253 || labels.length < 2 || labels.some(label => !hostLabel.test(label)) || isIP(host)) return null
  const value = `${host}.`
  return type === 'MX' ? { value, priority, ttl } : { value, ttl }
}

function relevantEffect(type: string, requested: DnsRecordChange['type']): boolean {
  if (type === requested || type === 'CNAME' || type === 'DNAME') return true
  if (requested === 'CNAME') return true
  if (requested === 'MX') return type === 'MAILFW'
  if (requested === 'A' || requested === 'AAAA') {
    return type === (requested === 'A' ? 'DYNA' : 'DYNAAAA') || ['URL', 'FRAME', 'SVC', 'SVCB', 'HTTPS'].includes(type)
  }
  return false
}

export function compareJokerDnsRecordZone(zone: string, name: string, change: DnsRecordChange): DnsRecordObservation['status'] {
  const { operation, expected, proposed } = change
  const validChange = (operation === 'add' && !expected && proposed)
    || (operation === 'remove' && expected && !proposed)
    || (operation === 'replace' && expected && proposed)
  if (!validChange) return 'unavailable'

  const domain = name.toLowerCase().replace(/\.$/, '')
  const requested = zoneOwner(change.label, domain)
  if (!requested) return 'unavailable'

  const records: ObservedRecord[] = []
  let someRecords = false
  let conflictingWithCname = false
  let dynDnsDirective = false

  for (const line of zone.split(/\r\n|\n|\r/)) {
    const row = line.trim()
    if (!row) continue
    if (row.startsWith('$')) {
      // This directive can contain credentials. It is never returned or logged.
      if (dynDnsDirective || !/^\$dyndns=(?:yes:[^:\s]+:[^:\s]+|no(?::[^:\s]+:[^:\s]+)?)$/.test(row)) return 'unavailable'
      dynDnsDirective = true
      continue
    }

    const fields = /^(\S+)[ \t]+(\S+)(?:[ \t]+(.+))?$/.exec(row)
    if (!fields) return 'unavailable'
    const [, label, rawType, data = ''] = fields
    const owner = zoneOwner(label, domain)
    if (!owner) return 'unavailable'
    const type = rawType.toUpperCase()
    const known = regularTypes.has(type) || specialTypes.has(type)
    const exact = owner === requested
    const wildcard = owner.startsWith('*.') && requested.endsWith(owner.slice(1))
    const ancestor = requested.endsWith(`.${owner}`)

    if (exact || wildcard || ancestor) {
      if (!known || (type === 'NS' && owner !== domain) || (type === 'DNAME' && !exact)) return 'unavailable'
    }
    if (ancestor && type === 'CNAME') return 'unavailable'
    if (type === 'MAILFW' && requested === domain && change.type === 'MX') return 'unavailable'
    if (wildcard && relevantEffect(type, change.type)) return 'unavailable'
    if (exact && type !== change.type) {
      if (change.type === 'CNAME' && regularTypes.has(type)) conflictingWithCname = true
      else if (relevantEffect(type, change.type)) return 'unavailable'
    }

    if (exact && type === change.type) {
      const observed = observedRecord(data, change.type)
      if (!observed) return 'unavailable'
      const nullMx = change.type === 'MX' && (records[0]?.value === '.' || observed.value === '.')
      if (records.length && (change.type === 'CNAME' || records[0].ttl !== observed.ttl || nullMx)) return 'unavailable'
      records.push(observed)
      someRecords = true
    } else if (!someRecords) {
      const supported = DNS_RECORD_TYPES.find(candidate => candidate === type)
      if (supported && observedRecord(data, supported)) someRecords = true
    }
  }

  if (!someRecords || (records.length && conflictingWithCname)) return 'unavailable'
  const present = (record: DnsValue & { ttl?: number }) => records.some(candidate => (
    candidate.value === record.value && candidate.priority === record.priority && (record.ttl === undefined || candidate.ttl === record.ttl)
  ))
  if (operation === 'remove' && expected) return present(expected) ? 'differs' : 'matches'
  if (!proposed || !present(proposed)) return 'differs'
  if (operation === 'add') return 'matches'
  if (!expected) return 'unavailable'
  const sameValue = expected.value === proposed.value && expected.priority === proposed.priority
  return sameValue || !present(expected) ? 'matches' : 'differs'
}
