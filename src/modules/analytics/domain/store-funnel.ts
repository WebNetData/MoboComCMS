import type { Agent } from '@/modules/analytics/domain/analytics'

export const STORE_FUNNEL_DIMENSION = 'store-funnel-products'

export type StoreCheckoutDevice = Agent['device']
export type StoreFunnelDevice = 'all' | 'unknown' | StoreCheckoutDevice
export type StoreFunnelStage = 'view' | 'cart' | 'review'
export type StoreFunnelInput = { device: StoreFunnelDevice; query: string; page: number }
export type StoreFunnelProduct = {
  productId: number
  name: string
  views: number
  cartAdds: number
  reviews: number
  paidInvoices: number
}
export type StoreFunnelReport = StoreFunnelInput & { days: number; products: StoreFunnelProduct[]; hasMore: boolean }

export const STORE_FUNNEL_DEVICES: readonly StoreFunnelDevice[] = ['all', 'desktop', 'mobile', 'tablet', 'unknown']
export const STORE_CHECKOUT_DEVICES: readonly StoreCheckoutDevice[] = ['desktop', 'mobile', 'tablet']
export const STORE_FUNNEL_STAGES: readonly StoreFunnelStage[] = ['view', 'cart', 'review']

export function storeFunnelDimension(stage: StoreFunnelStage, device: StoreCheckoutDevice) {
  return `${STORE_FUNNEL_DIMENSION}:${device}:${stage}`
}

export function storeFunnelInput(params: URLSearchParams): StoreFunnelInput | null {
  const device = params.get('device') || 'all'
  const query = (params.get('q') || '').trim()
  const page = Number(params.get('page') || '1')
  if (!STORE_FUNNEL_DEVICES.includes(device as StoreFunnelDevice) ||
      (query.length > 0 && query.length < 2) || query.length > 80 ||
      /[\u0000-\u001f\u007f]/.test(query) || !Number.isInteger(page) || page < 1 || page > 100) return null
  return { device: device as StoreFunnelDevice, query, page }
}
