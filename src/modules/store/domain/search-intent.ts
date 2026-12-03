import type { ShopQuery } from '@/modules/store/domain/store'

export type IntentFilter = { id: string; label: string; phrase: string; patch: Partial<ShopQuery> }
export type SearchIntent = { remaining: string; filters: IntentFilter[] }
export type SearchIntentOptions = { currency: string | null; brands: { slug: string; name: string }[]; facets: { key: string; label: string; values: { value: string }[] }[] }
const normalize = (value: string) => value.normalize('NFKC').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[٠-٩]/g, letter => String(letter.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, letter => String(letter.charCodeAt(0) - 1776)).replace(/\u200c/g, ' ')
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Deterministic suggestions over real Store filters. Unknown language stays a text query. */
export function interpretStoreSearch(input: string, options: SearchIntentOptions): SearchIntent {
  let remaining = normalize(input.replace(/[\u0000-\u001f<>]/g, ' ').slice(0, 80)).replace(/\s+/g, ' ').trim()
  const filters: IntentFilter[] = []
  const take = (id: string, pattern: string, label: string | ((match: RegExpMatchArray) => string), patch: Partial<ShopQuery> | ((match: RegExpMatchArray) => Partial<ShopQuery> | null)) => {
    const regex = new RegExp(`(^|[\\s،,])(${pattern})(?=$|[\\s،,])`, 'iu')
    const match = remaining.match(regex)
    if (!match) return
    const tail = remaining.slice((match.index || 0) + match[0].length)
    if (new RegExp(`(^|[\\s،,])(${pattern})(?=$|[\\s،,])`, 'iu').test(tail)) return // Ambiguous repeated directives stay editable text.
    const value = typeof patch === 'function' ? patch(match) : patch
    if (!value) return
    filters.push({ id, label: typeof label === 'function' ? label(match) : label, phrase: match[2], patch: value })
    remaining = `${remaining.slice(0, match.index)} ${tail}`.replace(/\s+/g, ' ').trim()
  }
  take('instant', 'تحویل (?:آنی|فوری)', 'تحویل آنی', { instant: true })
  take('available', '(?:فقط )?موجود', 'فقط کالاهای موجود', { available: true })
  take('discounted', '(?:فقط )?تخفیف(?: دار|دار)', 'فقط تخفیف‌دار', { discounted: true })
  const hasPhysical = /(?:^|\s)(?:کالای فیزیکی|فیزیکی)(?:$|\s)/u.test(remaining)
  const hasDigital = /(?:^|\s)(?:محصول دیجیتال|دیجیتال|مجازی)(?:$|\s)/u.test(remaining)
  if (!(hasPhysical && hasDigital)) {
    take('physical', '(?:کالای )?فیزیکی', 'کالای فیزیکی', { kind: 'PHYSICAL', files: false, instant: false })
    take('digital', '(?:محصول )?(?:دیجیتال|مجازی)', 'محصول دیجیتال', { kind: 'VIRTUAL' })
  }
  take('cheap', '(?:از )?ارزان(?: ترین|ترین)', 'ارزان‌ترین', { sort: 'cheap' })
  // Price filters are safe only when the current public listing establishes one currency.
  if (options.currency && ['IRT', 'TMN', 'IRR'].includes(options.currency)) {
    for (const [id, direction, key] of [['maximum', 'زیر|کمتر از|تا', 'max'], ['minimum', 'بالای|بیشتر از|از', 'min']] as const) {
      take(id, `(?:${direction}) ([0-9][0-9٬,]*(?:[.٫][0-9]{1,2})?) ?(هزار|میلیون)? (تومان|ریال)`, match => match[2], match => {
        // Captures1/2 belong to the boundary/whole phrase;3..5 are amount/multiplier/unit.
        const numeric = Number(match[3].replace(/[٬,]/g, '').replace('٫', '.'))
        const multiplier = match[4] === 'میلیون' ? 1000000 : match[4] === 'هزار' ? 1000 : 1
        const rial = numeric * multiplier * (match[5] === 'تومان' ? 10 : 1)
        const value = rial / (options.currency === 'IRR' ? 1 : 10)
        return Number.isSafeInteger(value) && value > 0 && value <= 1000000000000 ? { [key]: value } : null
      })
    }
  }
  for (const brand of options.brands.slice(0, 100)) {
    if (!brand.slug || !brand.name.trim()) continue
    take(`brand:${brand.slug}`, `برند ${escape(normalize(brand.name.trim()))}`, `برند ${brand.name}`, { brands: [brand.slug] })
  }
  for (const facet of options.facets.slice(0, 20)) for (const entry of facet.values.slice(0, 40)) {
    if (!facet.key || !facet.label.trim() || !entry.value.trim()) continue
    take(`spec:${facet.key}:${entry.value}`, `${escape(normalize(facet.label.trim()))} ${escape(normalize(entry.value.trim()))}`, `${facet.label}: ${entry.value}`, { specs: { [facet.key]: [entry.value] } })
  }
  if (filters.some(filter => filter.id === 'physical') && filters.some(filter => filter.id === 'instant')) {
    for (let index = filters.length - 1; index >= 0; index--) if (['physical', 'instant'].includes(filters[index].id)) {
      remaining += ` ${filters[index].phrase}`; filters.splice(index, 1)
    }
  }
  const minimum = filters.find(filter => filter.id === 'minimum')?.patch.min || 0
  const maximum = filters.find(filter => filter.id === 'maximum')?.patch.max || 0
  if (minimum && maximum && minimum > maximum) {
    for (let index = filters.length - 1; index >= 0; index--) if (['minimum', 'maximum'].includes(filters[index].id)) {
      remaining += ` ${filters[index].phrase}`; filters.splice(index, 1)
    }
  }
  return { remaining: remaining.replace(/^[\s،,]+|[\s،,]+$/g, '').trim(), filters }
}

export function applyStoreSearchIntent(query: ShopQuery, intent: SearchIntent, selected: readonly string[]): ShopQuery {
  const next = { ...query, q: intent.remaining, page: 1, brands: [...query.brands], specs: { ...query.specs } }
  const accepted = new Set(selected)
  for (const filter of intent.filters) {
    if (!accepted.has(filter.id)) { next.q = `${next.q} ${filter.phrase}`.trim(); continue }
    const { brands, specs, ...patch } = filter.patch
    Object.assign(next, patch)
    if (brands) next.brands = [...new Set([...next.brands, ...brands])]
    if (specs) for (const [key, values] of Object.entries(specs)) next.specs[key] = [...new Set([...(next.specs[key] || []), ...values])]
  }
  return next
}
