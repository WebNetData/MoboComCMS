import { normalizePersian } from '@/shared/text/persian'

export function discoveryTerms(query: string) {
  return normalizePersian(query).split(' ').filter(Boolean)
}

export function matchesDiscovery(terms: string[], ...fields: (string | undefined)[]) {
  if (!terms.length) return true
  const normal = fields.map(normalizePersian)
  return terms.every(term => normal.some(text => text.includes(term) ||
    (/\p{Script=Arabic}/u.test(term) && text.replaceAll(' ', '').includes(term))))
}
