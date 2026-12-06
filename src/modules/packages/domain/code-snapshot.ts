import { createHash } from 'node:crypto'

/** Stable across the review, the Git plan, and the isolated validator. */
export function fileFingerprint(files: ReadonlyMap<string, Buffer>) {
  const hash = createHash('sha256')
  for (const [name, bytes] of [...files].sort(([a], [b]) => a.localeCompare(b, 'en'))) {
    hash.update(JSON.stringify([name, bytes.length]))
    hash.update(bytes)
  }
  return hash.digest('hex')
}

export function reviewToken(id: string, fingerprint: string, target: string) {
  return createHash('sha256').update(JSON.stringify([id, fingerprint, target])).digest('hex')
}
