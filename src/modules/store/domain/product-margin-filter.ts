export type ProductMarginFilter = { query: string; currency: string; sort: 'orders' | 'net' | 'unknown'; page: number;bySku?:boolean }

export function readProductMarginFilter(params: URLSearchParams): ProductMarginFilter | null {
  const query = (params.get('productQuery') ?? '').trim().slice(0, 100)
  const currency = (params.get('productCurrency') ?? '').trim().toUpperCase()
  const sort = params.get('productSort') ?? 'orders'
  const page = Number(params.get('productPage') ?? 1)
  if ((currency && !/^[A-Z0-9]{3,12}$/.test(currency)) || (sort !== 'orders' && sort !== 'net' && sort !== 'unknown') ||
    !Number.isSafeInteger(page) || page < 1 || page > 1000) return null
  return { query, currency, sort, page,...(params.get('productGroup')==='sku'?{bySku:true}:{}) }
}
