import { PayError } from './pay'
import { validRoutingRef } from './pay-routing'
import { rial } from './pay-policy'

export type GatewayAmountLimit = { ref: string; minRial: string; maxRial: string }
export type GatewayPolicy = { mode: 'INHERIT' | 'ALLOWLIST' | 'DISABLED'; refs: string[]; version: number; amountLimits?: GatewayAmountLimit[] }
export type PayGatewayOption = { ref: string; id: number | null; name: string; provider: string; manual: boolean; isDefault: boolean; automatic?: boolean }

export type TerminalGatewayAvailability = 'READY' | 'INCOMING_DISABLED' | 'TERMINAL_INACTIVE' | 'POLICY_DISABLED' | 'NO_AVAILABLE_METHOD'
export type TerminalGatewayView = {
  terminalId: string
  currency: 'IRR'
  items: PayGatewayOption[]
  availability: TerminalGatewayAvailability
}

export function gatewayPolicyInput(input: Record<string, unknown>): GatewayPolicy {
  const { mode, refs, version } = input
  if ((mode !== 'INHERIT' && mode !== 'ALLOWLIST' && mode !== 'DISABLED') ||
    typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0 ||
    !Array.isArray(refs) || refs.length > 60 || !refs.every(validRoutingRef) || new Set(refs).size !== refs.length ||
    (mode === 'ALLOWLIST' ? refs.length === 0 : refs.length !== 0)) {
    throw new PayError('حالت، ترتیب یا نسخهٔ تنظیمات درگاه معتبر نیست', 422, 'PAY_GATEWAY_POLICY_INVALID')
  }
  const { amountLimits } = input
  if (amountLimits === undefined) return { mode, refs, version }
  if (!Array.isArray(amountLimits) || amountLimits.length > 60) throw new PayError('محدوده‌های مبلغ معتبر نیستند', 422)
  const seen = new Set<string>()
  const allowedRefs = new Set(refs)
  const limits = amountLimits.map(row => {
    if (!row || !validRoutingRef(row.ref) || seen.has(row.ref) || (mode === 'ALLOWLIST' && !allowedRefs.has(row.ref)))
      throw new PayError('برای هر درگاه مجاز فقط یک محدوده وارد کنید', 422)
    seen.add(row.ref)
    const minRial = row.minRial === '' ? '' : rial(row.minRial).toString()
    const maxRial = row.maxRial === '' ? '' : rial(row.maxRial).toString()
    if (minRial && maxRial && BigInt(minRial) > BigInt(maxRial)) throw new PayError('حداکثر مبلغ نمی‌تواند کمتر از حداقل باشد', 422)
    return { ref: row.ref, minRial, maxRial }
  }).filter(row => row.minRial || row.maxRial)
  return { mode, refs, version, ...(limits.length > 0 && { amountLimits: limits }) }
}

export function storedGatewayPolicy(raw: string): GatewayPolicy {
  if (!raw) return { mode: 'INHERIT', refs: [], version: 0 }
  try {
    return gatewayPolicyInput(JSON.parse(raw))
  } catch {
    throw new PayError('تنظیمات درگاه قابل خواندن نیست', 503, 'PAY_GATEWAY_POLICY_UNAVAILABLE')
  }
}

export function applyGatewayPolicy<T extends { ref: string }>(catalog: T[], policy: GatewayPolicy, total?: bigint) {
  if (policy.mode === 'DISABLED') return []
  const limits = new Map(policy.amountLimits?.map(limit => [limit.ref, limit]))
  const permitted = catalog.filter(item => {
    const limit = limits.get(item.ref)
    return total === undefined || !limit || (
      (!limit.minRial || total >= BigInt(limit.minRial)) && (!limit.maxRial || total <= BigInt(limit.maxRial))
    )
  })
  if (policy.mode === 'INHERIT') return permitted
  const available = new Map(permitted.map(item => [item.ref, item]))
  return policy.refs.flatMap(ref => available.get(ref) ?? [])
}

export function applyPayGatewayAccess<T extends { ref: string }>(catalog: T[],
  scope: { merchant: { gatewayPolicy: string }; terminal: { gatewayPolicy: string } }, total?: bigint) {
  return applyGatewayPolicy(
    applyGatewayPolicy(catalog, storedGatewayPolicy(scope.merchant.gatewayPolicy), total),
    storedGatewayPolicy(scope.terminal.gatewayPolicy), total)
}
