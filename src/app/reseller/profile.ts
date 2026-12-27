export type ResellerProfile = { isReseller?: boolean; resellerActive?: boolean; resellerIsOwner?: boolean; resellerPermissions?: string[]; role?: string }

export async function readProfile(signal: AbortSignal) {
  const response = await fetch('/api/me', { signal, cache: 'no-store' })
  return response.ok ? await response.json() as ResellerProfile : null
}
