import { readPurchaseInfo } from '@/modules/store/domain/purchase-info'
import { ShippingError } from '@/modules/shipping/domain/shipping'

export type PhysicalDispatchChoice = 'COMBINED' | 'READY_FIRST'
export type PhysicalDispatchLine = {
  line: number
  kind: string
  purchaseInfo?: string
  sellerId?: number | null
}
export type PhysicalDispatchGroup = {
  lines: number[]
  estimatedReadyOn: string | null
}
export type FrozenPhysicalDispatch = {
  version: 1
  choice: 'READY_FIRST'
  groups: PhysicalDispatchGroup[]
}

/**
 * Splits the original order line ordinals only. A preorder's estimate is part
 * of the purchase promise, with actual readiness verified at packing.
 */
export function physicalDispatchPlan(lines: readonly PhysicalDispatchLine[], requested?: unknown) {
  if (requested !== undefined && requested !== 'COMBINED' && requested !== 'READY_FIRST') {
    throw new ShippingError('روش زمان‌بندی ارسال معتبر نیست')
  }
  const choice: PhysicalDispatchChoice = requested ?? 'COMBINED'
  const physical = lines.filter(line => line.kind === 'PHYSICAL').map(line => ({
    line: line.line, sellerId: line.sellerId, estimate: readPurchaseInfo(line.purchaseInfo).preorder?.expectedOn ?? null,
  }))
  const ready = physical.filter(line => !line.estimate)
  const waiting = physical.filter(line => line.estimate)
  const estimates = waiting.flatMap(line => line.estimate ?? []).sort()
  const longestEstimate = estimates.at(-1) ?? null
  const canSendReadyFirst = !!ready.length && !!waiting.length && physical.every(line => line.sellerId == null)
  if (choice === 'READY_FIRST' && !canSendReadyFirst) {
    throw new ShippingError('ارسال کالاهای آماده برای این ترکیب در دسترس نیست', 409, 'DISPATCH_CHOICE_UNAVAILABLE')
  }
  const groups: PhysicalDispatchGroup[] = choice === 'READY_FIRST'
    ? [{ lines: ready.map(line => line.line), estimatedReadyOn: null }, { lines: waiting.map(line => line.line), estimatedReadyOn: longestEstimate }]
    : physical.length ? [{ lines: physical.map(line => line.line), estimatedReadyOn: longestEstimate }] : []
  return { choice, canSendReadyFirst, groups }
}

export function freezeReadyFirstDispatch(lines: readonly PhysicalDispatchLine[]): FrozenPhysicalDispatch {
  return { version: 1, choice: 'READY_FIRST', groups: physicalDispatchPlan(lines, 'READY_FIRST').groups }
}

export function readReadyFirstDispatch(meta: string, lines: readonly PhysicalDispatchLine[]): FrozenPhysicalDispatch | null {
  let order: { physicalDispatch?: unknown }
  try { order = JSON.parse(meta || '{}') ?? {} } catch { return null }
  if (order.physicalDispatch === undefined) return null
  const raw = order.physicalDispatch as FrozenPhysicalDispatch | null
  const expected = freezeReadyFirstDispatch(lines)
  if (raw?.version !== 1 || raw.choice !== 'READY_FIRST' || !Array.isArray(raw.groups) ||
    raw.groups.length !== expected.groups.length || raw.groups.some((group, index) => {
      const { lines: expectedLines, estimatedReadyOn } = expected.groups[index]
      return group?.estimatedReadyOn !== estimatedReadyOn || !Array.isArray(group.lines) ||
        group.lines.length !== expectedLines.length || group.lines.some((line, position) => line !== expectedLines[position])
    })) {
    throw new ShippingError('ترکیب ثبت‌شدهٔ بسته‌های سفارش معتبر نیست', 409, 'DISPATCH_PLAN_CHANGED')
  }
  return expected
}
