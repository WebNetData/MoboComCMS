import { isIP } from 'node:net'
import { normalizeNameservers } from '@/modules/hosting/domain/domains'
import { sameNameservers } from '@/modules/hosting/domain/nameserver-state'
import type { CloudOperationInput, CloudOperationResult } from './operations'

type Reply = { headers: Map<string, string>; body: string; ok: boolean; rejected: boolean }
type Call = (command: string, fields: Record<string, string>) => Promise<Reply>
const namePattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(com|net|org|info|biz)$/
const validRef = /^[A-Za-z0-9._:-]{1,128}$/
export const jokerNameserversSupported = (name: string) => namePattern.test(name)
const unknown = (): CloudOperationResult => ({ state: 'UNKNOWN', code: 'REGISTRY_DNS_UNKNOWN' })
const pending = (reference?: string): CloudOperationResult => ({ state: 'PENDING', code: 'REGISTRY_DNS_PENDING', reference })

export async function exactRegistrarNameservers(call: Call, name: string, requireComplete = false) {
  const reply = await call('query-whois', { domain: name })
  if (!reply.ok) return null
  const lines = reply.body.split(/\r?\n/)
  const names = lines.flatMap(line => {
    const match = /^(?:Domain Name|Domain):\s*(\S+)\s*$/i.exec(line)
    return match ? [match[1].toLowerCase().replace(/\.$/, '')] : []
  })
  if (names.length !== 1 || names[0] !== name) return null
  const servers = lines.flatMap(line => {
    const match = /^(?:Name Server|Nameserver|Nserver):\s*(\S+)\s*$/i.exec(line)
    return match ? [match[1]] : []
  })
  try {
    const safe = normalizeNameservers(servers)
    if (requireComplete) {
      const domainLines = lines.filter(line => /^\s*(?:Domain Name|Domain)\s*:/i.test(line))
      const serverLines = lines.filter(line => /^\s*(?:Name Server|Nameserver|Nserver)\s*:/i.test(line))
      if (domainLines.length !== names.length || serverLines.length !== servers.length || safe.length !== servers.length) {
        return null
      }
    }
    return safe.some(value => isIP(value)) ? null : safe
  } catch {
    return null
  }
}

async function modificationResult(call: Call, i: CloudOperationInput, reference: string) {
  const reply = await call('result-list', {
    ...(reference ? { procid: reference } : {}), rtype: 'domain-modify', objid: i.name, cltrid: i.operationId,
  })
  if (!reply.ok) return null
  const entries = reply.body.split(/\r?\n/).flatMap(line => {
    const [time, tracking, procId, action, ...rest] = line.trim().split(/\s+/)
    if (rest.length !== 2 && rest.length !== 3) return []
    const [object, status, clientId] = rest.length === 3 ? rest : [null, ...rest]
    if (!/^\d{14}$/.test(time) || !validRef.test(tracking ?? '') || !validRef.test(procId ?? '')
        || (reference && reference !== procId) || action !== 'domain-modify'
        || (object !== null && object.toLowerCase() !== i.name) || clientId !== i.operationId
        || (status !== 'ack' && status !== 'nack' && status !== '?')) return []
    return [{ procId, status }]
  })
  return entries.length === 1 ? entries[0] : null
}

export async function jokerNameserverOperation(call: Call, i: CloudOperationInput, reference: string, inspect: boolean, owned: boolean) {
  if (!jokerNameserversSupported(i.name) || !owned || !Array.isArray(i.nameservers)
      || i.nameservers.length < 2 || i.nameservers.length > 6 || i.nameservers.some(value => typeof value !== 'string')) {
    return inspect ? unknown() : { state: 'FAILED', code: 'REGISTRY_DNS_TARGET' } as const
  }
  const target = normalizeNameservers(i.nameservers)
  if (target.some(value => isIP(value))) return inspect ? unknown() : { state: 'FAILED', code: 'REGISTRY_DNS_TARGET' } as const
  const confirmed = (): CloudOperationResult => ({
    state: 'DONE', code: 'REGISTRY_DNS_CONFIRMED', reference, resourceId: i.name, data: { nameservers: target },
  })
  if (inspect) {
    const completion = await modificationResult(call, i, reference)
    if (!completion) return pending(reference)
    reference = completion.procId
    if (completion.status === 'nack') return { state: 'FAILED', code: 'REGISTRY_DNS_FINAL_REJECTED', reference } as const
    if (completion.status !== 'ack') return pending(reference)
    const current = await exactRegistrarNameservers(call, i.name)
    return current && sameNameservers(current, target) ? confirmed() : pending(reference)
  }
  const current = await exactRegistrarNameservers(call, i.name)
  if (!current) return { state: 'FAILED', code: 'REGISTRY_DNS_PREFLIGHT' } as const
  if (sameNameservers(current, target)) return confirmed()
  const expected: unknown = i.config.expectedNameservers
  if (Array.isArray(expected) && expected.length && !sameNameservers(current, expected)) {
    return { state: 'FAILED', code: 'REGISTRY_DNS_CHANGED' } as const
  }
  try {
    const reply = await call('domain-modify', { domain: i.name, 'ns-list': target.join(':'), cltrid: i.operationId })
    if (reply.rejected) return { state: 'FAILED', code: 'REGISTRY_DNS_REJECTED' } as const
    const submitted = reply.headers.get('proc-id')
    return reply.ok && submitted && validRef.test(submitted) ? pending(submitted) : unknown()
  } catch {
    return unknown()
  }
}
