/** Allocate a basket discount proportionally; round physical allocation upward, never unlock free delivery by rounding. */
export function physicalShippingSubtotal<Line extends { kind: string; totalMinor: bigint }>(
  lines: readonly Line[], discountMinor = 0n, include: (line: Line) => boolean = line => line.kind === 'PHYSICAL',
) {
  const all = lines.reduce((sum, line) => sum + line.totalMinor, 0n)
  const physical = lines.filter(include).reduce((sum, line) => sum + line.totalMinor, 0n)
  if (all <= 0n || physical <= 0n) return 0n
  const discount = discountMinor < 0n ? 0n : discountMinor > all ? all : discountMinor
  return physical - (discount * physical + all - 1n) / all
}
