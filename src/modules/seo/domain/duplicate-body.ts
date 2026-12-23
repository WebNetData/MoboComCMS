import { normalizePersian } from '@/shared/text/persian'
import { richTextToPlain } from '@/shared/content/sanitize'

const maxBodyLength = 180_000
const minWords = 120
const maxPhrases = 8_000
const phraseLength = 5
const minDistinctPhrases = 40
const minimumOverlap = 0.85

export function normalizeDuplicateBody(html: string) {
  if (html.length > maxBodyLength) return { text: '', bounded: true }
  const separated = html.replace(/<\/?(?:p|h[1-6]|div|li|br|tr|section|blockquote)\b[^>]*>/gi, '$& ')
  const text = normalizePersian(richTextToPlain(separated)).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
  return { text: text.split(' ').length >= minWords ? text : '', bounded: false }
}

export function bodyPhrases(text: string) {
  const words = text.match(/[\p{L}\p{M}\p{N}\u200C]+/gu) ?? []
  const phrases = new Set<string>()
  for (let index = 0; index + phraseLength <= words.length; index++) {
    phrases.add(words.slice(index, index + phraseLength).join(' '))
    if (phrases.size > maxPhrases) return { phrases: null, bounded: true }
  }
  return { phrases: phrases.size >= minDistinctPhrases ? phrases : null, bounded: false }
}

export function nearDuplicateScore(left: ReadonlySet<string>, right: ReadonlySet<string>) {
  const [smaller, larger] = left.size <= right.size ? [left, right] : [right, left]
  if (smaller.size < larger.size * minimumOverlap) return null
  let shared = 0
  for (const phrase of smaller) if (larger.has(phrase)) shared++
  const score = shared / (smaller.size + larger.size - shared)
  return score >= minimumOverlap ? score : null
}

/** A match at the required overlap cannot miss every phrase in this prefix. */
export function duplicateCandidatePhrases(phrases: ReadonlySet<string>) {
  return [...phrases].slice(0, phrases.size - Math.ceil(phrases.size * minimumOverlap) + 1)
}
