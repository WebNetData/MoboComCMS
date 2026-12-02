/** Allocate a basket discount proportionally; round physical allocation upward, never unlock free delivery by rounding. */
export function physicalShippingSubtotal(lines: readonly { kind: string; totalMinor: bigint }[], discountMinor = 0n) {
  const all = lines.reduce((sum, line) => sum + line.totalMinor, 0n)
  const physical = lines.filter(line => line.kind === 'PHYSICAL').reduce((sum, line) => sum + line.totalMinor, 0n)
  if (all <= 0n || physical <= 0n) return 0n
  const discount = discountMinor < 0n ? 0n : discountMinor > all ? all : discountMinor
  return physical - (discount * physical + all - 1n) / all
}
