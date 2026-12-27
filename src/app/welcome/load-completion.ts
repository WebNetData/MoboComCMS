export async function loadCompletion<T>(signal: AbortSignal) {
  const response = await fetch('/api/profile/completion', { cache: 'no-store', signal })
  return { unauthorized: response.status === 401, data: response.ok ? await response.json().catch(() => null) as T | null : null }
}
