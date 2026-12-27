/** Exact quartile ranks with bounded object allocation, even when every price is different. */
export class ListingPrices {
  private common = new Map<number, number>()
  private overflow = new Float64Array(0)
  private overflowCount = 0
  private count = 0

  add(price: number) {
    if (!(price > 0)) return
    this.count++
    const frequency = this.common.get(price)
    if (frequency !== undefined || this.common.size < 256) {
      this.common.set(price, (frequency ?? 0) + 1)
      return
    }
    if (this.overflowCount === this.overflow.length) {
      const larger = new Float64Array(Math.max(256, this.overflow.length * 2))
      larger.set(this.overflow)
      this.overflow = larger
    }
    this.overflow[this.overflowCount++] = price
  }

  clear() {
    this.common.clear()
    this.overflow = new Float64Array(0)
    this.overflowCount = 0
    this.count = 0
  }

  quartiles() {
    if (this.count < 6) return []
    const ranks = [0.25, 0.5, 0.75].map(fraction => Math.floor(fraction * (this.count - 1)))
    const common = [...this.common.entries()].sort(([a], [b]) => a - b)
    const overflow = this.overflow.subarray(0, this.overflowCount).sort()
    const result: number[] = []
    let seen = 0
    let commonIndex = 0
    let overflowIndex = 0
    while (result.length < ranks.length) {
      const entry = common[commonIndex]
      const other = overflow[overflowIndex]
      let price: number
      if (entry && (other === undefined || entry[0] <= other)) {
        price = entry[0]
        seen += entry[1]
        commonIndex++
      } else {
        price = other
        seen++
        overflowIndex++
      }
      while (result.length < ranks.length && ranks[result.length] < seen) result.push(price)
    }
    return result
  }
}
