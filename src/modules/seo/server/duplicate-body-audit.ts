import { bodyPhrases, duplicateCandidatePhrases, nearDuplicateScore, normalizeDuplicateBody } from '@/modules/seo/domain/duplicate-body'

type Body = { path: string; title: string; kind: string; content: string }
type Group = { rows: Body[]; phrases: Set<string> | null; exact: string[]; near: { path: string; score: number }[] }
const maxMatches = 10

export async function comparePublishedBodies(subjects: Body[], peers: AsyncIterable<Body[]>) {
  const groups = new Map<string, Group>()
  const bounded = new Set<string>()
  const peerIndex = new Map<string, Set<Group>>()
  const normalize = (row: Body) => {
    const body = normalizeDuplicateBody(row.content)
    if (body.bounded) bounded.add(row.path)
    return body.text
  }
  const readPhrases = (text: string, path: string) => {
    const { bounded: limited, phrases } = bodyPhrases(text)
    if (limited) bounded.add(path)
    return phrases
  }
  for (const row of subjects) {
    const text = normalize(row)
    if (!text) continue
    const existing = groups.get(text)
    if (existing) { existing.rows.push(row); continue }
    const phrases = readPhrases(text, row.path)
    const group: Group = { rows: [row], phrases, exact: [], near: [] }
    groups.set(text, group)
    if (!phrases) continue
    for (const phrase of duplicateCandidatePhrases(phrases)) {
      const candidates = peerIndex.get(phrase) ?? new Set<Group>()
      candidates.add(group)
      peerIndex.set(phrase, candidates)
    }
  }

  let compared = 0
  if (groups.size) for await (const batch of peers) {
    compared += batch.length
    for (const peer of batch) {
      const text = normalize(peer)
      if (!text) continue
      const exact = groups.get(text)
      if (exact && exact.exact.length <= maxMatches) exact.exact.push(peer.path)
      if (!peerIndex.size) continue
      const phrases = exact ? exact.phrases : readPhrases(text, peer.path)
      if (!phrases) continue
      const candidates = new Set<Group>()
      for (const phrase of phrases) for (const group of peerIndex.get(phrase) ?? []) candidates.add(group)
      for (const group of candidates) {
        if (group === exact || !group.phrases) continue
        const score = nearDuplicateScore(group.phrases, phrases)
        if (score === null) continue
        group.near.push({ path: peer.path, score })
        group.near.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path))
        if (group.near.length > maxMatches) group.near.pop()
      }
    }
  }

  const findings = [...groups.values()].flatMap(group => {
    const near = group.near.map(match => match.path)
    return group.rows.flatMap(row => {
      const subject = { severity: 'warning' as const, path: row.path, title: row.title, kind: row.kind }
      const exact = group.exact.filter(path => path !== row.path).slice(0, maxMatches)
      return [
        ...(exact.length ? [{ ...subject, code: 'body-duplicate', targets: exact }] : []),
        ...(near.length ? [{ ...subject, code: 'body-near-duplicate', targets: near }] : []),
      ]
    })
  })
  return { findings, compared, boundedBodies: bounded.size }
}
