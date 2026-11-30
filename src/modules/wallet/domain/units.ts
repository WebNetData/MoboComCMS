export function isToman(currency: string) {
  return currency === 'IRT' || currency === 'TMN'
}

export function walletCurrency(currency: string) {
  return isToman(currency) ? 'IRR' : currency
}

export function walletAmount(amountMinor: bigint, currency: string) {
  return isToman(currency) ? amountMinor * 10n : amountMinor
}

export function walletAmountIn(amountMinor: bigint, currency: string) {
  return isToman(currency) ? amountMinor / 10n : amountMinor
}

export function walletDisplayBalance(balances: Record<string, number>, currency: string) {
  const canonical = balances[walletCurrency(currency)]
  if (canonical !== undefined) return isToman(currency) ? Math.floor(canonical / 10) : canonical
  return balances[currency] || 0
}
