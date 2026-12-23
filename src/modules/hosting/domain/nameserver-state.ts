import { normalizeNameservers } from './domains'

export type NameserverRequest = { id: number; nameservers: string[]; createdAt: string; registrarStatus?: string }
export type DomainDnsState = { recorded: string[] | null; pending: NameserverRequest | null }
export type NameserverObservation = {
  nameservers: string[]
  comparedWith: 'pending' | 'recorded' | null
  matches: boolean | null
  checkedAt: string
}

export function storedNameservers(value: string | null) {
  try {
    const list: unknown = JSON.parse(value ?? 'null')
    return Array.isArray(list) && list.every(item => typeof item === 'string') ? normalizeNameservers(list) : []
  } catch {
    return []
  }
}

export function comparableNameservers(values: readonly string[]) {
  return [...new Set(values.map(value => value.trim().toLowerCase().replace(/\.$/, '')))].sort()
}

export function sameNameservers(left: readonly string[], right: readonly string[]) {
  const a = comparableNameservers(left)
  const b = comparableNameservers(right)
  return a.length === b.length && a.every((value, index) => value === b[index])
}
