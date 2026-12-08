import { parsePlatformCommand, type PlatformCommand, type PlatformReceipt } from '@/modules/repository/domain/platform-commerce'

export type PendingPurchase = { owner: number; command: PlatformCommand; price: string }
export const pendingKey = (owner: number) => `mobocom.platform.purchase.v1:${owner}`
export const toman = (value: string) => `${BigInt(value).toLocaleString('fa-IR')} تومان`
export const termDate = (value: string) => new Date(value).toLocaleDateString('fa-IR')

export function readPending(owner: number): PendingPurchase | null {
  try {
    const raw = sessionStorage.getItem(pendingKey(owner))
    if (!raw) return null
    const value = JSON.parse(raw) as PendingPurchase
    if (value.owner !== owner || typeof value.price !== 'string' || !/^[1-9][0-9]{0,14}$/.test(value.price)) return null
    return { owner, price: value.price, command: parsePlatformCommand(value.command) }
  } catch { return null }
}

export async function lookupReceipt(id: string): Promise<PlatformReceipt | null> {
  const response = await fetch(`/api/repo/platform?requestId=${encodeURIComponent(id)}`, { cache: 'no-store' })
  const value = await response.json() as { receipt?: PlatformReceipt | null; error?: string }
  if (!response.ok || !('receipt' in value)) throw Error(value.error || 'نتیجهٔ درخواست دریافت نشد')
  return value.receipt ?? null
}
